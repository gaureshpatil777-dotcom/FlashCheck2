import { ATTENDANCE_STATUSES, SESSION_STATUSES } from '@flashcheck/shared';
import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { buildCsvContent, saveCsvToLocalExports } from '../utils/csv.js';
import { buildSessionSnapshot } from './attendance.service.js';

export async function getTeacherAssignments(userId: string) {
  const teacher = await prisma.teacher.findUnique({
    where: { userId },
    include: { user: true },
  });
  if (!teacher) {
    throw new AppError(404, 'Teacher profile not found', 'TEACHER_NOT_FOUND');
  }

  const assignments = await prisma.teachingAssignment.findMany({
    where: {
      teacherId: teacher.id,
      isActive: true,
    },
    include: {
      class: true,
      division: true,
      subject: true,
    },
    orderBy: [
      { class: { code: 'asc' } },
      { division: { code: 'asc' } },
      { subject: { code: 'asc' } },
    ],
  });

  const enriched = await Promise.all(
    assignments.map(async (a) => {
      const enrolledCount = await prisma.enrollment.count({
        where: {
          classId: a.classId,
          divisionId: a.divisionId,
          subjectId: a.subjectId,
          isActive: true,
          student: { user: { isActive: true } },
        },
      });
      return {
        id: a.id,
        classId: a.classId,
        classCode: a.class.code,
        className: a.class.name,
        semester: a.class.semester,
        divisionId: a.divisionId,
        divisionName: a.division.name,
        divisionCode: a.division.code,
        subjectId: a.subjectId,
        subjectCode: a.subject.code,
        subjectName: a.subject.name,
        enrolledCount,
      };
    }),
  );

  return enriched;
}

export async function getTeacherDashboard(userId: string) {
  const teacher = await prisma.teacher.findUnique({
    where: { userId },
    include: { user: true },
  });
  if (!teacher) {
    throw new AppError(404, 'Teacher profile not found', 'TEACHER_NOT_FOUND');
  }

  const assignments = await getTeacherAssignments(userId);

  const sessions = await prisma.attendanceSession.findMany({
    where: { teacherId: teacher.id },
    include: {
      class: true,
      division: true,
      subject: true,
      rosters: {
        select: { status: true },
      },
    },
    orderBy: { startedAt: 'desc' },
  });

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - 6);
  weekStart.setHours(0, 0, 0, 0);

  let todayPresent = 0;
  let todayTotal = 0;
  let activeCount = 0;

  const dayBucket = new Map<string, { present: number; total: number }>();
  const classBucket = new Map<
    string,
    { label: string; sessions: number; present: number; total: number }
  >();

  for (let i = 0; i < 7; i += 1) {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    dayBucket.set(key, { present: 0, total: 0 });
  }

  const activeSessions = [];
  const recentSessions = [];

  for (const s of sessions) {
    const total = s.rosters.length;
    const present = s.rosters.filter(
      (r) => r.status === 'PRESENT' || r.status === 'EXCUSED',
    ).length;
    const absent = s.rosters.filter((r) => r.status === 'ABSENT').length;
    const pending = s.rosters.filter((r) => r.status === 'PENDING').length;
    const percentage = total > 0 ? Math.round((present / total) * 1000) / 10 : 0;

    if (s.status === SESSION_STATUSES.ACTIVE) {
      activeCount += 1;
      activeSessions.push({
        id: s.id,
        sessionCode: s.sessionCode,
        subjectCode: s.subject.code,
        subjectName: s.subject.name,
        className: s.class.name,
        divisionName: s.division.name,
        room: s.room,
        startedAt: s.startedAt.toISOString(),
        present,
        total,
        pending,
        absent,
        percentage,
      });
    }

    if (recentSessions.length < 8) {
      recentSessions.push({
        id: s.id,
        sessionCode: s.sessionCode,
        status: s.status,
        subjectCode: s.subject.code,
        subjectName: s.subject.name,
        className: s.class.name,
        divisionName: s.division.name,
        room: s.room,
        startedAt: s.startedAt.toISOString(),
        present,
        absent,
        pending,
        total,
        percentage,
      });
    }

    if (s.startedAt >= todayStart) {
      todayPresent += present;
      todayTotal += total;
    }

    const dayKey = s.startedAt.toISOString().slice(0, 10);
    const dayStats = dayBucket.get(dayKey);
    if (dayStats) {
      dayStats.present += present;
      dayStats.total += total;
    }

    const classKey = `${s.classId}:${s.divisionId}`;
    const cStats = classBucket.get(classKey) ?? {
      label: `${s.class.code} • ${s.division.name}`,
      sessions: 0,
      present: 0,
      total: 0,
    };
    cStats.sessions += 1;
    cStats.present += present;
    cStats.total += total;
    classBucket.set(classKey, cStats);
  }

  const weeklyTrend = Array.from(dayBucket.entries()).map(([date, stats]) => ({
    date,
    label: new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' }),
    present: stats.present,
    total: stats.total,
    percentage: stats.total > 0 ? Math.round((stats.present / stats.total) * 1000) / 10 : 0,
  }));

  const classStats = Array.from(classBucket.values()).map((c) => ({
    ...c,
    percentage: c.total > 0 ? Math.round((c.present / c.total) * 1000) / 10 : 0,
  }));

  const uniqueClasses = new Set(assignments.map((a) => `${a.classId}:${a.divisionId}`)).size;
  const uniqueSubjects = new Set(assignments.map((a) => a.subjectId)).size;

  return {
    teacher: {
      id: teacher.id,
      erpId: teacher.erpId,
      fullName: teacher.user.fullName,
      department: teacher.department,
      designation: teacher.designation,
    },
    kpis: {
      assignedClasses: uniqueClasses,
      assignedSubjects: uniqueSubjects,
      sessionsConducted: sessions.length,
      activeSessions: activeCount,
      todayPresent,
      todayTotal,
      todayPercentage:
        todayTotal > 0 ? Math.round((todayPresent / todayTotal) * 1000) / 10 : 0,
    },
    assignments,
    activeSessions,
    recentSessions,
    weeklyTrend,
    classStats,
  };
}

