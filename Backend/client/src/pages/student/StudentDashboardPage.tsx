import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, QrCode, Radio, XCircle } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { AvatarBadge } from '../../components/common/AvatarBadge';
import { StatusChip } from '../../components/common/StatusChip';
import { StudentShellLayout } from '../../layouts/StudentShellLayout';
import { apiFetch } from '../../services/api';

interface StudentDashboardData {
  profile: {
    studentId: string;
    erpId: string;
    fullName: string;
    email: string;
    rollNumber: string | null;
    avatarUrl: string | null;
    className: string;
    classCode: string;
    semester: string;
    divisionName: string;
  };
  summary: {
    overallPercentage: number;
    targetPercentage: number;
    presentCount: number;
    absentCount: number;
    excusedCount: number;
    totalConducted: number;
  };
  subjectBreakdown: Array<{
    subjectId: string;
    subjectCode: string;
    subjectName: string;
    present: number;
    absent: number;
    total: number;
    percentage: number;
  }>;
  calendarMonth: string;
  calendar: Array<{
    date: string;
    status: 'PRESENT' | 'PARTIAL' | 'ABSENT';
    present: number;
    absent: number;
    total: number;
  }>;
  recentActivity: Array<{
    id: string;
    subjectCode: string;
    subjectName: string;
    room: string | null;
    status: string;
    source: string;
    markedAt: string;
    sessionDate: string;
  }>;
  activeSessions: Array<{
    sessionId: string;
    subjectCode: string;
    subjectName: string;
    room: string | null;
    teacherName: string;
    alreadyMarked: boolean;
  }>;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function StudentDashboardPage() {
  const navigate = useNavigate();

  const { data, isLoading, error } = useQuery({
    queryKey: ['student-dashboard'],
    queryFn: () => apiFetch<StudentDashboardData>('/api/student/dashboard'),
    refetchInterval: 20_000,
  });

  if (isLoading) {
    return (
      <StudentShellLayout>
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-36 rounded-xl bg-surface-container-low border border-outline-variant/20 animate-pulse" />
          ))}
        </div>
      </StudentShellLayout>
    );
  }

  if (error || !data) {
    return (
      <StudentShellLayout>
        <div className="rounded-xl bg-error-container/20 border border-error/30 p-space-md text-error">
          Failed to load student dashboard. Please refresh.
        </div>
      </StudentShellLayout>
    );
  }

  const firstName = data.profile.fullName.split(' ')[0] ?? data.profile.fullName;
  const pct = data.summary.overallPercentage;
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - Math.min(100, Math.max(0, pct)) / 100);
  const onTrack = pct >= data.summary.targetPercentage;

  const now = new Date();
  const [yearNum, monthNum] = data.calendarMonth.split('-').map(Number);
  const year = yearNum ?? now.getFullYear();
  const monthIdx = (monthNum ?? now.getMonth() + 1) - 1;
  const firstDayOfMonth = new Date(year, monthIdx, 1);
  const startWeekday = (firstDayOfMonth.getDay() + 6) % 7; // Mon=0 .. Sun=6
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const calendarMap = new Map(data.calendar.map((c) => [c.date, c]));
  const monthLabel = firstDayOfMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  return (
    <StudentShellLayout>
      {/* Profile & Scan CTA Card */}
      <section className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md">
        <div className="flex items-start justify-between gap-space-md">
          <div className="space-y-space-xs">
            <p className="font-label-md text-label-md text-secondary">
              {now.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
            <h1 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface">
              {getGreeting()}, {firstName}
            </h1>
            <div className="flex flex-wrap items-center gap-space-sm pt-space-xs">
              <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-surface-container-high border border-outline-variant/20 font-mono-data text-mono-data text-primary tabular-nums">
                {data.profile.erpId}
              </span>
              <span className="font-body-sm text-body-sm text-on-surface-variant">
                {data.profile.className} • {data.profile.divisionName}
              </span>
            </div>
          </div>
          <AvatarBadge fullName={data.profile.fullName} avatarUrl={data.profile.avatarUrl} size="lg" />
        </div>

        {data.activeSessions.length > 0 && (
          <div className="mt-space-md px-3 py-2 rounded-lg bg-secondary-container/15 border border-secondary/30 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Radio className="w-4 h-4 text-secondary animate-pulse shrink-0" />
              <span className="font-body-sm text-body-sm text-on-surface truncate">
                Live: <strong>{data.activeSessions[0]!.subjectCode}</strong> ({data.activeSessions[0]!.room ?? 'Active'})
              </span>
            </div>
            <StatusChip
              label={data.activeSessions[0]!.alreadyMarked ? 'Verified' : 'Open Now'}
              tone={data.activeSessions[0]!.alreadyMarked ? 'success' : 'primary'}
            />
          </div>
        )}

        <button
          type="button"
          onClick={() => navigate('/student/scan')}
          className="mt-space-md w-full py-3.5 px-space-md rounded-lg bg-primary-container text-on-primary-container font-label-lg text-label-lg font-semibold flex items-center justify-center gap-space-sm shadow-[0_0_24px_-4px_rgba(68,143,255,0.45)] hover:brightness-110 active:scale-[0.98] transition-all"
        >
          <QrCode className="w-5 h-5" />
          <span>Scan Attendance</span>
        </button>
      </section>

      {/* Overall Attendance Donut + Stat Pills */}
      <section className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md">
        <div className="flex items-center justify-between mb-space-md">
          <h2 className="font-headline-sm text-headline-sm text-on-surface">Overall Attendance</h2>
          <StatusChip
            label={onTrack ? 'On Track' : 'Below Target'}
            tone={onTrack ? 'success' : 'danger'}
          />
        </div>

        <div className="flex items-center justify-between gap-space-md">
          <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
              <circle
                className="text-surface-container-highest"
                cx="60"
                cy="60"
                fill="none"
                r={radius}
                stroke="currentColor"
                strokeWidth="10"
              />
              <circle
                className={onTrack ? 'text-secondary' : 'text-error'}
                cx="60"
                cy="60"
                fill="none"
                r={radius}
                stroke="currentColor"
                strokeDasharray={circumference}
                strokeDashoffset={strokeOffset}
                strokeLinecap="round"
                strokeWidth="10"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono-metric text-mono-metric text-on-surface tabular-nums">
                {pct}%
              </span>
              <span className="font-label-md text-label-md text-on-surface-variant">
                Target {data.summary.targetPercentage}%
              </span>
            </div>
          </div>

          <div className="flex-1 space-y-space-sm">
            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-surface-container border border-outline-variant/20">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-secondary" />
                <span className="font-body-sm text-body-sm text-on-surface-variant">Present</span>
              </div>
              <span className="font-mono-data text-mono-data text-on-surface tabular-nums">
                {data.summary.presentCount + data.summary.excusedCount}
              </span>
            </div>

            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-surface-container border border-outline-variant/20">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-error" />
                <span className="font-body-sm text-body-sm text-on-surface-variant">Absent</span>
              </div>
              <span className="font-mono-data text-mono-data text-on-surface tabular-nums">
                {data.summary.absentCount}
              </span>
            </div>

            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-surface-container border border-outline-variant/20">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-primary" />
                <span className="font-body-sm text-body-sm text-on-surface-variant">Total Classes</span>
              </div>
              <span className="font-mono-data text-mono-data text-on-surface tabular-nums">
                {data.summary.totalConducted}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Subject Breakdown */}
      <section className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md space-y-space-md">
        <div className="flex items-center justify-between">
          <h2 className="font-headline-sm text-headline-sm text-on-surface">Subject Breakdown</h2>
          <span className="font-label-md text-label-md text-primary">{data.profile.semester}</span>
        </div>

        {data.subjectBreakdown.length === 0 ? (
          <p className="font-body-sm text-body-sm text-on-surface-variant">
            No enrolled subject sessions recorded yet.
          </p>
        ) : (
          <div className="space-y-space-md">
            {data.subjectBreakdown.map((sub) => {
              const high = sub.percentage >= data.summary.targetPercentage;
              return (
                <div key={sub.subjectId} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-body-md text-body-md text-on-surface truncate">
                      {sub.subjectName}
                    </span>
                    <span
                      className={`font-mono-data text-mono-data tabular-nums ${
                        high ? 'text-secondary' : 'text-error'
                      }`}
                    >
                      {sub.percentage}% ({sub.present}/{sub.total})
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface-container-highest overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        sub.percentage >= 88
                          ? 'bg-secondary'
                          : high
                            ? 'bg-primary-container'
                            : 'bg-error'
                      }`}
                      style={{ width: `${sub.percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Compact Monthly Attendance Calendar */}
      <section className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md space-y-space-md">
        <div className="flex items-center justify-between">
          <h2 className="font-headline-sm text-headline-sm text-on-surface">{monthLabel}</h2>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-label-md text-label-md text-on-surface-variant">
              <span className="w-2 h-2 rounded-full bg-secondary" /> Present
            </span>
            <span className="inline-flex items-center gap-1.5 font-label-md text-label-md text-on-surface-variant">
              <span className="w-2 h-2 rounded-full bg-error" /> Absent
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center font-label-md text-label-md text-on-surface-variant">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, idx) => (
            <span key={idx}>{d}</span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center font-mono-data text-mono-data tabular-nums">
          {Array.from({ length: startWeekday }).map((_, idx) => (
            <span key={`pad-${idx}`} className="py-1.5" />
          ))}
          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const day = idx + 1;
            const dateKey = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const entry = calendarMap.get(dateKey);
            const isToday = dateKey === todayStr;

            return (
              <div
                key={dateKey}
                className={`py-1 rounded-lg flex flex-col items-center gap-0.5 ${
                  isToday
                    ? 'bg-primary-container/20 border border-primary/40'
                    : entry
                      ? 'bg-surface-container'
                      : ''
                }`}
              >
                <span className={isToday ? 'text-primary font-semibold' : 'text-on-surface'}>
                  {day}
                </span>
                {entry && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      entry.status === 'ABSENT'
                        ? 'bg-error'
                        : entry.status === 'PARTIAL'
                          ? 'bg-warning'
                          : 'bg-secondary'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent Activity */}
      <section className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md space-y-space-md">
        <div className="flex items-center justify-between">
          <h2 className="font-headline-sm text-headline-sm text-on-surface">Recent Activity</h2>
          <Link to="/student/history" className="font-label-md text-label-md text-primary hover:underline">
            View all
          </Link>
        </div>

        {data.recentActivity.length === 0 ? (
          <p className="font-body-sm text-body-sm text-on-surface-variant">
            No attendance records yet.
          </p>
        ) : (
          <div className="divide-y divide-outline-variant/20">
            {data.recentActivity.slice(0, 5).map((item) => {
              const isPresent = item.status === 'PRESENT' || item.status === 'EXCUSED';
              return (
                <div
                  key={item.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-space-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                        isPresent
                          ? 'bg-secondary-container/15 border-secondary/25 text-secondary'
                          : 'bg-error-container/20 border-error/25 text-error'
                      }`}
                    >
                      {isPresent ? (
                        <CheckCircle2 className="w-[18px] h-[18px]" />
                      ) : (
                        <XCircle className="w-[18px] h-[18px]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-body-md text-body-md text-on-surface truncate">
                        {item.subjectName}
                      </p>
                      <p className="font-body-sm text-body-sm text-on-surface-variant truncate">
                        {item.room ?? item.subjectCode} • {item.source}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusChip
                      label={item.status}
                      tone={isPresent ? 'success' : 'danger'}
                    />
                    <p className="font-mono-data text-mono-data text-on-surface-variant mt-0.5 tabular-nums">
                      {new Date(item.markedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </StudentShellLayout>
  );
}
