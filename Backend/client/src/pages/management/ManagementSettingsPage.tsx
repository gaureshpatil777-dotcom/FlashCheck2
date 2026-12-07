import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Database, Download, HardDriveDownload, MapPin, RotateCcw, Save, Upload } from 'lucide-react';
import type { AppSettingsDTO } from '@flashcheck/shared';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { ApiError, apiFetch } from '../../services/api';
import { MANAGEMENT_NAV_ITEMS, MANAGEMENT_PROFILE_ROUTE } from './managementNav';

interface BackupItem {
  filename: string;
  createdAt: string;
  sizeBytes: number;
  sha256: string;
}

export function ManagementSettingsPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    institutionName: '',
    campusLatitude: 19.076,
    campusLongitude: 72.8777,
    permittedRadiusMeters: 150,
    geolocationEnabled: false,
    qrRotationSeconds: 15,
    lowAttendanceThreshold: 75,
  });
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<{ filename?: string; snapshot?: unknown } | null>(
    null,
  );

  const { data: settingsData } = useQuery({
    queryKey: ['mgmt-settings'],
    queryFn: () => apiFetch<{ settings: AppSettingsDTO }>('/api/management/settings'),
  });

  useEffect(() => {
    if (settingsData?.settings) {
      setForm({
        institutionName: settingsData.settings.institutionName,
        campusLatitude: settingsData.settings.campusLatitude,
        campusLongitude: settingsData.settings.campusLongitude,
        permittedRadiusMeters: settingsData.settings.permittedRadiusMeters,
        geolocationEnabled: settingsData.settings.geolocationEnabled,
        qrRotationSeconds: settingsData.settings.qrRotationSeconds,
        lowAttendanceThreshold: settingsData.settings.lowAttendanceThreshold,
      });
    }
  }, [settingsData]);

  const { data: backupsData } = useQuery({
    queryKey: ['mgmt-backups'],
    queryFn: () => apiFetch<{ backups: BackupItem[] }>('/api/management/storage/backups'),
  });

  const saveSettingsMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/management/settings', {
        method: 'PATCH',
        body: JSON.stringify(form),
      }),
    onSuccess: () => {
      setStatusMsg({ type: 'ok', text: 'Institutional settings saved and audited.' });
      void queryClient.invalidateQueries({ queryKey: ['mgmt-settings'] });
      void queryClient.invalidateQueries({ queryKey: ['management-dashboard'] });
    },
    onError: (err) => {
      setStatusMsg({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to save settings',
      });
    },
  });

  const triggerJsonDownload = (filename: string, payload: unknown) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const createBackupMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ backup: BackupItem; snapshot: unknown }>('/api/management/storage/backups', {
        method: 'POST',
      }),
    onSuccess: (res) => {
      triggerJsonDownload(res.backup.filename, res.snapshot);
      setStatusMsg({
        type: 'ok',
        text: `PostgreSQL snapshot created and downloaded: ${res.backup.filename}`,
      });
      void queryClient.invalidateQueries({ queryKey: ['mgmt-backups'] });
    },
    onError: (err) => {
      setStatusMsg({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Snapshot creation failed',
      });
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (payload: { filename?: string; snapshot?: unknown }) =>
      apiFetch('/api/management/storage/backups/restore', {
        method: 'POST',
        body: JSON.stringify({ ...payload, confirm: true }),
      }),
    onSuccess: () => {
      setRestoreTarget(null);
      setStatusMsg({
        type: 'ok',
        text: 'Database restored cleanly from verified snapshot.',
      });
      void queryClient.invalidateQueries();
    },
    onError: (err) => {
      setStatusMsg({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Restore failed',
      });
    },
  });

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    saveSettingsMutation.mutate();
  };

  const handleSnapshotUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        setRestoreTarget({ filename: file.name, snapshot: parsed });
      } catch {
        setStatusMsg({ type: 'err', text: 'Invalid JSON snapshot file.' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <WorkspaceLayout
      roleTitle="Smart Attendance"
      brandIcon="shield"
      navItems={MANAGEMENT_NAV_ITEMS}
      profileRoute={MANAGEMENT_PROFILE_ROUTE}
      headerTitle={
        <h1 className="font-headline-md text-headline-md text-on-surface">
          System Settings &amp; Database Snapshots
        </h1>
      }
    >
      <div className="space-y-space-lg">
        {statusMsg && (
          <div
            className={`px-4 py-3 rounded-xl border text-sm ${
              statusMsg.type === 'ok'
                ? 'bg-secondary-container/15 border-secondary/30 text-secondary'
                : 'bg-error-container/25 border-error/40 text-error'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter">
          {/* Institutional & Geofence Settings */}
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-6 rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-lg space-y-4"
          >
            <div className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-secondary" />
              <h2 className="font-headline-sm text-on-surface">
                Campus Geolocation &amp; Security Policy
              </h2>
            </div>

            <div>
              <label className="block font-label-md text-on-surface-variant mb-1">
                Institution Name
              </label>
              <input
                type="text"
                required
                value={form.institutionName}
                onChange={(e) => setForm({ ...form, institutionName: e.target.value })}
                className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg bg-surface-container border border-outline-variant/20">
              <div>
                <div className="font-label-lg text-sm text-on-surface">
                  Enable Campus Geolocation Check
                </div>
                <div className="text-xs text-on-surface-variant">
                  Calculates Haversine distance server-side during QR scans. Browser GPS is an advisory signal.
                </div>
              </div>
              <input
                type="checkbox"
                checked={form.geolocationEnabled}
                onChange={(e) => setForm({ ...form, geolocationEnabled: e.target.checked })}
                className="w-5 h-5 rounded text-primary-container"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-label-md text-on-surface-variant mb-1">
                  Campus Latitude
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.campusLatitude}
                  onChange={(e) => setForm({ ...form, campusLatitude: Number(e.target.value) })}
                  className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 font-mono-data text-sm text-on-surface"
                />
              </div>
              <div>
                <label className="block font-label-md text-on-surface-variant mb-1">
                  Campus Longitude
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.campusLongitude}
                  onChange={(e) => setForm({ ...form, campusLongitude: Number(e.target.value) })}
                  className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 font-mono-data text-sm text-on-surface"
                />
              </div>
              <div>
                <label className="block font-label-md text-on-surface-variant mb-1">
                  Permitted Radius (m)
                </label>
                <input
                  type="number"
                  min={10}
                  max={10000}
                  value={form.permittedRadiusMeters}
                  onChange={(e) =>
                    setForm({ ...form, permittedRadiusMeters: Number(e.target.value) })
                  }
                  className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 font-mono-data text-sm text-on-surface"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-label-md text-on-surface-variant mb-1">
                  QR Rotation Interval (sec)
                </label>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={form.qrRotationSeconds}
                  onChange={(e) => setForm({ ...form, qrRotationSeconds: Number(e.target.value) })}
                  className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 font-mono-data text-sm text-on-surface"
                />
              </div>
              <div>
                <label className="block font-label-md text-on-surface-variant mb-1">
                  Low Attendance Threshold (%)
                </label>
                <input
                  type="number"
                  min={10}
                  max={100}
                  value={form.lowAttendanceThreshold}
                  onChange={(e) =>
                    setForm({ ...form, lowAttendanceThreshold: Number(e.target.value) })
                  }
                  className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 font-mono-data text-sm text-on-surface"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saveSettingsMutation.isPending}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary-container text-on-primary-container font-semibold"
            >
              <Save className="w-4 h-4" />
              <span>{saveSettingsMutation.isPending ? 'Saving...' : 'Save Configuration'}</span>
            </button>
          </form>

          {/* PostgreSQL Snapshot Export & Restore */}
          <div className="lg:col-span-6 rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-primary" />
                <h2 className="font-headline-sm text-on-surface">
                  PostgreSQL Snapshot Export &amp; Restore
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-outline-variant/30 text-on-surface hover:border-primary/40 font-label-md cursor-pointer">
                  <Upload className="w-4 h-4 text-secondary" />
                  <span>Upload JSON</span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={handleSnapshotUpload}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  disabled={createBackupMutation.isPending}
                  onClick={() => createBackupMutation.mutate()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary-container text-on-primary-container font-label-md font-semibold"
                >
                  <HardDriveDownload className="w-4 h-4" />
                  <span>{createBackupMutation.isPending ? 'Exporting...' : 'Export Snapshot'}</span>
                </button>
              </div>
            </div>

            <p className="text-xs text-on-surface-variant">
              Generates a SHA-256 verified JSON snapshot of all PostgreSQL institutional records and downloads it directly to your device.
              Note: Server container storage is ephemeral across Render restarts, so download snapshots externally.
            </p>

            <div className="divide-y divide-outline-variant/15 max-h-80 overflow-y-auto border border-outline-variant/20 rounded-lg">
              {(backupsData?.backups ?? []).length === 0 ? (
                <div className="p-6 text-center text-sm text-on-surface-variant">
                  No snapshots in current container instance. Click &quot;Export Snapshot&quot; to download one.
                </div>
              ) : (
                (backupsData?.backups ?? []).map((b) => (
                  <div
                    key={b.filename}
                    className="px-3 py-3 flex items-center justify-between gap-2 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-mono-data text-on-surface truncate">{b.filename}</div>
                      <div className="font-mono-data text-[11px] text-on-surface-variant">
                        {new Date(b.createdAt).toLocaleString()} • {(b.sizeBytes / 1024).toFixed(1)} KB
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={`/api/management/storage/backups/${encodeURIComponent(b.filename)}/download`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-outline-variant/30 text-on-surface hover:border-primary/40 text-xs"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => setRestoreTarget({ filename: b.filename })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-warning/40 text-warning hover:bg-warning/10 text-xs"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {restoreTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="max-w-md w-full rounded-xl bg-surface-container-low border border-outline-variant/30 p-6 space-y-4 shadow-2xl">
            <h3 className="font-headline-sm text-warning">Confirm Database Snapshot Restore</h3>
            <p className="text-sm text-on-surface-variant">
              Restore PostgreSQL database from{' '}
              <strong className="text-on-surface">{restoreTarget.filename ?? 'uploaded snapshot'}</strong>?
              Existing records will be replaced inside an atomic transaction.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                className="px-4 py-2 rounded-lg border border-outline-variant/30 text-on-surface-variant"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={restoreMutation.isPending}
                onClick={() => restoreMutation.mutate(restoreTarget)}
                className="px-4 py-2 rounded-lg bg-warning text-black font-semibold"
              >
                {restoreMutation.isPending ? 'Restoring...' : 'Confirm Restore'}
              </button>
            </div>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
