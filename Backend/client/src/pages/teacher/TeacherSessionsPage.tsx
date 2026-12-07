import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatusChip, getAttendanceTone } from '../../components/common/StatusChip';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { apiFetch, downloadCsvFromEndpoint } from '../../services/api';
import { TEACHER_NAV_ITEMS, TEACHER_PROFILE_ROUTE } from './teacherNav';

interface TeacherSessionsResponse {
  sessions: Array<{
    id: string;
    sessionCode: string;
    status: string;
    room: string | null;
    startedAt: string;
    className: string;
    classCode: string;
    divisionName: string;
    subjectCode: string;
    subjectName: string;
    counts: {
      total: number;
      present: number;
      absent: number;
      pending: number;
      percentage: number;
    };
  }>;
}

export function TeacherSessionsPage() {
  const [statusFilter, setStatusFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const params = new URLSearchParams();
  if (statusFilter) params.set('status', statusFilter);
  if (from) params.set('from', from);
  if (to) params.set('to', to);

  const { data, isLoading } = useQuery({
    queryKey: ['teacher-sessions', statusFilter, from, to],
    queryFn: () =>
      apiFetch<TeacherSessionsResponse>(
        `/api/teacher/sessions${params.toString() ? `?${params.toString()}` : ''}`,
      ),
  });

  return (
    <WorkspaceLayout
      roleTitle="Faculty Workspace"
      navItems={TEACHER_NAV_ITEMS}
      profileRoute={TEACHER_PROFILE_ROUTE}
      headerTitle={
        <h1 className="font-headline-md text-headline-md text-on-surface">Session History &amp; Exports</h1>
      }
    >
      <div className="space-y-space-lg">
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
          >
            <option value="">All Session States</option>
            <option value="ACTIVE">Active</option>
            <option value="CLOSED">Closed (Review)</option>
            <option value="FINALIZED">Finalized</option>
          </select>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="h-10 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
          />
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="h-10 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
          />
        </div>

        <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 overflow-hidden">
          {isLoading ? (
            <div className="p-8 text-center text-on-surface-variant">Loading sessions...</div>
          ) : !data || data.sessions.length === 0 ? (
            <div className="p-8 text-center text-on-surface-variant">No sessions match your filters.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container border-b border-outline-variant/20 font-label-md text-label-md text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-3">Session</th>
                    <th className="px-4 py-3">Subject &amp; Class</th>
                    <th className="px-4 py-3">Started</th>
                    <th className="px-4 py-3">Attendance</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/15 text-sm">
                  {data.sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-surface-container/40">
                      <td className="px-4 py-3 font-mono-data text-primary">{s.sessionCode}</td>
                      <td className="px-4 py-3">
                        <div className="text-on-surface font-medium">
                          {s.subjectCode} — {s.subjectName}
                        </div>
                        <div className="text-xs text-on-surface-variant">
                          {s.className} • {s.divisionName} • {s.room ?? 'Room'}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono-data text-on-surface-variant">
                        {new Date(s.startedAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-mono-data text-on-surface tabular-nums">
                        {s.counts.present}/{s.counts.total} ({s.counts.percentage}%)
                      </td>
                      <td className="px-4 py-3">
                        <StatusChip label={s.status} tone={getAttendanceTone(s.status)} />
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <Link
                          to={`/teacher/sessions/${s.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-outline-variant/30 text-on-surface hover:border-primary/40"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Inspect</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() =>
                            void downloadCsvFromEndpoint(
                              `/api/teacher/sessions/${s.id}/export`,
                              `${s.sessionCode}.csv`,
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary-container/15 border border-primary/30 text-primary hover:bg-primary-container/25"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>CSV</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </WorkspaceLayout>
  );
}
