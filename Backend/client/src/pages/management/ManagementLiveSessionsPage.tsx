import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, X } from 'lucide-react';
import type { RosterItemDTO, SessionSummaryDTO } from '@flashcheck/shared';
import {
  StatusChip,
  formatAttendanceLabel,
  getAttendanceTone,
} from '../../components/common/StatusChip';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { apiFetch } from '../../services/api';
import { MANAGEMENT_NAV_ITEMS, MANAGEMENT_PROFILE_ROUTE } from './managementNav';

interface SessionRow {
  id: string;
  sessionCode: string;
  status: string;
  room: string | null;
  className: string;
  divisionName: string;
  subjectCode: string;
  subjectName: string;
  teacherName: string;
  teacherErpId: string;
  startedAt: string;
  present: number;
  total: number;
  percentage: number;
}

export function ManagementLiveSessionsPage() {
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['mgmt-sessions', statusFilter],
    queryFn: () =>
      apiFetch<{ sessions: SessionRow[] }>(
        `/api/management/sessions${statusFilter ? `?status=${statusFilter}` : ''}`,
      ),
    refetchInterval: 15_000,
  });

  const { data: sessionDetail } = useQuery({
    queryKey: ['mgmt-session-detail', selectedSessionId],
    enabled: Boolean(selectedSessionId),
    queryFn: () =>
      apiFetch<{ summary: SessionSummaryDTO; roster: RosterItemDTO[] }>(
        `/api/management/sessions/${selectedSessionId}`,
      ),
  });

  return (
    <WorkspaceLayout
      roleTitle="Smart Attendance"
      brandIcon="shield"
      navItems={MANAGEMENT_NAV_ITEMS}
      profileRoute={MANAGEMENT_PROFILE_ROUTE}
      headerTitle={
        <h1 className="font-headline-md text-headline-md text-on-surface">
          Institutional Sessions
        </h1>
      }
    >
      <div className="space-y-space-lg">
        <div className="flex flex-wrap items-center gap-2">
          {(['', 'ACTIVE', 'CLOSED', 'FINALIZED'] as const).map((status) => (
            <button
              key={status || 'ALL'}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-2 rounded-lg font-label-md text-sm ${
                statusFilter === status
                  ? 'bg-primary-container text-on-primary-container font-semibold'
                  : 'bg-surface-container-low border border-outline-variant/20 text-on-surface-variant'
              }`}
            >
              {status || 'All Sessions'}
            </button>
          ))}
        </div>

        <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 overflow-hidden">
          {isLoading ? (
            <div className="p-8 text-center text-on-surface-variant">Loading sessions...</div>
          ) : !data || data.sessions.length === 0 ? (
            <div className="p-8 text-center text-on-surface-variant">No sessions found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container border-b border-outline-variant/20 font-label-md text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-3">Session Code</th>
                    <th className="px-4 py-3">Subject &amp; Class</th>
                    <th className="px-4 py-3">Faculty</th>
                    <th className="px-4 py-3">Started</th>
                    <th className="px-4 py-3">Attendance</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Inspect</th>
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
                          {s.className} {s.divisionName} • {s.room ?? 'Room'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-on-surface">{s.teacherName}</div>
                        <div className="font-mono-data text-xs text-on-surface-variant">
                          {s.teacherErpId}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono-data text-on-surface-variant">
                        {new Date(s.startedAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-mono-data text-on-surface tabular-nums">
                        {s.present}/{s.total} ({s.percentage}%)
                      </td>
                      <td className="px-4 py-3">
                        <StatusChip
                          label={s.status}
                          tone={getAttendanceTone(s.status)}
                          pulse={s.status === 'ACTIVE'}
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedSessionId(s.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-outline-variant/30 text-on-surface hover:border-primary/40"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Roster</span>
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

      {selectedSessionId && sessionDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="max-w-2xl w-full rounded-xl bg-surface-container-low border border-outline-variant/30 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono-badge text-primary">
                  {sessionDetail.summary.sessionCode}
                </span>
                <h3 className="font-headline-sm text-on-surface">
                  {sessionDetail.summary.subjectInfo.code} — {sessionDetail.summary.subjectInfo.name}
                </h3>
                <p className="text-xs text-on-surface-variant">
                  {sessionDetail.summary.classInfo.name} {sessionDetail.summary.divisionInfo.name} •{' '}
                  {sessionDetail.summary.teacherInfo.fullName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSessionId(null)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-outline-variant/15 border border-outline-variant/20 rounded-lg">
              {sessionDetail.roster.map((r) => (
                <div key={r.id} className="px-3 py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-mono-data text-primary mr-2">{r.erpId}</span>
                    <span className="text-on-surface">{r.fullName}</span>
                  </div>
                  <StatusChip
                    label={formatAttendanceLabel(r.status, r.markedMethod)}
                    tone={getAttendanceTone(r.status, r.markedMethod)}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
