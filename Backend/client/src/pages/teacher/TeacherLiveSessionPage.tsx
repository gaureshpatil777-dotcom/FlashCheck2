import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Copy,
  Download,
  RefreshCw,
  Search,
  StopCircle,
  X,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  SOCKET_EVENTS,
  type ActivityFeedItemDTO,
  type QrTokenPayloadDTO,
  type RosterItemDTO,
  type SessionSummaryDTO,
} from '@flashcheck/shared';
import {
  StatusChip,
  formatAttendanceLabel,
  getAttendanceTone,
} from '../../components/common/StatusChip';
import { useSocket } from '../../contexts/SocketContext';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { ApiError, apiFetch, downloadCsvFromEndpoint } from '../../services/api';
import { TEACHER_NAV_ITEMS, TEACHER_PROFILE_ROUTE } from './teacherNav';

interface LiveSessionDetailsResponse {
  summary: SessionSummaryDTO;
  roster: RosterItemDTO[];
  activity: ActivityFeedItemDTO[];
  qr: QrTokenPayloadDTO | null;
}

export function TeacherLiveSessionPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { socket } = useSocket();

  const [liveData, setLiveData] = useState<LiveSessionDetailsResponse | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'qr' | 'manual' | 'pending' | 'absent'>('all');
  const [secondsLeft, setSecondsLeft] = useState(15);
  const [showTokenString, setShowTokenString] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  // Manual override modal state
  const [overrideTarget, setOverrideTarget] = useState<{
    student: RosterItemDTO;
    nextStatus: 'PRESENT' | 'ABSENT' | 'EXCUSED';
  } | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideError, setOverrideError] = useState<string | null>(null);

  // Review & Finalize modal state
  const [reviewSnapshot, setReviewSnapshot] = useState<LiveSessionDetailsResponse | null>(null);
  const [finalizeError, setFinalizeError] = useState<string | null>(null);

  // If navigated via /teacher/live without :id, load latest active session or redirect to dashboard
  const { data: activeList } = useQuery({
    queryKey: ['teacher-active-redirect'],
    enabled: !id,
    queryFn: () =>
      apiFetch<{ sessions: Array<{ id: string; status: string }> }>('/api/teacher/sessions'),
  });

  useEffect(() => {
    if (!id && activeList) {
      const active = activeList.sessions.find((s) => s.status === 'ACTIVE');
      if (active) {
        navigate(`/teacher/sessions/${active.id}`, { replace: true });
      }
    }
  }, [id, activeList, navigate]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['teacher-session', id],
    enabled: Boolean(id),
    queryFn: () => apiFetch<LiveSessionDetailsResponse>(`/api/teacher/sessions/${id}`),
  });

  useEffect(() => {
    if (data) {
      setLiveData(data);
    }
  }, [data]);

  // Socket.IO live room subscription for QR rotation + real-time roster updates
  useEffect(() => {
    if (!socket || !id) return;

    socket.emit(SOCKET_EVENTS.JOIN_SESSION, id);

    const onQrRotated = (qr: QrTokenPayloadDTO) => {
      if (qr.sessionId !== id) return;
      setLiveData((prev) => (prev ? { ...prev, qr } : prev));
    };

    const onRosterUpdated = (snapshot: {
      summary: SessionSummaryDTO;
      roster: RosterItemDTO[];
      activity: ActivityFeedItemDTO[];
    }) => {
      if (snapshot.summary.id !== id) return;
      setLiveData((prev) =>
        prev
          ? {
              ...prev,
              summary: snapshot.summary,
              roster: snapshot.roster,
              activity: snapshot.activity,
            }
          : prev,
      );
    };

    const onClosed = (summary: SessionSummaryDTO) => {
      if (summary.id !== id) return;
      setLiveData((prev) => (prev ? { ...prev, summary, qr: null } : prev));
    };

    const onFinalized = (summary: SessionSummaryDTO) => {
      if (summary.id !== id) return;
      setLiveData((prev) => (prev ? { ...prev, summary, qr: null } : prev));
      void queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-session', id] });
    };

    socket.on(SOCKET_EVENTS.QR_ROTATED, onQrRotated);
    socket.on(SOCKET_EVENTS.ROSTER_UPDATED, onRosterUpdated);
    socket.on(SOCKET_EVENTS.SESSION_CLOSED, onClosed);
    socket.on(SOCKET_EVENTS.SESSION_FINALIZED, onFinalized);

    return () => {
      socket.emit(SOCKET_EVENTS.LEAVE_SESSION, id);
      socket.off(SOCKET_EVENTS.QR_ROTATED, onQrRotated);
      socket.off(SOCKET_EVENTS.ROSTER_UPDATED, onRosterUpdated);
      socket.off(SOCKET_EVENTS.SESSION_CLOSED, onClosed);
      socket.off(SOCKET_EVENTS.SESSION_FINALIZED, onFinalized);
    };
  }, [socket, id, queryClient]);

  // Smooth countdown timer synced to current QR's expiresAt
  useEffect(() => {
    if (!liveData?.qr || liveData.summary.status !== 'ACTIVE') return;

    const updateTimer = () => {
      const expiresMs = new Date(liveData.qr!.expiresAt).getTime();
      const remaining = Math.max(0, Math.ceil((expiresMs - Date.now()) / 1000));
      setSecondsLeft(remaining);
    };

    updateTimer();
    const timerId = window.setInterval(updateTimer, 500);
    return () => window.clearInterval(timerId);
  }, [liveData?.qr, liveData?.summary.status]);

  const manualMarkMutation = useMutation({
    mutationFn: (payload: {
      studentId: string;
      status: 'PRESENT' | 'ABSENT' | 'EXCUSED';
      reason: string;
    }) =>
      apiFetch<LiveSessionDetailsResponse>(`/api/teacher/sessions/${id}/manual-mark`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (snapshot) => {
      setLiveData((prev) => (prev ? { ...prev, ...snapshot } : prev));
      setOverrideTarget(null);
      setOverrideReason('');
      setOverrideError(null);
    },
    onError: (err) => {
      setOverrideError(err instanceof ApiError ? err.message : 'Unable to update attendance');
    },
  });

  const closeForReviewMutation = useMutation({
    mutationFn: () =>
      apiFetch<LiveSessionDetailsResponse>(`/api/teacher/sessions/${id}/close`, {
        method: 'POST',
      }),
    onSuccess: (snapshot) => {
      const next = { ...snapshot, qr: null };
      setLiveData(next);
      setReviewSnapshot(next);
      setFinalizeError(null);
    },
  });

  const finalizeMutation = useMutation({
    mutationFn: () =>
      apiFetch<LiveSessionDetailsResponse>(`/api/teacher/sessions/${id}/finalize`, {
        method: 'POST',
        body: JSON.stringify({ confirm: true }),
      }),
    onSuccess: (snapshot) => {
      setLiveData({ ...snapshot, qr: null });
      setReviewSnapshot(null);
      setFinalizeError(null);
      void queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-sessions'] });
    },
    onError: (err) => {
      setFinalizeError(err instanceof ApiError ? err.message : 'Finalization failed');
    },
  });

  const filteredRoster = useMemo(() => {
    if (!liveData) return [];
    const q = searchQuery.trim().toLowerCase();
    return liveData.roster.filter((item) => {
      const matchesText =
        !q ||
        item.fullName.toLowerCase().includes(q) ||
        item.erpId.toLowerCase().includes(q);
      const matchesFilter =
        filterMode === 'all' ||
        (filterMode === 'qr' && item.status === 'PRESENT' && item.markedMethod === 'QR') ||
        (filterMode === 'manual' &&
          (item.markedMethod === 'MANUAL' || item.markedMethod === 'ADMIN_CORRECTION')) ||
        (filterMode === 'pending' && item.status === 'PENDING') ||
        (filterMode === 'absent' && item.status === 'ABSENT');
      return matchesText && matchesFilter;
    });
  }, [liveData, searchQuery, filterMode]);

  if (!id) {
    return (
      <WorkspaceLayout
        roleTitle="Faculty Workspace"
        navItems={TEACHER_NAV_ITEMS}
        profileRoute={TEACHER_PROFILE_ROUTE}
        headerTitle={<h1 className="font-headline-md text-on-surface">Live Attendance</h1>}
      >
        <div className="max-w-lg mx-auto rounded-xl bg-surface-container-low border border-outline-variant/20 p-6 text-center space-y-4">
          <h2 className="font-headline-sm text-on-surface">No Active Live Session Selected</h2>
          <p className="font-body-md text-on-surface-variant">
            Start a new live attendance session from the Command Center or open one from Session History.
          </p>
          <button
            type="button"
            onClick={() => navigate('/teacher')}
            className="px-4 py-2.5 rounded-lg bg-primary-container text-on-primary-container font-label-lg font-semibold"
          >
            Go to Command Center
          </button>
        </div>
      </WorkspaceLayout>
    );
  }

  const summary = liveData?.summary;
  const qr = liveData?.qr ?? null;
  const rotationSec = summary?.qrRotationIntervalSec ?? 15;
  const circumference = 69.115;
  const ringOffset = circumference * (1 - Math.min(1, secondsLeft / rotationSec));

  return (
    <WorkspaceLayout
      roleTitle="Faculty Workspace"
      navItems={TEACHER_NAV_ITEMS}
      profileRoute={TEACHER_PROFILE_ROUTE}
      headerTitle={
        <div className="flex items-center gap-2 text-on-surface-variant font-label-lg text-sm sm:text-label-lg truncate">
          <span className="hidden sm:inline">Active Workspace</span>
          <span className="hidden sm:inline text-outline">/</span>
          <span className="text-on-surface font-semibold truncate">
            {summary ? `${summary.subjectInfo.code} ${summary.subjectInfo.name}` : 'Loading Session...'}
          </span>
        </div>
      }
      headerBadge={
        summary ? (
          <StatusChip
            label={
              summary.status === 'ACTIVE'
                ? `LIVE • ${summary.counts.present}/${summary.counts.total} Present`
                : `${summary.status} • ${summary.counts.present}/${summary.counts.total} Present`
            }
            tone={getAttendanceTone(summary.status)}
            pulse={summary.status === 'ACTIVE'}
            className="hidden sm:inline-flex"
          />
        ) : undefined
      }
    >
      {isLoading || !liveData || !summary ? (
        <div className="h-96 rounded-xl bg-surface-container-low border border-outline-variant/20 animate-pulse" />
      ) : error ? (
        <div className="rounded-xl bg-error-container/20 border border-error/40 p-6 text-error">
          Failed to load attendance session.
        </div>
      ) : (
        <div className="grid grid-cols-12 gap-gutter">
          {/* Left Panel: Dynamic QR Gate */}
          <section className="col-span-12 lg:col-span-5 flex flex-col gap-gutter">
            <div className="bg-surface-container-low border border-outline-variant/20 rounded-xl p-space-lg flex flex-col justify-between gap-space-lg active-glow">
              <div className="flex items-start justify-between gap-space-md">
                <div>
                  <span className="font-mono-badge text-mono-badge text-secondary uppercase tracking-wider">
                    Dynamic QR Gate
                  </span>
                  <h2 className="font-headline-md text-headline-md text-on-surface mt-1">
                    {summary.classInfo.code} {summary.divisionInfo.name} • {summary.room ?? 'Room'}
                  </h2>
                  <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                    Rotating cryptographic token • {summary.qrRotationIntervalSec}s interval
                  </p>
                </div>

                {summary.status === 'ACTIVE' ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary-container/15 border border-primary/30 text-primary font-mono-badge text-mono-badge shrink-0">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>AUTO-SYNC</span>
                  </span>
                ) : (
                  <StatusChip label={summary.status} tone={getAttendanceTone(summary.status)} />
                )}
              </div>

              {/* QR Display */}
              <div className="flex flex-col items-center justify-center py-space-md">
                {summary.status === 'ACTIVE' && qr?.qrDataUrl ? (
                  <>
                    <div className="relative p-4 rounded-xl bg-[#dee2f4] qr-glow border border-secondary/40">
                      <img
                        src={qr.qrDataUrl}
                        alt="Dynamic Attendance QR Code"
                        className="w-56 h-56 object-contain"
                      />
                    </div>

                    <div className="mt-space-lg flex items-center gap-space-md bg-surface-container border border-outline-variant/20 rounded-full px-4 py-2">
                      <div className="relative w-7 h-7 flex items-center justify-center">
                        <svg className="w-7 h-7 -rotate-90" viewBox="0 0 28 28">
                          <circle
                            className="text-surface-variant"
                            cx="14"
                            cy="14"
                            fill="none"
                            r="11"
                            stroke="currentColor"
                            strokeWidth="2.5"
                          />
                          <circle
                            className="text-secondary transition-all duration-500 linear"
                            cx="14"
                            cy="14"
                            fill="none"
                            r="11"
                            stroke="currentColor"
                            strokeDasharray={circumference}
                            strokeDashoffset={ringOffset}
                            strokeLinecap="round"
                            strokeWidth="2.5"
                          />
                        </svg>
                      </div>
                      <span className="font-mono-data text-mono-data text-on-surface tabular-nums">
                        Refreshing in {String(secondsLeft).padStart(2, '0')}s
                      </span>
                    </div>

                    <div className="mt-3 w-full text-center">
                      <button
                        type="button"
                        onClick={() => setShowTokenString((prev) => !prev)}
                        className="text-xs text-on-surface-variant hover:text-primary underline"
                      >
                        {showTokenString ? 'Hide Signed QR Token' : 'Show Signed Token (Testing / Fallback)'}
                      </button>
                      {showTokenString && (
                        <div className="mt-2 p-2 rounded-lg bg-surface-container-lowest border border-outline-variant/30 flex items-center gap-2">
                          <code
                            data-testid="qr-token-text"
                            className="flex-1 text-[11px] font-mono-data text-secondary break-all text-left"
                          >
                            {qr.token}
                          </code>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(qr.token);
                              setCopiedToken(true);
                              setTimeout(() => setCopiedToken(false), 1500);
                            }}
                            className="p-1.5 rounded bg-surface-container text-on-surface hover:text-primary shrink-0"
                            title="Copy Token"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          {copiedToken && <span className="text-[11px] text-secondary">Copied</span>}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="py-12 px-6 text-center space-y-2 rounded-xl bg-surface-container border border-outline-variant/20 w-full">
                    <CheckCircle2 className="w-12 h-12 text-primary mx-auto" />
                    <h3 className="font-headline-sm text-on-surface">
                      {summary.status === 'CLOSED'
                        ? 'QR Scanning Stopped — Pending Review'
                        : 'Session Finalized & Locked'}
                    </h3>
                    <p className="font-body-sm text-on-surface-variant">
                      {summary.status === 'CLOSED'
                        ? 'Active QR tokens have been invalidated. Review the roster and confirm finalization.'
                        : 'All attendance records have been persisted and audited.'}
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-space-md border-t border-outline-variant/20 flex flex-wrap items-center justify-between gap-space-md">
                <div className="flex flex-col">
                  <span className="font-label-md text-label-md text-on-surface-variant">Session ID</span>
                  <span className="font-mono-data text-mono-data text-on-surface">
                    #{summary.sessionCode}
                  </span>
                </div>

                {summary.status === 'ACTIVE' && (
                  <button
                    type="button"
                    disabled={closeForReviewMutation.isPending}
                    onClick={() => closeForReviewMutation.mutate()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-error-container/20 border border-error/40 text-error hover:bg-error-container/30 font-label-lg text-label-lg transition-all active:scale-95"
                  >
                    <StopCircle className="w-4 h-4" />
                    <span>
                      {closeForReviewMutation.isPending
                        ? 'Stopping Scans...'
                        : 'End Session & Finalize'}
                    </span>
                  </button>
                )}

                {summary.status === 'CLOSED' && (
                  <button
                    type="button"
                    onClick={() => setReviewSnapshot(liveData)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary-container text-on-primary-container font-label-lg font-semibold"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Review &amp; Confirm Finalize</span>
                  </button>
                )}

                {summary.status === 'FINALIZED' && (
                  <button
                    type="button"
                    onClick={() =>
                      void downloadCsvFromEndpoint(
                        `/api/teacher/sessions/${summary.id}/export`,
                        `${summary.sessionCode}.csv`,
                      )
                    }
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary-container text-on-primary-container font-label-lg font-semibold"
                  >
                    <Download className="w-4 h-4" />
                    <span>Export Session CSV</span>
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Right Panel: Telemetry, Searchable Roster & Live Stream */}
          <section className="col-span-12 lg:col-span-7 flex flex-col gap-gutter">
            {/* Live Attendance Telemetry */}
            <div className="bg-surface-container-low border border-outline-variant/20 rounded-xl p-space-lg flex flex-col gap-space-md">
              <div className="flex flex-wrap items-center justify-between gap-space-sm">
                <h2 className="font-headline-sm text-headline-sm text-on-surface">
                  Live Attendance Telemetry
                </h2>
                <span className="font-mono-metric text-mono-metric text-secondary tabular-nums">
                  {summary.counts.attendancePercentage}%
                </span>
              </div>

              <div className="w-full h-2.5 rounded-full bg-surface-container-highest overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary-container to-secondary transition-all duration-500"
                  style={{ width: `${summary.counts.attendancePercentage}%` }}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-space-sm pt-space-xs">
                <div className="bg-surface-container border border-outline-variant/20 rounded-lg px-3 py-2.5 flex items-center justify-between">
                  <span className="font-label-md text-label-md text-on-surface-variant">Total</span>
                  <span className="font-mono-data text-mono-data text-on-surface font-semibold tabular-nums">
                    {summary.counts.total}
                  </span>
                </div>
                <div className="bg-surface-container border border-secondary/30 rounded-lg px-3 py-2.5 flex items-center justify-between">
                  <span className="font-label-md text-label-md text-secondary">Present</span>
                  <span className="font-mono-data text-mono-data text-secondary font-semibold tabular-nums">
                    {summary.counts.present}
                  </span>
                </div>
                <div className="bg-surface-container border border-primary/30 rounded-lg px-3 py-2.5 flex items-center justify-between">
                  <span className="font-label-md text-label-md text-primary">Pending</span>
                  <span className="font-mono-data text-mono-data text-primary font-semibold tabular-nums">
                    {summary.counts.pending}
                  </span>
                </div>
                <div className="bg-surface-container border border-error/30 rounded-lg px-3 py-2.5 flex items-center justify-between">
                  <span className="font-label-md text-label-md text-error">Absent</span>
                  <span className="font-mono-data text-mono-data text-error font-semibold tabular-nums">
                    {summary.counts.absent}
                  </span>
                </div>
              </div>
            </div>

            {/* Searchable Roster */}
            <div className="bg-surface-container-low border border-outline-variant/20 rounded-xl p-space-lg flex flex-col gap-space-md">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by student name or ERP ID..."
                    className="w-full h-10 pl-9 pr-3 rounded-lg bg-surface-container border border-outline-variant/25 text-on-surface placeholder:text-on-surface-variant font-body-md text-body-md focus:outline-none focus:border-primary-container"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', 'All'],
                      ['qr', 'QR Scanned'],
                      ['manual', 'Manual'],
                      ['pending', 'Pending'],
                      ['absent', 'Absent'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilterMode(key)}
                      className={`px-3 py-2 rounded-lg font-label-md text-label-md transition-all ${
                        filterMode === key
                          ? 'bg-primary-container text-on-primary-container font-semibold'
                          : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-outline-variant/15 max-h-[380px] overflow-y-auto">
                {filteredRoster.length === 0 ? (
                  <div className="py-6 text-center text-sm text-on-surface-variant">
                    No roster entries match the current filter.
                  </div>
                ) : (
                  filteredRoster.map((student) => (
                    <div
                      key={student.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-space-sm hover:bg-surface-container/50 px-2 rounded-lg transition-colors"
                    >
                      <div className="flex items-center gap-space-sm min-w-0">
                        <span className="px-2 py-1 rounded bg-surface-container-high font-mono-data text-mono-data text-on-surface shrink-0">
                          {student.erpId}
                        </span>
                        <span className="font-body-md text-body-md text-on-surface truncate">
                          {student.fullName}
                        </span>
                      </div>

                      <div className="flex items-center gap-space-sm shrink-0">
                        <StatusChip
                          label={formatAttendanceLabel(student.status, student.markedMethod)}
                          tone={getAttendanceTone(student.status, student.markedMethod)}
                        />
                        {student.markedAt && (
                          <span className="hidden sm:inline font-mono-data text-mono-data text-on-surface-variant tabular-nums">
                            {new Date(student.markedAt).toLocaleTimeString()}
                          </span>
                        )}
                        {summary.status !== 'FINALIZED' && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextStatus =
                                student.status === 'ABSENT' ? 'PRESENT' : 'ABSENT';
                              setOverrideTarget({ student, nextStatus });
                              setOverrideReason('');
                              setOverrideError(null);
                            }}
                            className={`px-2.5 py-1 rounded-lg border font-label-md text-label-md transition-colors ${
                              student.status === 'ABSENT'
                                ? 'border-secondary/40 text-secondary hover:bg-secondary/10'
                                : 'border-outline-variant/30 text-on-surface-variant hover:border-error/40 hover:text-error'
                            }`}
                          >
                            {student.status === 'ABSENT' ? 'Mark Present' : 'Mark Absent'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Real-Time Activity Feed */}
            <div className="bg-surface-container-low border border-outline-variant/20 rounded-xl p-space-md flex flex-col gap-space-sm">
              <div className="flex items-center justify-between">
                <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
                  Real-Time Activity Feed
                </span>
                <span className="font-mono-badge text-mono-badge text-secondary">
                  {summary.status === 'ACTIVE' ? 'STREAMING' : 'RECORDED'}
                </span>
              </div>

              <div className="flex flex-col gap-1.5 font-body-sm text-body-sm max-h-40 overflow-y-auto">
                {liveData.activity.length === 0 ? (
                  <span className="text-on-surface-variant">
                    Waiting for student check-ins...
                  </span>
                ) : (
                  liveData.activity.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-center justify-between gap-2 text-on-surface-variant"
                    >
                      <span className="truncate">
                        <strong className="text-on-surface">{act.erpId}</strong> ({act.fullName}) •{' '}
                        {act.status} via {act.method}
                      </span>
                      <span className="font-mono-data text-mono-data shrink-0 tabular-nums">
                        {new Date(act.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Manual Override Reason Modal */}
      {overrideTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="max-w-md w-full rounded-xl bg-surface-container-low border border-outline-variant/30 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-headline-sm text-on-surface">
                Manual Attendance Update ({overrideTarget.nextStatus})
              </h3>
              <button
                type="button"
                onClick={() => setOverrideTarget(null)}
                className="p-1 text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-on-surface-variant">
              Student: <strong className="text-on-surface">{overrideTarget.student.fullName}</strong> (
              <span className="font-mono-data">{overrideTarget.student.erpId}</span>)
            </p>
            {overrideError && (
              <div className="p-2.5 rounded-lg bg-error-container/25 border border-error/40 text-error text-sm">
                {overrideError}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                manualMarkMutation.mutate({
                  studentId: overrideTarget.student.studentId,
                  status: overrideTarget.nextStatus,
                  reason: overrideReason,
                });
              }}
              className="space-y-3"
            >
              <div>
                <label className="block font-label-md text-on-surface-variant mb-1">
                  Required Reason / Audit Note
                </label>
                <textarea
                  required
                  minLength={3}
                  rows={3}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="e.g., Left classroom early / Technical issue with scanner"
                  className="w-full rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface p-2.5"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOverrideTarget(null)}
                  className="px-4 py-2 rounded-lg border border-outline-variant/30 text-on-surface-variant"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={manualMarkMutation.isPending}
                  className="px-4 py-2 rounded-lg bg-primary-container text-on-primary-container font-semibold"
                >
                  {manualMarkMutation.isPending ? 'Saving...' : 'Confirm Change'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Review & Finalize Confirmation Modal */}
      {reviewSnapshot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="max-w-xl w-full rounded-xl bg-surface-container-low border border-outline-variant/30 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono-badge text-warning uppercase">
                  Session Closed • Review Before Finalize
                </span>
                <h3 className="font-headline-sm text-on-surface mt-0.5">
                  Finalize {reviewSnapshot.summary.sessionCode}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewSnapshot(null)}
                className="p-1 text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="p-2.5 rounded-lg bg-surface-container">
                <div className="text-xs text-on-surface-variant">Total</div>
                <div className="font-mono-metric text-lg text-on-surface">
                  {reviewSnapshot.summary.counts.total}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-surface-container">
                <div className="text-xs text-secondary">Present</div>
                <div className="font-mono-metric text-lg text-secondary">
                  {reviewSnapshot.summary.counts.present}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-surface-container">
                <div className="text-xs text-warning">Pending → Absent</div>
                <div className="font-mono-metric text-lg text-warning">
                  {reviewSnapshot.summary.counts.pending}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-surface-container">
                <div className="text-xs text-error">Already Absent</div>
                <div className="font-mono-metric text-lg text-error">
                  {reviewSnapshot.summary.counts.absent}
                </div>
              </div>
            </div>

            <div className="max-h-52 overflow-y-auto rounded-lg border border-outline-variant/20 divide-y divide-outline-variant/15">
              {reviewSnapshot.roster.map((item) => (
                <div key={item.id} className="px-3 py-2 flex items-center justify-between text-sm">
                  <span className="text-on-surface">
                    <span className="font-mono-data text-primary mr-2">{item.erpId}</span>
                    {item.fullName}
                  </span>
                  <StatusChip
                    label={item.status === 'PENDING' ? 'WILL MARK ABSENT' : item.status}
                    tone={item.status === 'PENDING' ? 'warning' : getAttendanceTone(item.status)}
                  />
                </div>
              ))}
            </div>

            {finalizeError && (
              <div className="p-2.5 rounded-lg bg-error-container/25 border border-error/40 text-error text-sm">
                {finalizeError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewSnapshot(null)}
                className="px-4 py-2 rounded-lg border border-outline-variant/30 text-on-surface-variant"
              >
                Keep Reviewing
              </button>
              <button
                type="button"
                disabled={finalizeMutation.isPending}
                onClick={() => finalizeMutation.mutate()}
                className="px-4 py-2.5 rounded-lg bg-primary-container text-on-primary-container font-semibold"
              >
                {finalizeMutation.isPending ? 'Finalizing...' : 'Confirm & Finalize Attendance'}
              </button>
            </div>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
