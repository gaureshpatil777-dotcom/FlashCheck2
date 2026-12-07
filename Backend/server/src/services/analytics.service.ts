import { ATTENDANCE_STATUSES, SESSION_STATUSES } from '@flashcheck/shared';
import { prisma } from '../config/prisma.js';
import { getOrCreateAppSettings } from './attendance.service.js';

export interface AnalyticsQuery {
  range?: '7d' | '30d' | '90d' | 'all';
  granularity?: 'daily' | 'weekly' | 'monthly';
  classId?: string;
  subjectId?: string;
  from?: string;
  to?: string;
  month?: string;
}

function getRangeBounds(query: AnalyticsQuery): { start?: Date; end?: Date } {
  if (query.from || query.to) {
    return {
      start: query.from ? new Date(`${query.from}T00:00:00.000Z`) : undefined,
      end: query.to ? new Date(`${query.to}T23:59:59.999Z`) : undefined,
    };
  }

  const now = new Date();
  if (query.range === '7d') {
    const s = new Date(now);
    s.setDate(now.getDate() - 6);
    s.setHours(0, 0, 0, 0);
    return { start: s, end: now };
  }
  if (query.range === '90d') {
    const s = new Date(now);
    s.setDate(now.getDate() - 89);
    s.setHours(0, 0, 0, 0);
    return { start: s, end: now };
  }
  if (query.range === 'all') {
    return {};
  }

  // Default: last 30 days
  const s = new Date(now);
  s.setDate(now.getDate() - 29);
  s.setHours(0, 0, 0, 0);
  return { start: s, end: now };
}

function getBucketKey(date: Date, granularity: 'daily' | 'weekly' | 'monthly'): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  if (granularity === 'monthly') {
    return `${year}-${month}`;
  }
  if (granularity === 'weekly') {
    const copy = new Date(date);
    const weekday = copy.getDay();
    const diff = copy.getDate() - weekday + (weekday === 0 ? -6 : 1);
    copy.setDate(diff);
    const wy = copy.getFullYear();
    const wm = String(copy.getMonth() + 1).padStart(2, '0');
    const wd = String(copy.getDate()).padStart(2, '0');
    return `${wy}-${wm}-${wd}`;
  }
  return `${year}-${month}-${day}`;
}

