import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  Calendar,
  DoorOpen,
  GraduationCap,
  IdCard,
  Mail,
  Radio,
  Search,
  UserCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  AttendanceDistributionChart,
  AttendanceTrendChart,
  ComparisonBarChart,
  MonthlyHeatmapGrid,
  type DistributionData,
  type HeatmapDay,
  type TrendPoint,
} from '../../charts/InstitutionalCharts';
import { StatusChip, getAttendanceTone } from '../../components/common/StatusChip';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { apiFetch } from '../../services/api';
import { MANAGEMENT_NAV_ITEMS, MANAGEMENT_PROFILE_ROUTE } from './managementNav';

interface ManagementAnalyticsResponse {
  kpis: {
    totalStudents: number;
    totalTeachers: number;
    totalClasses: number;
    totalSubjects: number;
    activeSessions: number;
    todayAttendancePercentage: number;
    monthlyAttendancePercentage: number;
    institutionalAttendancePercentage: number;
    lowAttendanceThreshold: number;
  };
  distribution: DistributionData;
  trend: TrendPoint[];
  classComparison: Array<{
    classId: string;
    classCode: string;
    className: string;
    present: number;
    total: number;
    percentage: number;
  }>;
  subjectComparison: Array<{
    subjectId: string;
    subjectCode: string;
    subjectName: string;
    present: number;
    total: number;
    percentage: number;
  }>;
  heatmapMonth: string;
  monthlyHeatmap: HeatmapDay[];
  lowAttendanceStudents: Array<{
    studentId: string;
    erpId: string;
    fullName: string;
    className: string;
    divisionName: string;
    present: number;
    total: number;
    percentage: number;
  }>;
  sessionHistory: Array<{
    id: string;
    sessionCode: string;
    status: string;
    className: string;
    divisionName: string;
    subjectCode: string;
    subjectName: string;
    teacherName: string;
    startedAt: string;
    present: number;
    total: number;
    percentage: number;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    targetType: string;
    actorName: string;
    actorRole: string;
    reason: string | null;
    createdAt: string;
  }>;
  filtersMeta: {
    classes: Array<{ id: string; code: string; name: string }>;
    subjects: Array<{ id: string; code: string; name: string }>;
  };
}

