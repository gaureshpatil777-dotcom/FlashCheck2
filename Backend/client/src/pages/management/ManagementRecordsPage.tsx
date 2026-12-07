import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, History, Search, X } from 'lucide-react';
import { StatusChip, getAttendanceTone } from '../../components/common/StatusChip';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { ApiError, apiFetch } from '../../services/api';
import { MANAGEMENT_NAV_ITEMS, MANAGEMENT_PROFILE_ROUTE } from './managementNav';

interface AttendanceRecordRow {
  id: string;
  sessionId: string;
  sessionCode: string;
  sessionStatus: string;
  sessionDate: string;
  studentId: string;
  studentErpId: string;
  studentName: string;
  className: string;
  divisionName: string;
  subjectCode: string;
  subjectName: string;
  teacherName: string;
  status: 'PRESENT' | 'ABSENT' | 'EXCUSED';
  source: string;
  markedAt: string;
  note: string | null;
  corrections: Array<{
    id: string;
    previousStatus: string;
    newStatus: string;
    reason: string;
    correctedByName: string;
    correctedByErpId: string;
    createdAt: string;
  }>;
}

export function ManagementRecordsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const [correctTarget, setCorrectTarget] = useState<AttendanceRecordRow | null>(null);
  const [nextStatus, setNextStatus] = useState<'PRESENT' | 'ABSENT' | 'EXCUSED'>('PRESENT');
  const [reason, setReason] = useState('');
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [historyModal, setHistoryModal] = useState<AttendanceRecordRow | null>(null);

  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  if (status) params.set('status', status);
  if (from) params.set('from', from);
  if (to) params.set('to', to);

  const { data, isLoading } = useQuery({
    queryKey: ['mgmt-attendance-records', search, status, from, to],
    queryFn: () =>
      apiFetch<{ records: AttendanceRecordRow[] }>(
        `/api/management/attendance${params.toString() ? `?${params.toString()}` : ''}`,
      ),
  });

  const correctMutation = useMutation({
    mutationFn: (payload: { recordId: string; status: string; reason: string }) =>
      apiFetch(`/api/management/attendance/${payload.recordId}/correct`, {
        method: 'POST',
        body: JSON.stringify({ status: payload.status, reason: payload.reason }),
      }),
    onSuccess: () => {
      setCorrectTarget(null);
      setReason('');
      setErrMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['mgmt-attendance-records'] });
      void queryClient.invalidateQueries({ queryKey: ['management-dashboard'] });
    },
    onError: (err) => {
      setErrMsg(err instanceof ApiError ? err.message : 'Unable to save correction');
    },
  });

  const handleCorrectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctTarget) return;
    setErrMsg(null);
    correctMutation.mutate({
      recordId: correctTarget.id,
      status: nextStatus,
      reason,
    });
  };

  return (
    <WorkspaceLayout
      roleTitle="Smart Attendance"
      brandIcon="shield"
      navItems={MANAGEMENT_NAV_ITEMS}
      profileRoute={MANAGEMENT_PROFILE_ROUTE}
      headerTitle={
        <h1 className="font-headline-md text-headline-md text-on-surface">
          Attendance Records &amp; Corrections
        </h1>
      }
    >
      <div className="space-y-space-lg">
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ERP ID, student name, subject, session..."
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-10 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
          >
            <option value="">All Statuses</option>
            <option value="PRESENT">Present</option>
            <option value="EXCUSED">Excused</option>
            <option value="ABSENT">Absent</option>
          </select>
          <div className="flex gap-2">
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-1/2 h-10 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-xs text-on-surface"
            />
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-1/2 h-10 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-xs text-on-surface"
            />
          </div>
        </div>

        <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 overflow-hidden">
          {isLoading ? (
            <div className="p-8 text-center text-on-surface-variant">Loading attendance records...</div>
          ) : !data || data.records.length === 0 ? (
            <div className="p-8 text-center text-on-surface-variant">No attendance records found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container border-b border-outline-variant/20 font-label-md text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Subject &amp; Session</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3 text-right">Audit &amp; Correction</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/15 text-sm">
                  {data.records.map((r) => (
                    <tr key={r.id} className="hover:bg-surface-container/40">
                      <td className="px-4 py-3">
                        <div className="font-medium text-on-surface">{r.studentName}</div>
                        <div className="font-mono-data text-xs text-primary">
                          {r.studentErpId} • {r.className} {r.divisionName}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-on-surface">
                          {r.subjectCode} — {r.subjectName}
                        </div>
                        <div className="font-mono-data text-xs text-on-surface-variant">
                          {r.sessionCode}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusChip label={r.status} tone={getAttendanceTone(r.status)} />
                      </td>
                      <td className="px-4 py-3 font-mono-data text-xs text-on-surface-variant">
                        {r.source}
                      </td>
                      <td className="px-4 py-3 font-mono-data text-xs text-on-surface-variant">
                        {new Date(r.markedAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        {r.corrections.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setHistoryModal(r)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-tertiary-container/15 border border-tertiary/30 text-tertiary text-xs"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>{r.corrections.length} edits</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setCorrectTarget(r);
                            setNextStatus(r.status === 'ABSENT' ? 'PRESENT' : 'ABSENT');
                            setReason('');
                            setErrMsg(null);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-outline-variant/30 text-on-surface hover:border-primary/40"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Correct</span>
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

      {/* Audited Correction Modal */}
      {correctTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="max-w-md w-full rounded-xl bg-surface-container-low border border-outline-variant/30 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-headline-sm text-on-surface">Audited Attendance Correction</h3>
              <button
                type="button"
                onClick={() => setCorrectTarget(null)}
                className="p-1 text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm text-on-surface-variant space-y-1">
              <div>
                Student: <strong className="text-on-surface">{correctTarget.studentName}</strong> ({correctTarget.studentErpId})
              </div>
              <div>
                Session: <span className="font-mono-data">{correctTarget.sessionCode}</span>
              </div>
              <div>
                Original Status: <StatusChip label={correctTarget.status} tone={getAttendanceTone(correctTarget.status)} />
              </div>
            </div>

            {errMsg && (
              <div className="p-2.5 rounded-lg bg-error-container/25 border border-error/40 text-error text-sm">
                {errMsg}
              </div>
            )}

            <form onSubmit={handleCorrectSubmit} className="space-y-3">
              <div>
                <label className="block font-label-md text-on-surface-variant mb-1">
                  Updated Status
                </label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as 'PRESENT' | 'ABSENT' | 'EXCUSED')}
                  className="w-full h-10 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                >
                  <option value="PRESENT">PRESENT</option>
                  <option value="EXCUSED">EXCUSED</option>
                  <option value="ABSENT">ABSENT</option>
                </select>
              </div>
              <div>
                <label className="block font-label-md text-on-surface-variant mb-1">
                  Mandatory Explanation (Preserved in Audit Trail)
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Provide official reason (e.g., Medical certificate verified)"
                  className="w-full rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface p-2.5"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCorrectTarget(null)}
                  className="px-4 py-2 rounded-lg border border-outline-variant/30 text-on-surface-variant"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={correctMutation.isPending}
                  className="px-4 py-2 rounded-lg bg-primary-container text-on-primary-container font-semibold"
                >
                  {correctMutation.isPending ? 'Saving...' : 'Save Audited Correction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Correction History Modal */}
      {historyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="max-w-lg w-full rounded-xl bg-surface-container-low border border-outline-variant/30 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-headline-sm text-on-surface">
                Correction Audit History — {historyModal.studentErpId}
              </h3>
              <button
                type="button"
                onClick={() => setHistoryModal(null)}
                className="p-1 text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="divide-y divide-outline-variant/20 max-h-80 overflow-y-auto">
              {historyModal.corrections.map((c) => (
                <div key={c.id} className="py-3 space-y-1 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-data text-on-surface">
                      {c.previousStatus} → <strong className="text-secondary">{c.newStatus}</strong>
                    </span>
                    <span className="font-mono-data text-xs text-on-surface-variant">
                      {new Date(c.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-on-surface-variant">{c.reason}</p>
                  <div className="text-xs text-primary font-mono-data">
                    By {c.correctedByName} ({c.correctedByErpId})
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