function formatBucketLabel(key: string, granularity: 'daily' | 'weekly' | 'monthly'): string {
  if (granularity === 'monthly') {
    const [y, m] = key.split('-');
    return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('en-US', {
      month: 'short',
      year: '2-digit',
    });
  }
  if (granularity === 'weekly') {
    return `Wk ${key.slice(5)}`;
  }
  const d = new Date(`${key}T12:00:00`);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export async function getInstitutionalAnalytics(query: AnalyticsQuery = {}) {
  const settings = await getOrCreateAppSettings();
  const granularity = query.granularity ?? 'daily';
  const { start, end } = getRangeBounds(query);

  const [
    totalStudents,
    totalTeachers,
    totalClasses,
    totalSubjects,
    activeSessionsCount,
    classes,
    subjects,
    filteredRecords,
    allTimeRecords,
    recentSessions,
    recentAudits,
  ] = await Promise.all([
    prisma.student.count({ where: { user: { isActive: true } } }),
    prisma.teacher.count({ where: { user: { isActive: true } } }),
    prisma.class.count({ where: { isActive: true } }),
    prisma.subject.count({ where: { isActive: true } }),
    prisma.attendanceSession.count({ where: { status: SESSION_STATUSES.ACTIVE } }),
    prisma.class.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
    prisma.subject.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    prisma.attendanceRecord.findMany({
      where: {
        session: {
          ...(query.classId ? { classId: query.classId } : {}),
          ...(query.subjectId ? { subjectId: query.subjectId } : {}),
          ...(start || end
            ? {
                startedAt: {
                  ...(start ? { gte: start } : {}),
                  ...(end ? { lte: end } : {}),
                },
              }
            : {}),
        },
      },
      include: {
        student: {
          include: {
            user: true,
            class: true,
            division: true,
          },
        },
        session: {
          include: {
            class: true,
            division: true,
            subject: true,
          },
        },
      },
      orderBy: { session: { startedAt: 'asc' } },
    }),
    prisma.attendanceRecord.findMany({
      where: {
        session: {
          ...(query.classId ? { classId: query.classId } : {}),
          ...(query.subjectId ? { subjectId: query.subjectId } : {}),
        },
      },
      select: {
        status: true,
        session: { select: { startedAt: true } },
      },
    }),
    prisma.attendanceSession.findMany({
      where: {
        ...(query.classId ? { classId: query.classId } : {}),
        ...(query.subjectId ? { subjectId: query.subjectId } : {}),
      },
      include: {
        class: true,
        division: true,
        subject: true,
        teacher: { include: { user: true } },
        rosters: { select: { status: true } },
      },
      orderBy: { startedAt: 'desc' },
      take: 10,
    }),
    prisma.auditLog.findMany({
      include: { actor: { select: { fullName: true, erpId: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: 12,
    }),
  ]);

  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  let todayPresent = 0;
  let todayTotal = 0;
  let monthPresent = 0;
  let monthTotal = 0;
  let instPresent = 0;
  let instTotal = 0;

  for (const r of allTimeRecords) {
    const ok = r.status === ATTENDANCE_STATUSES.PRESENT || r.status === ATTENDANCE_STATUSES.EXCUSED;
    instTotal += 1;
    if (ok) instPresent += 1;
    if (r.session.startedAt >= todayStart) {
      todayTotal += 1;
      if (ok) todayPresent += 1;
    }
    if (r.session.startedAt >= monthStart) {
      monthTotal += 1;
      if (ok) monthPresent += 1;
    }
  }

  let distPresent = 0;
  let distExcused = 0;
  let distAbsent = 0;

  const trendMap = new Map<
    string,
    { present: number; excused: number; absent: number; total: number }
  >();
  const classMap = new Map<
    string,
    { classId: string; classCode: string; className: string; present: number; total: number }
  >();
  const subjectMap = new Map<
    string,
    { subjectId: string; subjectCode: string; subjectName: string; present: number; total: number }
  >();
  const studentMap = new Map<
    string,
    {
      studentId: string;
      erpId: string;
      fullName: string;
      className: string;
      divisionName: string;
      present: number;
      total: number;
    }
  >();
  const heatmapMap = new Map<string, { present: number; total: number }>();

  for (const c of classes) {
    classMap.set(c.id, {
      classId: c.id,
      classCode: c.code,
      className: c.name,
      present: 0,
      total: 0,
    });
  }

  for (const s of subjects) {
    subjectMap.set(s.id, {
      subjectId: s.id,
      subjectCode: s.code,
      subjectName: s.name,
      present: 0,
      total: 0,
    });
  }

  const heatmapMonthPrefix =
    query.month && /^\d{4}-\d{2}$/.test(query.month)
      ? query.month
      : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  for (const r of filteredRecords) {
    const isPresent = r.status === ATTENDANCE_STATUSES.PRESENT;
    const isExcused = r.status === ATTENDANCE_STATUSES.EXCUSED;
    const isAttended = isPresent || isExcused;

    if (isPresent) distPresent += 1;
    else if (isExcused) distExcused += 1;
    else distAbsent += 1;

    const bucket = getBucketKey(r.session.startedAt, granularity);
    const t = trendMap.get(bucket) ?? { present: 0, excused: 0, absent: 0, total: 0 };
    t.total += 1;
    if (isPresent) t.present += 1;
    else if (isExcused) t.excused += 1;
    else t.absent += 1;
    trendMap.set(bucket, t);

    const cStat = classMap.get(r.session.classId);
    if (cStat) {
      cStat.total += 1;
      if (isAttended) cStat.present += 1;
    }

    const sStat = subjectMap.get(r.session.subjectId);
    if (sStat) {
      sStat.total += 1;
      if (isAttended) sStat.present += 1;
    }

    const stuStat = studentMap.get(r.studentId) ?? {
      studentId: r.studentId,
      erpId: r.student.erpId,
      fullName: r.student.user.fullName,
      className: r.student.class.name,
      divisionName: r.student.division.name,
      present: 0,
      total: 0,
    };
    stuStat.total += 1;
    if (isAttended) stuStat.present += 1;
    studentMap.set(r.studentId, stuStat);

    const dayKey = getBucketKey(r.session.startedAt, 'daily');
    if (dayKey.startsWith(heatmapMonthPrefix)) {
      const h = heatmapMap.get(dayKey) ?? { present: 0, total: 0 };
      h.total += 1;
      if (isAttended) h.present += 1;
      heatmapMap.set(dayKey, h);
    }
  }

  const distTotal = distPresent + distExcused + distAbsent;

  const trend = Array.from(trendMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, d]) => ({
      key,
      label: formatBucketLabel(key, granularity),
      present: d.present,
      excused: d.excused,
      absent: d.absent,
      total: d.total,
      percentage:
        d.total > 0 ? Math.round(((d.present + d.excused) / d.total) * 1000) / 10 : 0,
    }));

  const classComparison = Array.from(classMap.values()).map((c) => ({
    ...c,
    percentage: c.total > 0 ? Math.round((c.present / c.total) * 1000) / 10 : 0,
  }));

  const subjectComparison = Array.from(subjectMap.values()).map((s) => ({
    ...s,
    percentage: s.total > 0 ? Math.round((s.present / s.total) * 1000) / 10 : 0,
  }));

  const lowAttendanceStudents = Array.from(studentMap.values())
    .map((stu) => ({
      ...stu,
      percentage: stu.total > 0 ? Math.round((stu.present / stu.total) * 1000) / 10 : 0,
    }))
    .filter((stu) => stu.total > 0 && stu.percentage < settings.lowAttendanceThreshold)
    .sort((a, b) => a.percentage - b.percentage);

  const monthlyHeatmap = Array.from(heatmapMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, h]) => ({
      date,
      present: h.present,
      total: h.total,
      percentage: h.total > 0 ? Math.round((h.present / h.total) * 1000) / 10 : 0,
    }));

  return {
    kpis: {
      totalStudents,
      totalTeachers,
      totalClasses,
      totalSubjects,
      activeSessions: activeSessionsCount,
      todayAttendancePercentage:
        todayTotal > 0 ? Math.round((todayPresent / todayTotal) * 1000) / 10 : 0,
      monthlyAttendancePercentage:
        monthTotal > 0 ? Math.round((monthPresent / monthTotal) * 1000) / 10 : 0,
      institutionalAttendancePercentage:
        instTotal > 0 ? Math.round((instPresent / instTotal) * 1000) / 10 : 0,
      lowAttendanceThreshold: settings.lowAttendanceThreshold,
    },
    distribution: {
      total: distTotal,
      present: distPresent,
      excused: distExcused,
      absent: distAbsent,
      presentPct: distTotal > 0 ? Math.round((distPresent / distTotal) * 1000) / 10 : 0,
      excusedPct: distTotal > 0 ? Math.round((distExcused / distTotal) * 1000) / 10 : 0,
      absentPct: distTotal > 0 ? Math.round((distAbsent / distTotal) * 1000) / 10 : 0,
    },
    trend,
    classComparison,
    subjectComparison,
    heatmapMonth: heatmapMonthPrefix,
    monthlyHeatmap,
    lowAttendanceStudents,
    sessionHistory: recentSessions.map((s) => {
      const total = s.rosters.length;
      const present = s.rosters.filter(
        (r) => r.status === ATTENDANCE_STATUSES.PRESENT || r.status === ATTENDANCE_STATUSES.EXCUSED,
      ).length;
      return {
        id: s.id,
        sessionCode: s.sessionCode,
        status: s.status,
        className: s.class.name,
        divisionName: s.division.name,
        subjectCode: s.subject.code,
        subjectName: s.subject.name,
        teacherName: s.teacher.user.fullName,
        startedAt: s.startedAt.toISOString(),
        present,
        total,
        percentage: total > 0 ? Math.round((present / total) * 1000) / 10 : 0,
      };
    }),
    recentActivity: recentAudits.map((a) => ({
      id: a.id,
      action: a.action,
      targetType: a.targetType,
      targetId: a.targetId,
      actorName: a.actor?.fullName ?? 'System',
      actorRole: a.actorRole ?? 'SYSTEM',
      actorErpId: a.actorErpId ?? '',
      reason: a.reason,
      createdAt: a.createdAt.toISOString(),
    })),
    filtersMeta: {
      classes: classes.map((c) => ({ id: c.id, code: c.code, name: c.name })),
      subjects: subjects.map((s) => ({ id: s.id, code: s.code, name: s.name })),
    },
  };
}