export function ManagementDashboardPage() {
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [classId, setClassId] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [comparisonMode, setComparisonMode] = useState<'class' | 'subject'>('class');
  const [notifiedIds, setNotifiedIds] = useState<Set<string>>(new Set());

  const params = new URLSearchParams({ range, granularity });
  if (classId) params.set('classId', classId);

  const { data, isLoading, error } = useQuery({
    queryKey: ['management-dashboard', range, granularity, classId],
    queryFn: () =>
      apiFetch<ManagementAnalyticsResponse>(`/api/management/dashboard?${params.toString()}`),
    refetchInterval: 30_000,
  });

  const notifyMutation = useMutation({
    mutationFn: (studentId: string) =>
      apiFetch(`/api/management/students/${studentId}/notify`, { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: (_res, studentId) => {
      setNotifiedIds((prev) => new Set(prev).add(studentId));
    },
  });

  const q = searchTerm.trim().toLowerCase();
  const filteredLowStudents =
    data?.lowAttendanceStudents.filter(
      (s) =>
        !q ||
        s.fullName.toLowerCase().includes(q) ||
        s.erpId.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q),
    ) ?? [];

  const comparisonItems =
    comparisonMode === 'class'
      ? (data?.classComparison ?? []).map((c) => ({
          label: c.className,
          code: c.classCode,
          present: c.present,
          total: c.total,
          percentage: c.percentage,
        }))
      : (data?.subjectComparison ?? []).map((s) => ({
          label: s.subjectName,
          code: s.subjectCode,
          present: s.present,
          total: s.total,
          percentage: s.percentage,
        }));

  return (
    <WorkspaceLayout
      roleTitle="Smart Attendance"
      brandIcon="shield"
      navItems={MANAGEMENT_NAV_ITEMS}
      profileRoute={MANAGEMENT_PROFILE_ROUTE}
      headerTitle={
        <h1 className="font-headline-md text-lg sm:text-headline-md text-on-surface truncate">
          Institutional Command Centre
        </h1>
      }
      headerBadge={
        <StatusChip label="TELEMETRY LIVE" tone="success" pulse className="hidden sm:inline-flex" />
      }
      headerExtras={
        <div className="flex items-center gap-2">
          <div className="relative hidden xl:block w-60">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search ERP ID, student, class..."
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-surface-container-low border border-outline-variant/20 text-sm text-on-surface placeholder:text-on-surface-variant"
            />
          </div>

          <select
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            aria-label="Filter by Class"
            className="hidden md:block h-10 rounded-lg bg-surface-container-low border border-outline-variant/20 text-sm text-on-surface"
          >
            <option value="">All Classes</option>
            {data?.filtersMeta.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>

          <div className="relative flex items-center">
            <Calendar className="w-4 h-4 text-primary absolute left-3 pointer-events-none" />
            <select
              value={range}
              onChange={(e) => setRange(e.target.value as '7d' | '30d' | '90d' | 'all')}
              aria-label="Date range"
              className="h-10 pl-9 pr-7 rounded-lg bg-surface-container-low border border-outline-variant/20 text-sm text-on-surface"
            >
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
              <option value="all">All Time</option>
            </select>
          </div>
        </div>
      }
    >
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-gutter">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-surface-container-low border border-outline-variant/20 animate-pulse" />
          ))}
        </div>
      ) : error || !data ? (
        <div className="rounded-xl bg-error-container/20 border border-error/40 p-6 text-error">
          Failed to load institutional telemetry.
        </div>
      ) : (
        <div className="space-y-space-lg">
          {/* Top Row: 6 KPI Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-gutter">
            <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md hover:border-primary/30 transition-all">
              <div className="flex items-center justify-between mb-2">
                <span className="font-label-md text-label-md text-on-surface-variant">Total Students</span>
                <GraduationCap className="w-[18px] h-[18px] text-primary" />
              </div>
              <div className="font-mono-metric text-mono-metric text-on-surface mb-1 tabular-nums">
                {data.kpis.totalStudents}
              </div>
              <div className="flex items-center justify-between">
                <span className="font-mono-badge text-mono-badge text-secondary">Active Enrolled</span>
                <svg className="w-14 h-5" fill="none" viewBox="0 0 64 20">
                  <path className="text-secondary" d="M2 16 L14 13 L26 14 L38 9 L50 10 L62 4" stroke="currentColor" strokeLinecap="round" strokeWidth="1.75" />
                </svg>
              </div>
            </div>

            <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md hover:border-primary/30 transition-all">
              <div className="flex items-center justify-between mb-2">
                <span className="font-label-md text-label-md text-on-surface-variant">Total Teachers</span>
                <IdCard className="w-[18px] h-[18px] text-tertiary" />
              </div>
              <div className="font-mono-metric text-mono-metric text-on-surface mb-1 tabular-nums">
                {data.kpis.totalTeachers}
              </div>
              <div className="flex items-center justify-between">
                <span className="font-mono-badge text-mono-badge text-tertiary">Faculty</span>
                <svg className="w-14 h-5" fill="none" viewBox="0 0 64 20">
                  <path className="text-tertiary" d="M2 14 L18 14 L30 11 L46 11 L62 7" stroke="currentColor" strokeLinecap="round" strokeWidth="1.75" />
                </svg>
              </div>
            </div>

            <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md hover:border-primary/30 transition-all">
              <div className="flex items-center justify-between mb-2">
                <span className="font-label-md text-label-md text-on-surface-variant">Total Classes</span>
                <DoorOpen className="w-[18px] h-[18px] text-primary" />
              </div>
              <div className="font-mono-metric text-mono-metric text-on-surface mb-1 tabular-nums">
                {data.kpis.totalClasses}
              </div>
              <div className="flex items-center justify-between">
                <span className="font-mono-badge text-mono-badge text-primary">
                  {data.kpis.institutionalAttendancePercentage}% overall
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md hover:border-primary/30 transition-all">
              <div className="flex items-center justify-between mb-2">
                <span className="font-label-md text-label-md text-on-surface-variant">Total Subjects</span>
                <BookOpen className="w-[18px] h-[18px] text-secondary" />
              </div>
              <div className="font-mono-metric text-mono-metric text-on-surface mb-1 tabular-nums">
                {data.kpis.totalSubjects}
              </div>
              <div className="flex items-center justify-between">
                <span className="font-mono-badge text-mono-badge text-secondary">
                  {data.kpis.monthlyAttendancePercentage}% monthly
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md hover:border-primary/30 transition-all">
              <div className="flex items-center justify-between mb-2">
                <span className="font-label-md text-label-md text-on-surface-variant">Today&apos;s Attendance</span>
                <UserCheck className="w-[18px] h-[18px] text-secondary" />
              </div>
              <div className="font-mono-metric text-mono-metric text-on-surface mb-1 tabular-nums">
                {data.kpis.todayAttendancePercentage}%
              </div>
              <div className="flex items-center justify-between">
                <span className="font-mono-badge text-mono-badge text-secondary">
                  Target {data.kpis.lowAttendanceThreshold}%
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-surface-container-low border border-primary/30 p-space-md transition-all">
              <div className="flex items-center justify-between mb-2">
                <span className="font-label-md text-label-md text-on-surface-variant">Active Sessions</span>
                <Radio className="w-[18px] h-[18px] text-primary" />
              </div>
              <div className="font-mono-metric text-mono-metric text-primary mb-1 tabular-nums">
                {data.kpis.activeSessions}
              </div>
              <div className="flex items-center justify-between">
                <span className="font-mono-badge text-mono-badge text-primary">Live now</span>
              </div>
            </div>
          </section>

          {/* Row 2: 8-col Trend + 4-col Distribution */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter">
            <div className="lg:col-span-8">
              <AttendanceTrendChart
                data={data.trend}
                granularity={granularity}
                onGranularityChange={setGranularity}
              />
            </div>
            <div className="lg:col-span-4">
              <AttendanceDistributionChart data={data.distribution} />
            </div>
          </section>

          {/* Row 3: Class/Subject Comparison + Low Attendance Monitoring */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter">
            <div className="lg:col-span-6 rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-lg space-y-4">
              <div className="flex items-center justify-end gap-1">
                {(['class', 'subject'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setComparisonMode(tab)}
                    className={`px-3 py-1 rounded-md font-label-md text-xs capitalize ${
                      comparisonMode === tab
                        ? 'bg-primary-container text-on-primary-container font-semibold'
                        : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    By {tab}
                  </button>
                ))}
              </div>
              <ComparisonBarChart
                title={comparisonMode === 'class' ? 'Class Comparison' : 'Subject Comparison'}
                subtitle={
                  comparisonMode === 'class'
                    ? 'Attendance rate across academic classes'
                    : 'Attendance rate across courses'
                }
                items={comparisonItems}
              />
            </div>

            <div className="lg:col-span-6 rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-lg">
              <div className="flex items-center justify-between mb-space-lg">
                <div>
                  <h2 className="font-headline-sm text-headline-sm text-on-surface">
                    Low Attendance Monitoring
                  </h2>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">
                    Ranked threshold alerts (&lt;{data.kpis.lowAttendanceThreshold}%)
                  </p>
                </div>
                <StatusChip
                  label={`${filteredLowStudents.length} ALERTS`}
                  tone={filteredLowStudents.length > 0 ? 'danger' : 'success'}
                />
              </div>

              {filteredLowStudents.length === 0 ? (
                <p className="text-sm text-on-surface-variant py-8 text-center">
                  All enrolled students meet the {data.kpis.lowAttendanceThreshold}% threshold.
                </p>
              ) : (
                <div className="divide-y divide-outline-variant/20 max-h-64 overflow-y-auto">
                  {filteredLowStudents.map((stu, idx) => (
                    <div
                      key={stu.studentId}
                      className="py-3 flex items-center justify-between hover:bg-surface-container/40 px-2 rounded-lg transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono-data text-mono-data text-error w-5 shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0">
                          <div className="font-label-lg text-label-lg text-on-surface truncate">
                            {stu.fullName}
                          </div>
                          <div className="font-mono-data text-xs text-on-surface-variant truncate">
                            {stu.erpId} • {stu.className} ({stu.divisionName})
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <StatusChip label={`${stu.percentage}%`} tone="danger" />
                        <button
                          type="button"
                          title="Send Local Advisory Notification"
                          disabled={notifiedIds.has(stu.studentId) || notifyMutation.isPending}
                          onClick={() => notifyMutation.mutate(stu.studentId)}
                          className={`p-1.5 rounded-lg transition-colors ${
                            notifiedIds.has(stu.studentId)
                              ? 'text-secondary'
                              : 'text-on-surface-variant hover:text-primary'
                          }`}
                        >
                          <Mail className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Row 4: Monthly Heatmap + Recent Sessions & Admin Audit Activity */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter">
            <div className="lg:col-span-6 rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-lg">
              <MonthlyHeatmapGrid month={data.heatmapMonth} days={data.monthlyHeatmap} />
            </div>

            <div className="lg:col-span-6 rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-lg space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-headline-sm text-headline-sm text-on-surface">
                    Recent Administrative &amp; Session Activity
                  </h2>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">
                    Latest institutional events &amp; sessions
                  </p>
                </div>
                <Link to="/management/audit-logs" className="text-sm text-primary hover:underline">
                  Full Audit Log
                </Link>
              </div>

              <div className="divide-y divide-outline-variant/15 max-h-60 overflow-y-auto text-sm">
                {data.sessionHistory.slice(0, 4).map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-on-surface truncate">
                        <strong>{s.subjectCode}</strong> • {s.className} {s.divisionName} ({s.teacherName})
                      </div>
                      <div className="font-mono-data text-xs text-on-surface-variant">
                        {s.sessionCode} • {s.present}/{s.total} ({s.percentage}%)
                      </div>
                    </div>
                    <StatusChip label={s.status} tone={getAttendanceTone(s.status)} />
                  </div>
                ))}
                {data.recentActivity.slice(0, 4).map((a) => (
                  <div key={a.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-on-surface truncate">
                        <span className="font-mono-data text-primary mr-1.5">{a.action}</span>
                        by {a.actorName}
                      </div>
                      <div className="text-xs text-on-surface-variant truncate">
                        {a.targetType} {a.reason ? `• ${a.reason}` : ''}
                      </div>
                    </div>
                    <span className="font-mono-data text-xs text-on-surface-variant shrink-0">
                      {new Date(a.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}
    </WorkspaceLayout>
  );
}
