import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BrowserQRCodeReader, type IScannerControls } from '@zxing/browser';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  MapPin,
  QrCode,
  RefreshCw,
  School,
  User,
  Wifi,
  XCircle,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { QR_SCAN_ERROR_CODES } from '@flashcheck/shared';
import { ThemeToggle } from '../../components/common/ThemeToggle';
import { useAuth } from '../../contexts/AuthContext';
import { ApiError, apiFetch } from '../../services/api';

interface ActiveSessionsResponse {
  geolocationEnabled: boolean;
  permittedRadiusMeters: number;
  sessions: Array<{
    sessionId: string;
    sessionCode: string;
    subjectCode: string;
    subjectName: string;
    className: string;
    divisionName: string;
    room: string | null;
    teacherName: string;
    startedAt: string;
    qrRotationIntervalSec: number;
    myStatus: string;
    alreadyMarked: boolean;
  }>;
}

interface ScanSuccessResult {
  status: 'VERIFIED';
  alreadyProcessed: boolean;
  recordId: string;
  sessionId: string;
  sessionCode: string;
  subjectName: string;
  room: string | null;
  markedAt: string;
  distanceMeters: number | null;
  geoVerified?: boolean;
}

type ViewfinderState =
  | { kind: 'scanning' }
  | { kind: 'submitting' }
  | { kind: 'success'; result: ScanSuccessResult }
  | { kind: 'error'; code: string; message: string; retryable: boolean };

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `scan_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

async function getOptionalPosition(): Promise<{ latitude?: number; longitude?: number; statusText: string }> {
  if (!('geolocation' in navigator)) {
    return { statusText: 'Geolocation unavailable in browser' };
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          statusText: `GPS ready (±${Math.round(pos.coords.accuracy)}m)`,
        });
      },
      (err) => {
        resolve({ statusText: `GPS skipped (${err.message})` });
      },
      { enableHighAccuracy: true, timeout: 4000, maximumAge: 15000 },
    );
  });
}

export function StudentScannerPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const lastScannedRef = useRef<{ token: string; at: number }>({ token: '', at: 0 });
  const pendingSubmissionRef = useRef<{ token: string; idempotencyKey: string } | null>(null);

  const [viewState, setViewState] = useState<ViewfinderState>({ kind: 'scanning' });
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualToken, setManualToken] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);
  const [geoStatus, setGeoStatus] = useState<string>('Checking location readiness...');

  const { data: activeData } = useQuery({
    queryKey: ['student-active-sessions'],
    queryFn: () => apiFetch<ActiveSessionsResponse>('/api/student/active-sessions'),
    refetchInterval: 10_000,
  });

  const submitScannedToken = useCallback(
    async (rawToken: string, existingKey?: string) => {
      const token = rawToken.trim();
      if (!token) return;

      const idempotencyKey = existingKey ?? createIdempotencyKey();
      pendingSubmissionRef.current = { token, idempotencyKey };
      setViewState({ kind: 'submitting' });

      try {
        let coords: { latitude?: number; longitude?: number } = {};
        if (activeData?.geolocationEnabled) {
          const geo = await getOptionalPosition();
          setGeoStatus(geo.statusText);
          coords = { latitude: geo.latitude, longitude: geo.longitude };
        }

        const result = await apiFetch<ScanSuccessResult>('/api/student/scan', {
          method: 'POST',
          body: JSON.stringify({
            qrToken: token,
            idempotencyKey,
            ...coords,
          }),
        });

        pendingSubmissionRef.current = null;
        setViewState({ kind: 'success', result });
        void queryClient.invalidateQueries({ queryKey: ['student-dashboard'] });
        void queryClient.invalidateQueries({ queryKey: ['student-active-sessions'] });
      } catch (err) {
        if (err instanceof ApiError) {
          const isNetwork = err.code === 'NETWORK_ERROR';
          if (!isNetwork) {
            pendingSubmissionRef.current = null;
          }
          setViewState({
            kind: 'error',
            code: err.code,
            message: err.message,
            retryable: isNetwork,
          });
        } else {
          setViewState({
            kind: 'error',
            code: 'NETWORK_ERROR',
            message: 'Network failure while confirming attendance with server.',
            retryable: true,
          });
        }
      }
    },
    [activeData?.geolocationEnabled, queryClient],
  );

  // Start local camera stream using @zxing/browser when in scanning state
  useEffect(() => {
    if (viewState.kind !== 'scanning') {
      controlsRef.current?.stop();
      controlsRef.current = null;
      return;
    }

    let cancelled = false;
    const reader = new BrowserQRCodeReader();

    async function startCamera() {
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Camera API unavailable. Ensure you are on localhost or HTTPS, or use manual QR token verification below.',
        );
        return;
      }

      try {
        const devices = await BrowserQRCodeReader.listVideoInputDevices();
        const rear = devices.find((d) =>
          /back|rear|environment/i.test(d.label),
        );
        const deviceId = rear?.deviceId ?? devices[0]?.deviceId;

        if (!videoRef.current || cancelled) return;

        const controls = await reader.decodeFromVideoDevice(
          deviceId,
          videoRef.current,
          (result, error) => {
            if (cancelled) return;
            if (result) {
              const text = result.getText();
              const now = Date.now();
              if (
                text === lastScannedRef.current.token &&
                now - lastScannedRef.current.at < 3000
              ) {
                return;
              }
              lastScannedRef.current = { token: text, at: now };
              void submitScannedToken(text);
            } else if (error && error.name !== 'NotFoundException') {
              // Ignore normal no-QR frame misses
            }
          },
        );
        if (cancelled) {
          controls.stop();
        } else {
          controlsRef.current = controls;
        }
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err instanceof Error
              ? `Camera permission/device error: ${err.message}`
              : 'Unable to access camera. Check browser camera permissions.',
          );
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      controlsRef.current?.stop();
      controlsRef.current = null;
    };
  }, [viewState.kind, submitScannedToken]);

  useEffect(() => {
    if (!activeData) return;
    if (!activeData.geolocationEnabled) {
      setGeoStatus('Campus Geofence Optional (Disabled)');
      return;
    }
    void getOptionalPosition().then((g) => setGeoStatus(g.statusText));
  }, [activeData?.geolocationEnabled]);

  const activeSession = activeData?.sessions[0] ?? null;

  const statusBadge =
    viewState.kind === 'success'
      ? { label: 'VERIFIED', tone: 'text-secondary bg-secondary/15 border-secondary/30' }
      : viewState.kind === 'error'
        ? {
            label:
              viewState.code === QR_SCAN_ERROR_CODES.EXPIRED_QR
                ? 'TOKEN EXPIRED'
                : viewState.code.replace(/_/g, ' '),
            tone: 'text-error bg-error-container/30 border-error/30',
          }
        : viewState.kind === 'submitting'
          ? { label: 'VERIFYING WITH SERVER', tone: 'text-primary bg-primary/15 border-primary/30' }
          : { label: 'OPTICAL SENSOR ACTIVE', tone: 'text-secondary bg-secondary/15 border-secondary/30' };

  return (
    <div className="min-h-screen bg-background text-on-background flex justify-center antialiased transition-colors duration-300">
      <div className="w-full max-w-md min-h-screen flex flex-col justify-between bg-surface relative border-x border-outline-variant/15">
        {/* Top Utility Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between px-space-md py-space-md bg-surface/85 backdrop-blur-md border-b border-outline-variant/15">
          <div className="flex items-center gap-space-sm">
            <button
              type="button"
              aria-label="Go back"
              onClick={() => navigate('/student')}
              className="w-10 h-10 rounded-full flex items-center justify-center bg-surface-container-low border border-outline-variant/20 text-on-surface hover:bg-surface-container transition-all active:scale-95"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="font-headline-sm text-headline-sm text-on-surface tracking-tight">
                Scan Attendance
              </h1>
              <p className="font-mono-badge text-mono-badge text-on-surface-variant">
                FLASHCHECK V2
              </p>
            </div>
          </div>
          <ThemeToggle />
        </header>

        <main className="flex-1 flex flex-col gap-space-md px-space-md pb-space-lg pt-space-md">
          {/* Camera Viewfinder */}
          <section
            aria-label="QR Code Viewfinder"
            className="relative w-full aspect-[4/4.2] rounded-xl overflow-hidden bg-surface-container-lowest border border-outline-variant/25 shadow-lg flex flex-col items-center justify-center"
          >
            {/* Optical dot grid */}
            <div
              className="absolute inset-0 opacity-20 pointer-events-none"
              style={{
                backgroundImage: 'radial-gradient(rgba(93, 230, 255, 0.25) 1px, transparent 1px)',
                backgroundSize: '20px 20px',
              }}
            />

            {/* Live video stream */}
            <video
              ref={videoRef}
              muted
              playsInline
              className={`absolute inset-0 w-full h-full object-cover ${
                viewState.kind === 'scanning' && !cameraError ? 'opacity-85' : 'opacity-15'
              }`}
            />

            {/* Top Telemetry Overlay */}
            <div className="absolute top-space-md left-space-md right-space-md flex items-center justify-between z-10 gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-mono-badge text-mono-badge ${statusBadge.tone}`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                <span>{statusBadge.label}</span>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-surface-container-high/85 backdrop-blur-md border border-outline-variant/20 text-on-surface-variant font-mono-data text-mono-data">
                HMAC-256
              </span>
            </div>

            {/* State 1: Active Scanning */}
            {viewState.kind === 'scanning' && (
              <div className="relative w-56 h-56 flex items-center justify-center z-10">
                <div className="absolute top-0 left-0 w-9 h-9 border-t-[3px] border-l-[3px] border-secondary rounded-tl-lg shadow-[0_0_14px_rgba(93,230,255,0.5)]" />
                <div className="absolute top-0 right-0 w-9 h-9 border-t-[3px] border-r-[3px] border-secondary rounded-tr-lg shadow-[0_0_14px_rgba(93,230,255,0.5)]" />
                <div className="absolute bottom-0 left-0 w-9 h-9 border-b-[3px] border-l-[3px] border-primary-container rounded-bl-lg shadow-[0_0_14px_rgba(68,143,255,0.5)]" />
                <div className="absolute bottom-0 right-0 w-9 h-9 border-b-[3px] border-r-[3px] border-primary-container rounded-br-lg shadow-[0_0_14px_rgba(68,143,255,0.5)]" />

                <div className="animate-scan-laser absolute left-2 right-2 h-[2px] bg-gradient-to-r from-transparent via-secondary to-transparent shadow-[0_0_16px_2px_rgba(93,230,255,0.8)]" />

                <div className="w-24 h-24 rounded-xl border border-outline-variant/25 bg-surface-container/40 backdrop-blur-sm flex items-center justify-center">
                  {cameraError ? (
                    <Camera className="w-10 h-10 text-warning" />
                  ) : (
                    <QrCode className="w-11 h-11 text-secondary/80" />
                  )}
                </div>
              </div>
            )}

            {/* State 2: Pending Server Confirmation */}
            {viewState.kind === 'submitting' && (
              <div className="relative w-64 flex flex-col items-center text-center gap-3 z-10 px-4">
                <div className="w-16 h-16 rounded-full border-2 border-primary-container border-t-secondary animate-spin" />
                <h2 className="font-headline-sm text-headline-sm text-on-surface">
                  Verifying Token...
                </h2>
                <p className="font-body-sm text-body-sm text-on-surface-variant">
                  Waiting for server commit before confirming attendance.
                </p>
              </div>
            )}

            {/* State 3: Server-Confirmed Success */}
            {viewState.kind === 'success' && (
              <div className="relative w-72 flex flex-col items-center text-center gap-2.5 z-10 px-4">
                <div className="w-20 h-20 rounded-full bg-secondary/15 border border-secondary/40 flex items-center justify-center shadow-[0_0_32px_rgba(93,230,255,0.28)]">
                  <CheckCircle2 className="w-11 h-11 text-secondary" />
                </div>
                <h2 className="font-headline-sm text-headline-sm text-on-surface">
                  Attendance Verified
                </h2>
                <p className="font-mono-data text-mono-data text-secondary">
                  {new Date(viewState.result.markedAt).toLocaleTimeString()} • {viewState.result.subjectName}
                </p>
                <span className="px-3 py-1 rounded-lg bg-surface-container-high border border-outline-variant/25 font-mono-badge text-mono-badge text-on-surface">
                  ERP ID: {user?.erpId}
                </span>
                <button
                  type="button"
                  onClick={() => navigate('/student')}
                  className="mt-2 px-4 py-2 rounded-lg bg-primary-container text-on-primary-container font-label-md font-semibold"
                >
                  Return to Dashboard
                </button>
              </div>
            )}

            {/* State 4: Error / Expired / Rejected */}
            {viewState.kind === 'error' && (
              <div className="relative w-72 flex flex-col items-center text-center gap-2.5 z-10 px-4">
                <div className="w-20 h-20 rounded-full bg-error-container/30 border border-error/40 flex items-center justify-center shadow-[0_0_28px_rgba(255,180,171,0.2)]">
                  {viewState.retryable ? (
                    <AlertTriangle className="w-10 h-10 text-warning" />
                  ) : (
                    <XCircle className="w-10 h-10 text-error" />
                  )}
                </div>
                <h2 className="font-headline-sm text-headline-sm text-error">
                  {viewState.code === QR_SCAN_ERROR_CODES.EXPIRED_QR
                    ? 'Dynamic QR Expired'
                    : viewState.code === QR_SCAN_ERROR_CODES.ALREADY_MARKED
                      ? 'Already Marked'
                      : viewState.code === QR_SCAN_ERROR_CODES.LOCATION_FAILED
                        ? 'Outside Campus Radius'
                        : 'Verification Rejected'}
                </h2>
                <p className="font-body-sm text-body-sm text-on-surface-variant">
                  {viewState.message}
                </p>
                <div className="flex items-center gap-2 mt-1">
                  {viewState.retryable && pendingSubmissionRef.current && (
                    <button
                      type="button"
                      onClick={() => {
                        const pending = pendingSubmissionRef.current;
                        if (pending) {
                          void submitScannedToken(pending.token, pending.idempotencyKey);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary-container text-on-primary-container font-label-md font-semibold"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Retry Request
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewState({ kind: 'scanning' })}
                    className="px-3 py-2 rounded-lg bg-surface-container-high border border-outline-variant/30 text-on-surface font-label-md"
                  >
                    Scan New QR
                  </button>
                </div>
              </div>
            )}

            <div className="absolute bottom-space-md left-space-md right-space-md flex items-center justify-center z-10">
              <p className="px-3.5 py-1.5 rounded-full bg-surface-container-high/85 backdrop-blur-md border border-outline-variant/20 font-body-sm text-body-sm text-on-surface text-center">
                {cameraError
                  ? 'Camera unavailable — use manual QR token input below'
                  : viewState.kind === 'scanning'
                    ? 'Align dynamic QR code within frame'
                    : viewState.kind === 'success'
                      ? `Check-in committed (${viewState.result.sessionCode})`
                      : 'Scan refreshed token from classroom display'}
              </p>
            </div>
          </section>

          {cameraError && (
            <div className="rounded-xl bg-warning/10 border border-warning/30 p-3 font-body-sm text-body-sm text-warning">
              {cameraError}
            </div>
          )}

          {/* Fallback / Desktop Token Verification */}
          <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-3 space-y-2">
            <button
              type="button"
              onClick={() => setShowManualInput((prev) => !prev)}
              className="w-full flex items-center justify-between font-label-md text-label-md text-primary"
            >
              <span>{showManualInput ? 'Hide Token Input' : 'Verify with Signed QR Token (Fallback)'}</span>
              <span>{showManualInput ? '−' : '+'}</span>
            </button>
            {(showManualInput || cameraError) && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitScannedToken(manualToken);
                }}
                className="flex gap-2 pt-1"
              >
                <input
                  type="text"
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                  placeholder="Paste scanned QR token payload..."
                  className="flex-1 h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 font-mono-data text-xs text-on-surface focus:outline-none focus:border-primary-container"
                />
                <button
                  type="submit"
                  disabled={!manualToken.trim() || viewState.kind === 'submitting'}
                  className="px-3 h-9 rounded-lg bg-primary-container text-on-primary-container font-label-md font-semibold disabled:opacity-50"
                >
                  Verify
                </button>
              </form>
            )}
          </div>

          {/* Live Session Info Card */}
          <section
            aria-label="Live Session Information"
            className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md flex flex-col gap-space-md"
          >
            {activeSession ? (
              <>
                <div className="flex items-start justify-between gap-space-sm">
                  <div>
                    <span className="font-mono-badge text-mono-badge text-primary uppercase">
                      Live Session
                    </span>
                    <h2 className="font-headline-sm text-headline-sm text-on-surface mt-0.5">
                      {activeSession.subjectCode}: {activeSession.subjectName}
                    </h2>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-surface-container-high border border-outline-variant/20 font-mono-data text-mono-data text-on-surface">
                    {activeSession.room ?? 'Active'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-space-sm pt-space-xs border-t border-outline-variant/15">
                  <div className="flex items-center gap-2">
                    <School className="w-[18px] h-[18px] text-on-surface-variant shrink-0" />
                    <span className="font-body-sm text-body-sm text-on-surface-variant truncate">
                      {activeSession.className} • {activeSession.divisionName}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 justify-end">
                    <User className="w-[18px] h-[18px] text-on-surface-variant shrink-0" />
                    <span className="font-body-sm text-body-sm text-on-surface-variant truncate">
                      {activeSession.teacherName}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <div>
                <span className="font-mono-badge text-mono-badge text-on-surface-variant uppercase">
                  Session Telemetry
                </span>
                <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                  No active lecture is currently open for your enrolled subjects. Scan a teacher QR code as soon as a session begins.
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-space-sm">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary/10 border border-secondary/25 text-secondary font-mono-badge text-mono-badge">
                <MapPin className="w-3.5 h-3.5" />
                <span>{geoStatus}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-container/15 border border-primary-container/30 text-primary font-mono-badge text-mono-badge">
                <Wifi className="w-3.5 h-3.5" />
                <span>Telemetry Connected</span>
              </span>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
