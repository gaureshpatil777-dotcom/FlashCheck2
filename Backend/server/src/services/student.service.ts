import { ATTENDANCE_STATUSES, SESSION_STATUSES } from '@flashcheck/shared';
import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { getOrCreateAppSettings } from './attendance.service.js';

function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function getStudentDashboard(userId: string) {
  const student = await prisma.student.findUnique({
    where: { userId },
    include: {
      user: true,
      class: true,
      division: true,
      enrollments: {
        where: { isActive: true },
        include: { subject: true },
      },
    },
  });

  if (!student) {
    throw new AppError(404, 'Student profile not found', 'STUDENT_NOT_FOUND');
  }

  const settings = await getOrCreateAppSettings();

  const records = await prisma.attendanceRecord.findMany({
    where: { studentId: student.id },
    include: {
      session: {
        include: {
          subject: true,
          teacher: { include: { user: true } },
        },
      },
    },
    orderBy: { markedAt: 'desc' },
  });

  let presentCount = 0;
  let absentCount = 0;
  let excusedCount = 0;

  const subjectMap = new Map<
    string,
    {
      subjectId: string;
      subjectCode: string;
      subjectName: string;
      present: number;
      absent: number;
      excused: number;
      total: number;
    }
  >();

  for (const enr of student.enrollments) {
    subjectMap.set(enr.subjectId, {
      subjectId: enr.subjectId,
      subjectCode: enr.subject.code,
      subjectName: enr.subject.name,
      present: 0,
      absent: 0,
      excused: 0,
      total: 0,
    });
  }

  const now = new Date();
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const calendarDays = new Map<string, { present: number; absent: number; total: number }>();

  for (const record of records) {
    const isPresent = record.status === ATTENDANCE_STATUSES.PRESENT;
    const isExcused = record.status === ATTENDANCE_STATUSES.EXCUSED;
    if (isPresent) presentCount += 1;
    else if (isExcused) excusedCount += 1;
    else absentCount += 1;

    const existingSubj = subjectMap.get(record.session.subjectId) ?? {
      subjectId: record.session.subjectId,
      subjectCode: record.session.subject.code,
      subjectName: record.session.subject.name,
      present: 0,
      absent: 0,
      excused: 0,
      total: 0,
    };
    existingSubj.total += 1;
    if (isPresent) existingSubj.present += 1;
    else if (isExcused) existingSubj.excused += 1;
    else existingSubj.absent += 1;
    subjectMap.set(record.session.subjectId, existingSubj);

    const dateKey = toLocalDateKey(record.session.startedAt);
    if (dateKey.startsWith(currentMonthPrefix)) {
      const dayEntry = calendarDays.get(dateKey) ?? { present: 0, absent: 0, total: 0 };
      dayEntry.total += 1;
      if (isPresent || isExcused) dayEntry.present += 1;
      else dayEntry.absent += 1;
      calendarDays.set(dateKey, dayEntry);
    }
  }

  const totalSessions = records.length;
  const overallPercentage =
    totalSessions > 0
      ? Math.round(((presentCount + excusedCount) / totalSessions) * 1000) / 10
      : 0;

  const subjectBreakdown = Array.from(subjectMap.values()).map((s) => ({
    ...s,
    percentage: s.total > 0 ? Math.round(((s.present + s.excused) / s.total) * 1000) / 10 : 0,
  }));

  const calendar = Array.from(calendarDays.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, stats]) => ({
      date,
      status: stats.absent === 0 ? 'PRESENT' : stats.present > 0 ? 'PARTIAL' : 'ABSENT',
      ...stats,
    }));

  const recentActivity = records.slice(0, 10).map((r) => ({
    id: r.id,
    sessionId: r.sessionId,
    sessionCode: r.session.sessionCode,
    subjectId: r.session.subjectId,
    subjectCode: r.session.subject.code,
    subjectName: r.session.subject.name,
    room: r.session.room,
    teacherName: r.session.teacher.user.fullName,
    status: r.status,
    source: r.source,
    markedAt: r.markedAt.toISOString(),
    sessionDate: r.session.startedAt.toISOString(),
    note: r.note,
  }));

  const activeSessions = await getStudentActiveSessions(userId);

  return {
    profile: {
      studentId: student.id,
      erpId: student.erpId,
      fullName: student.user.fullName,
      email: student.user.email,
      rollNumber: student.rollNumber,
      avatarUrl: student.user.avatarUrl,
      className: student.class.name,
      classCode: student.class.code,
      semester: student.class.semester,
      divisionName: student.division.name,
    },
    summary: {
      overallPercentage,
      targetPercentage: settings.lowAttendanceThreshold,
      presentCount,
      absentCount,
      excusedCount,
      totalConducted: totalSessions,
    },
    subjectBreakdown,
    calendarMonth: currentMonthPrefix,
    calendar,
    recentActivity,
    activeSessions: activeSessions.sessions,
    geolocationEnabled: settings.geolocationEnabled,
  };
}

