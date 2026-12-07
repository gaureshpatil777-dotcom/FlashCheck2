import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Play, Radio, Users } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatusChip, getAttendanceTone } from '../../components/common/StatusChip';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { ApiError, apiFetch } from '../../services/api';
import { TEACHER_NAV_ITEMS, TEACHER_PROFILE_ROUTE } from './teacherNav';

interface TeacherDashboardResponse {
  teacher: {
    id: string;
    erpId: string;
    fullName: string;
    department: string;
    designation: string;
  };
  kpis: {
    assignedClasses: number;
    assignedSubjects: number;
    sessionsConducted: number;
    activeSessions: number;
    todayPresent: number;
    todayTotal: number;
    todayPercentage: number;
  };
  assignments: Array<{
    id: string;
    classId: string;
    classCode: string;
    className: string;
    semester: string;
    divisionId: string;
    divisionName: string;
    divisionCode: string;
    subjectId: string;
    subjectCode: string;
    subjectName: string;
    enrolledCount: number;
  }>;
  activeSessions: Array<{
    id: string;
    sessionCode: string;
    subjectCode: string;
    subjectName: string;
    className: string;
    divisionName: string;
    room: string | null;
    startedAt: string;
    present: number;
    total: number;
    percentage: number;
  }>;
  recentSessions: Array<{
    id: string;
    sessionCode: string;
    status: string;
    subjectCode: string;
    subjectName: string;
    className: string;
    divisionName: string;
    room: string | null;
    startedAt: string;
    present: number;
    absent: number;
    pending: number;
    total: number;
    percentage: number;
  }>;
  weeklyTrend: Array<{
    date: string;
    label: string;
    present: number;
    total: number;
    percentage: number;
  }>;
  classStats: Array<{
    label: string;
    sessions: number;
    present: number;
    total: number;
    percentage: number;
  }>;
}