export async function getTeacherSessions(
  userId: string,
  filters: {
    classId?: string;
    subjectId?: string;
    status?: string;
    from?: string;
    to?: string;
  },
) {
  const teacher = await prisma.teacher.findUnique({ where: { userId } });
  if (!teacher) {
    throw new AppError(404, 'Teacher profile not found', 'TEACHER_NOT_FOUND');
  }

  const startDate = filters.from ? new Date(`${filters.from}T00:00:00.000Z`) : undefined;
  const endDate = filters.to ? new Date(`${filters.to}T23:59:59.999Z`) : undefined;

  const sessions = await prisma.attendanceSession.findMany({
    where: {
      teacherId: teacher.id,
      ...(filters.classId ? { classId: filters.classId } : {}),
      ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
      ...(filters.status ? { status: filters.status as 'ACTIVE' | 'CLOSED' | 'FINALIZED' } : {}),
      ...(startDate || endDate
        ? {
            startedAt: {
              ...(startDate ? { gte: startDate } : {}),
              ...(endDate ? { lte: endDate } : {}),
            },
          }
        : {}),
    },
    include: {
      class: true,
      division: true,
      subject: true,
      rosters: { select: { status: true } },
    },
    orderBy: { startedAt: 'desc' },
  });

  return sessions.map((s) => {
    const total = s.rosters.length;
    const present = s.rosters.filter(
      (r) => r.status === ATTENDANCE_STATUSES.PRESENT || r.status === ATTENDANCE_STATUSES.EXCUSED,
    ).length;
    const absent = s.rosters.filter((r) => r.status === ATTENDANCE_STATUSES.ABSENT).length;
    const pending = s.rosters.filter((r) => r.status === 'PENDING').length;

    return {
      id: s.id,
      sessionCode: s.sessionCode,
      status: s.status,
      room: s.room,
      startedAt: s.startedAt.toISOString(),
      closedAt: s.closedAt?.toISOString() ?? null,
      finalizedAt: s.finalizedAt?.toISOString() ?? null,
      classId: s.classId,
      className: s.class.name,
      classCode: s.class.code,
      divisionName: s.division.name,
      subjectId: s.subjectId,
      subjectCode: s.subject.code,
      subjectName: s.subject.name,
      counts: {
        total,
        present,
        absent,
        pending,
        percentage: total > 0 ? Math.round((present / total) * 1000) / 10 : 0,
      },
    };
  });
}

export async function exportTeacherSessionCsv(userId: string, sessionId: string) {
  const session = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
    include: { teacher: true },
  });
  if (!session) {
    throw new AppError(404, 'Session not found', 'SESSION_NOT_FOUND');
  }
  if (session.teacher.userId !== userId) {
    throw new AppError(403, 'Unauthorized to export this session', 'FORBIDDEN');
  }

  const snapshot = await buildSessionSnapshot(sessionId);
  const headers = [
    'Session Code',
    'Subject Code',
    'Subject Name',
    'Class',
    'Division',
    'Room',
    'Session Date',
    'ERP ID',
    'Student Name',
    'Roll Number',
    'Status',
    'Method',
    'Marked At',
    'Reason / Note',
  ];

  const rows = snapshot.roster.map((item) => [
    snapshot.summary.sessionCode,
    snapshot.summary.subjectInfo.code,
    snapshot.summary.subjectInfo.name,
    snapshot.summary.classInfo.name,
    snapshot.summary.divisionInfo.name,
    snapshot.summary.room ?? '',
    snapshot.summary.startedAt,
    item.erpId,
    item.fullName,
    item.rollNumber ?? '',
    item.status,
    item.markedMethod ?? '',
    item.markedAt ?? '',
    item.overrideReason ?? '',
  ]);

  const csvContent = buildCsvContent(headers, rows);
  const saved = saveCsvToLocalExports(`session_${snapshot.summary.sessionCode}`, csvContent);
  return { filename: saved.filename, csvContent };
}