export async function getStudentActiveSessions(userId: string) {
  const student = await prisma.student.findUnique({
    where: { userId },
    include: { class: true, division: true },
  });
  if (!student) {
    throw new AppError(404, 'Student profile not found', 'STUDENT_NOT_FOUND');
  }

  const settings = await getOrCreateAppSettings();

  const rosters = await prisma.sessionRoster.findMany({
    where: {
      studentId: student.id,
      session: {
        status: SESSION_STATUSES.ACTIVE,
      },
    },
    include: {
      session: {
        include: {
          subject: true,
          class: true,
          division: true,
          teacher: { include: { user: true } },
        },
      },
    },
    orderBy: {
      session: { startedAt: 'desc' },
    },
  });

  return {
    geolocationEnabled: settings.geolocationEnabled,
    permittedRadiusMeters: settings.permittedRadiusMeters,
    sessions: rosters.map((r) => ({
      sessionId: r.session.id,
      sessionCode: r.session.sessionCode,
      subjectCode: r.session.subject.code,
      subjectName: r.session.subject.name,
      className: r.session.class.name,
      divisionName: r.session.division.name,
      room: r.session.room,
      teacherName: r.session.teacher.user.fullName,
      startedAt: r.session.startedAt.toISOString(),
      qrRotationIntervalSec: r.session.qrRotationIntervalSec,
      myStatus: r.status,
      alreadyMarked: r.status === 'PRESENT',
    })),
  };
}

export async function getStudentHistory(
  userId: string,
  filters: {
    subjectId?: string;
    from?: string;
    to?: string;
    month?: string;
  },
) {
  const student = await prisma.student.findUnique({
    where: { userId },
    include: {
      enrollments: {
        where: { isActive: true },
        include: { subject: true },
      },
    },
  });

  if (!student) {
    throw new AppError(404, 'Student profile not found', 'STUDENT_NOT_FOUND');
  }

  let startDate: Date | undefined;
  let endDate: Date | undefined;

  if (filters.month && /^\d{4}-\d{2}$/.test(filters.month)) {
    const [yearStr, monthStr] = filters.month.split('-');
    const y = Number(yearStr);
    const m = Number(monthStr);
    startDate = new Date(y, m - 1, 1, 0, 0, 0, 0);
    endDate = new Date(y, m, 0, 23, 59, 59, 999);
  } else {
    if (filters.from) {
      startDate = new Date(`${filters.from}T00:00:00.000Z`);
    }
    if (filters.to) {
      endDate = new Date(`${filters.to}T23:59:59.999Z`);
    }
  }

  const records = await prisma.attendanceRecord.findMany({
    where: {
      studentId: student.id,
      session: {
        ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
        ...(startDate || endDate
          ? {
              startedAt: {
                ...(startDate ? { gte: startDate } : {}),
                ...(endDate ? { lte: endDate } : {}),
              },
            }
          : {}),
      },
    },
    include: {
      session: {
        include: {
          subject: true,
          teacher: { include: { user: true } },
        },
      },
    },
    orderBy: {
      session: { startedAt: 'desc' },
    },
  });

  const dayMap = new Map<string, { present: number; absent: number; total: number }>();
  const subjectStats = new Map<
    string,
    { subjectId: string; subjectCode: string; subjectName: string; present: number; total: number }
  >();

  let present = 0;
  let absent = 0;
  let excused = 0;

  for (const r of records) {
    const isPresent = r.status === ATTENDANCE_STATUSES.PRESENT;
    const isExcused = r.status === ATTENDANCE_STATUSES.EXCUSED;
    if (isPresent) present += 1;
    else if (isExcused) excused += 1;
    else absent += 1;

    const dateKey = toLocalDateKey(r.session.startedAt);
    const d = dayMap.get(dateKey) ?? { present: 0, absent: 0, total: 0 };
    d.total += 1;
    if (isPresent || isExcused) d.present += 1;
    else d.absent += 1;
    dayMap.set(dateKey, d);

    const subj = subjectStats.get(r.session.subjectId) ?? {
      subjectId: r.session.subjectId,
      subjectCode: r.session.subject.code,
      subjectName: r.session.subject.name,
      present: 0,
      total: 0,
    };
    subj.total += 1;
    if (isPresent || isExcused) subj.present += 1;
    subjectStats.set(r.session.subjectId, subj);
  }

  const trend = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, d]) => ({
      date,
      present: d.present,
      absent: d.absent,
      total: d.total,
      percentage: d.total > 0 ? Math.round((d.present / d.total) * 1000) / 10 : 0,
    }));

  const calendar = trend.map((item) => ({
    date: item.date,
    status: item.absent === 0 ? 'PRESENT' : item.present > 0 ? 'PARTIAL' : 'ABSENT',
    present: item.present,
    absent: item.absent,
    total: item.total,
  }));

  const total = records.length;

  return {
    subjects: student.enrollments.map((e) => ({
      id: e.subject.id,
      code: e.subject.code,
      name: e.subject.name,
    })),
    summary: {
      total,
      present,
      absent,
      excused,
      percentage: total > 0 ? Math.round(((present + excused) / total) * 1000) / 10 : 0,
    },
    subjectBreakdown: Array.from(subjectStats.values()).map((s) => ({
      ...s,
      percentage: s.total > 0 ? Math.round((s.present / s.total) * 1000) / 10 : 0,
    })),
    calendar,
    trend,
    records: records.map((r) => ({
      id: r.id,
      sessionId: r.sessionId,
      sessionCode: r.session.sessionCode,
      subjectId: r.session.subjectId,
      subjectCode: r.session.subject.code,
      subjectName: r.session.subject.name,
      room: r.session.room,
      teacherName: r.session.teacher.user.fullName,
      status: r.status,
      source: r.source,
      markedAt: r.markedAt.toISOString(),
      sessionDate: r.session.startedAt.toISOString(),
      note: r.note,
      geoVerified: r.geoVerified,
      distanceMeters: r.distanceMeters,
    })),
  };
}