export function TeacherDashboardPage() {
  const navigate = useNavigate();
  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');
  const [room, setRoom] = useState('Room 402');
  const [startError, setStartError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['teacher-dashboard'],
    queryFn: async () => {
      const res = await apiFetch<TeacherDashboardResponse>('/api/teacher/dashboard');
      if (!selectedAssignmentId && res.assignments.length > 0) {
        setSelectedAssignmentId(res.assignments[0]!.id);
      }
      return res;
    },
    refetchInterval: 20_000,
  });

  const startMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ summary: { id: string } }>('/api/teacher/sessions/start', {
        method: 'POST',
        body: JSON.stringify({
          teachingAssignmentId: selectedAssignmentId || data?.assignments[0]?.id,
          room: room.trim() || undefined,
        }),
      }),
    onSuccess: (res) => {
      navigate(`/teacher/sessions/${res.summary.id}`);
    },
    onError: (err) => {
      setStartError(err instanceof ApiError ? err.message : 'Unable to start attendance session');
    },
  });

  const handleStartSession = (e: React.FormEvent) => {
    e.preventDefault();
    setStartError(null);
    startMutation.mutate();
  };

  const selectedAssignment =
    data?.assignments.find((a) => a.id === selectedAssignmentId) ?? data?.assignments[0];

  return (
    <WorkspaceLayout
      roleTitle="Faculty Workspace"
      navItems={TEACHER_NAV_ITEMS}
      profileRoute={TEACHER_PROFILE_ROUTE}
      headerTitle={
        <h1 className="font-headline-md text-lg sm:text-headline-md text-on-surface truncate">
          Teacher Command Center
        </h1>
      }
      headerBadge={
        data && data.kpis.activeSessions > 0 ? (
          <StatusChip
            label={`${data.kpis.activeSessions} LIVE SESSION`}
            tone="success"
            pulse
          />
        ) : undefined
      }
    >
      {isLoading || !data ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-gutter">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-surface-container-low border border-outline-variant/20 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-space-lg">
          {/* KPI Summary Row */}
          <section className="grid grid-cols-2 lg:grid-cols-5 gap-gutter">
            <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md">
              <span className="font-label-md text-label-md text-on-surface-variant">Assigned Classes</span>
              <div className="font-mono-metric text-mono-metric text-on-surface mt-1 tabular-nums">
                {data.kpis.assignedClasses}
              </div>
            </div>
            <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md">
              <span className="font-label-md text-label-md text-on-surface-variant">Assigned Subjects</span>
              <div className="font-mono-metric text-mono-metric text-primary mt-1 tabular-nums">
                {data.kpis.assignedSubjects}
              </div>
            </div>
            <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md">
              <span className="font-label-md text-label-md text-on-surface-variant">Sessions Conducted</span>
              <div className="font-mono-metric text-mono-metric text-on-surface mt-1 tabular-nums">
                {data.kpis.sessionsConducted}
              </div>
            </div>
            <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md">
              <span className="font-label-md text-label-md text-on-surface-variant">Today&apos;s Attendance</span>
              <div className="font-mono-metric text-mono-metric text-secondary mt-1 tabular-nums">
                {data.kpis.todayPercentage}%
              </div>
            </div>
            <div className="rounded-xl bg-surface-container-low border border-primary/30 p-space-md col-span-2 lg:col-span-1">
              <span className="font-label-md text-label-md text-on-surface-variant">Active Sessions</span>
              <div className="font-mono-metric text-mono-metric text-primary mt-1 tabular-nums">
                {data.kpis.activeSessions}
              </div>
            </div>
          </section>

          {/* Start Session + Active Sessions Grid */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter">
            <form
              onSubmit={handleStartSession}
              className="lg:col-span-5 rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-lg space-y-4 active-glow"
            >
              <div>
                <span className="font-mono-badge text-mono-badge text-secondary uppercase">
                  Dynamic QR Gate Launch
                </span>
                <h2 className="font-headline-sm text-headline-sm text-on-surface mt-1">
                  Start Attendance Session
                </h2>
                <p className="font-body-sm text-body-sm text-on-surface-variant">
                  Only your authorized teaching assignments are selectable.
                </p>
              </div>

              {startError && (
                <div className="px-3 py-2 rounded-lg bg-error-container/25 border border-error/40 text-error text-sm">
                  {startError}
                </div>
              )}

              <div>
                <label className="block font-label-md text-label-md text-on-surface-variant mb-1">
                  Assigned Class &amp; Subject
                </label>
                <select
                  value={selectedAssignmentId || selectedAssignment?.id || ''}
                  onChange={(e) => setSelectedAssignmentId(e.target.value)}
                  className="w-full h-10 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                >
                  {data.assignments.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.subjectCode} ({a.subjectName}) — {a.classCode} {a.divisionName} ({a.enrolledCount} students)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-label-md text-label-md text-on-surface-variant mb-1">
                    Room / Lecture Hall
                  </label>
                  <input
                    type="text"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="Room 402"
                    className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                  />
                </div>
                <div className="rounded-lg bg-surface-container border border-outline-variant/20 px-3 py-2 flex flex-col justify-center">
                  <span className="font-label-md text-[11px] text-on-surface-variant">Eligible Roster</span>
                  <span className="font-mono-data text-on-surface flex items-center gap-1.5 mt-0.5">
                    <Users className="w-4 h-4 text-secondary" />
                    {selectedAssignment?.enrolledCount ?? 0} Enrolled
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={data.assignments.length === 0 || startMutation.isPending}
                className="w-full h-11 rounded-lg bg-primary-container text-on-primary-container font-label-lg font-semibold flex items-center justify-center gap-2 hover:brightness-110 active:scale-[0.99] transition-all disabled:opacity-50"
              >
                <Play className="w-4 h-4" />
                <span>{startMutation.isPending ? 'Generating QR Gate...' : 'Start Live QR Session'}</span>
              </button>
            </form>

            {/* Weekly Trend Chart */}
            <div className="lg:col-span-7 rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-lg flex flex-col justify-between">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-headline-sm text-headline-sm text-on-surface">
                    Weekly Attendance Trend
                  </h2>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">
                    7-day verified check-in performance across your lectures
                  </p>
                </div>
                <StatusChip label="7 DAYS" tone="primary" />
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.weeklyTrend}>
                    <defs>
                      <linearGradient id="teacherWeekGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#448fff" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#448fff" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="4 4" stroke="rgba(139,145,159,0.2)" />
                    <XAxis dataKey="label" tick={{ fill: '#8b919f', fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fill: '#8b919f', fontSize: 12 }} width={36} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#161b28',
                        border: '1px solid rgba(65,71,84,0.5)',
                        borderRadius: '8px',
                        color: '#dee2f4',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="percentage"
                      stroke="#5de6ff"
                      strokeWidth={2.5}
                      fill="url(#teacherWeekGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Active Sessions Banner (if any) */}
          {data.activeSessions.length > 0 && (
            <section className="rounded-xl bg-surface-container-low border border-secondary/30 p-space-lg space-y-3">
              <div className="flex items-center gap-2">
                <Radio className="w-5 h-5 text-secondary animate-pulse" />
                <h2 className="font-headline-sm text-headline-sm text-on-surface">
                  Currently Active Live Sessions
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.activeSessions.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-lg bg-surface-container border border-outline-variant/25 p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-mono-badge text-secondary">{s.sessionCode}</div>
                      <div className="font-label-lg text-on-surface">
                        {s.subjectCode}: {s.subjectName}
                      </div>
                      <div className="font-body-sm text-on-surface-variant">
                        {s.className} • {s.divisionName} • {s.room ?? 'Room'}
                      </div>
                    </div>
                    <div className="text-right space-y-1.5">
                      <div className="font-mono-data text-secondary">
                        {s.present}/{s.total} ({s.percentage}%)
                      </div>
                      <Link
                        to={`/teacher/sessions/${s.id}`}
                        className="inline-block px-3 py-1.5 rounded-lg bg-primary-container text-on-primary-container font-label-md font-semibold"
                      >
                        Open Workspace
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Class-wise Stats & Recent Sessions */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter">
            <div className="lg:col-span-5 rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-lg space-y-4">
              <h2 className="font-headline-sm text-headline-sm text-on-surface">
                Class-Wise Statistics
              </h2>
              {data.classStats.length === 0 ? (
                <p className="text-sm text-on-surface-variant">No session stats recorded yet.</p>
              ) : (
                <div className="space-y-4">
                  {data.classStats.map((c) => (
                    <div key={c.label}>
                      <div className="flex justify-between mb-1">
                        <span className="font-label-lg text-sm text-on-surface">{c.label}</span>
                        <span className="font-mono-data text-secondary tabular-nums">
                          {c.percentage}% ({c.sessions} sessions)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary-container"
                          style={{ width: `${c.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-lg space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-headline-sm text-headline-sm text-on-surface">Recent Sessions</h2>
                <Link to="/teacher/sessions" className="text-sm text-primary hover:underline">
                  View all history
                </Link>
              </div>
              <div className="divide-y divide-outline-variant/20">
                {data.recentSessions.length === 0 ? (
                  <p className="text-sm text-on-surface-variant">No sessions conducted yet.</p>
                ) : (
                  data.recentSessions.map((s) => (
                    <Link
                      key={s.id}
                      to={`/teacher/sessions/${s.id}`}
                      className="py-3 flex items-center justify-between gap-3 hover:bg-surface-container/40 px-2 rounded-lg transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="font-label-lg text-on-surface truncate">
                          {s.subjectCode} — {s.subjectName}
                        </div>
                        <div className="font-body-sm text-on-surface-variant truncate">
                          {s.className} {s.divisionName} • {new Date(s.startedAt).toLocaleString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono-data text-sm text-on-surface tabular-nums">
                          {s.present}/{s.total}
                        </span>
                        <StatusChip label={s.status} tone={getAttendanceTone(s.status)} />
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </WorkspaceLayout>
  );
}
