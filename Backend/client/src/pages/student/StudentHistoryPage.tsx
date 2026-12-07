import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatusChip } from '../../components/common/StatusChip';
import { StudentShellLayout } from '../../layouts/StudentShellLayout';
import { apiFetch } from '../../services/api';

interface StudentHistoryResponse {
  subjects: Array<{ id: string; code: string; name: string }>;
  summary: {
    total: number;
    present: number;
    absent: number;
    excused: number;
    percentage: number;
  };
  subjectBreakdown: Array<{
    subjectId: string;
    subjectCode: string;
    subjectName: string;
    present: number;
    total: number;
    percentage: number;
  }>;
  trend: Array<{
    date: string;
    present: number;
    absent: number;
    total: number;
    percentage: number;
  }>;
  records: Array<{
    id: string;
    sessionCode: string;
    subjectCode: string;
    subjectName: string;
    room: string | null;
    teacherName: string;
    status: string;
    source: string;
    markedAt: string;
    sessionDate: string;
    note: string | null;
  }>;
}

export function StudentHistoryPage() {
  const [subjectId, setSubjectId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const params = new URLSearchParams();
  if (subjectId) params.set('subjectId', subjectId);
  if (from) params.set('from', from);
  if (to) params.set('to', to);

  const { data, isLoading } = useQuery({
    queryKey: ['student-history', subjectId, from, to],
    queryFn: () =>
      apiFetch<StudentHistoryResponse>(
        `/api/student/history${params.toString() ? `?${params.toString()}` : ''}`,
      ),
  });

  return (
    <StudentShellLayout subtitle="Attendance History">
      {/* Filters */}
      <section className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md space-y-3">
        <h1 className="font-headline-sm text-headline-sm text-on-surface">Attendance History</h1>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            aria-label="Filter by subject"
            className="h-9 rounded-lg bg-surface-container-lowest border border-outline-variant/30 text-sm text-on-surface"
          >
            <option value="">All Subjects</option>
            {data?.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            aria-label="From date"
            className="h-9 rounded-lg bg-surface-container-lowest border border-outline-variant/30 text-sm text-on-surface"
          />
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            aria-label="To date"
            className="h-9 rounded-lg bg-surface-container-lowest border border-outline-variant/30 text-sm text-on-surface"
          />
        </div>
      </section>

      {isLoading || !data ? (
        <div className="h-48 rounded-xl bg-surface-container-low border border-outline-variant/20 animate-pulse" />
      ) : (
        <>
          {/* Summary */}
          <section className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-3">
              <span className="font-label-md text-label-md text-on-surface-variant block">Rate</span>
              <span className="font-mono-metric text-xl text-secondary tabular-nums">
                {data.summary.percentage}%
              </span>
            </div>
            <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-3">
              <span className="font-label-md text-label-md text-on-surface-variant block">Present</span>
              <span className="font-mono-metric text-xl text-on-surface tabular-nums">
                {data.summary.present + data.summary.excused}
              </span>
            </div>
            <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-3">
              <span className="font-label-md text-label-md text-on-surface-variant block">Absent</span>
              <span className="font-mono-metric text-xl text-error tabular-nums">
                {data.summary.absent}
              </span>
            </div>
          </section>

          {/* Trend Chart */}
          <section className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md space-y-2">
            <h2 className="font-headline-sm text-sm text-on-surface">Attendance Trend</h2>
            <div className="h-48 w-full">
              {data.trend.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-on-surface-variant">
                  No trend data in selected range.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.trend}>
                    <defs>
                      <linearGradient id="stuTrend" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#5de6ff" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#5de6ff" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(139,145,159,0.2)" />
                    <XAxis dataKey="date" tick={{ fill: '#8b919f', fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fill: '#8b919f', fontSize: 11 }} width={34} />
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
                      strokeWidth={2}
                      fill="url(#stuTrend)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </section>

          {/* Records List */}
          <section className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md space-y-3">
            <h2 className="font-headline-sm text-sm text-on-surface">
              Session Records ({data.records.length})
            </h2>
            {data.records.length === 0 ? (
              <p className="text-sm text-on-surface-variant">No attendance records match your filters.</p>
            ) : (
              <div className="divide-y divide-outline-variant/20">
                {data.records.map((r) => {
                  const ok = r.status === 'PRESENT' || r.status === 'EXCUSED';
                  return (
                    <div key={r.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-body-md text-on-surface truncate">
                          {r.subjectCode} • {r.subjectName}
                        </p>
                        <p className="font-body-sm text-body-sm text-on-surface-variant truncate">
                          {new Date(r.sessionDate).toLocaleDateString()} • {r.room ?? 'Room'} • {r.teacherName}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <StatusChip label={r.status} tone={ok ? 'success' : 'danger'} />
                        <span className="font-mono-data text-[11px] text-on-surface-variant block mt-0.5">
                          {r.source}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </StudentShellLayout>
  );
}
