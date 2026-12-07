import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { StatusChip } from '../../components/common/StatusChip';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { apiFetch } from '../../services/api';
import { MANAGEMENT_NAV_ITEMS, MANAGEMENT_PROFILE_ROUTE } from './managementNav';

interface AuditLogRow {
  id: string;
  actorUserId: string | null;
  actorName: string;
  actorRole: string;
  actorErpId: string;
  action: string;
  targetType: string;
  targetId: string | null;
  previousState: string | null;
  newState: string | null;
  reason: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export function ManagementAuditLogsPage() {
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [action, setAction] = useState('');
  const [targetType, setTargetType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  if (role) params.set('role', role);
  if (action) params.set('action', action);
  if (targetType) params.set('targetType', targetType);
  if (from) params.set('from', from);
  if (to) params.set('to', to);

  const { data, isLoading } = useQuery({
    queryKey: ['mgmt-audit-logs', search, role, action, targetType, from, to],
    queryFn: () =>
      apiFetch<{ logs: AuditLogRow[] }>(
        `/api/management/audit-logs${params.toString() ? `?${params.toString()}` : ''}`,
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
          Append-Only Institutional Audit Logs
        </h1>
      }
    >
      <div className="space-y-space-lg">
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ERP ID, action, target, reason..."
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
            />
          </div>

          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="h-10 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
          >
            <option value="">All Roles</option>
            <option value="MANAGEMENT">Management</option>
            <option value="TEACHER">Teacher</option>
            <option value="STUDENT">Student</option>
          </select>

          <select
            value={action}
            onChange={(e) => setAction(e.target.value)}
            className="h-10 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
          >
            <option value="">All Actions</option>
            <option value="AUTH_LOGIN">AUTH_LOGIN</option>
            <option value="AUTH_LOGIN_FAILED">AUTH_LOGIN_FAILED</option>
            <option value="SESSION_START">SESSION_START</option>
            <option value="SESSION_FINALIZE">SESSION_FINALIZE</option>
            <option value="QR_SCAN_VERIFIED">QR_SCAN_VERIFIED</option>
            <option value="QR_SCAN_REJECTED">QR_SCAN_REJECTED</option>
            <option value="MANUAL_OVERRIDE">MANUAL_OVERRIDE</option>
            <option value="ATTENDANCE_CORRECTION">ATTENDANCE_CORRECTION</option>
            <option value="USER_STATUS_CHANGE">USER_STATUS_CHANGE</option>
            <option value="SETTINGS_UPDATE">SETTINGS_UPDATE</option>
            <option value="BACKUP_CREATED">BACKUP_CREATED</option>
            <option value="BACKUP_RESTORED">BACKUP_RESTORED</option>
          </select>

          <select
            value={targetType}
            onChange={(e) => setTargetType(e.target.value)}
            className="h-10 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
          >
            <option value="">All Targets</option>
            <option value="User">User</option>
            <option value="AttendanceSession">AttendanceSession</option>
            <option value="AttendanceRecord">AttendanceRecord</option>
            <option value="Student">Student</option>
            <option value="Teacher">Teacher</option>
            <option value="ApplicationSetting">ApplicationSetting</option>
            <option value="Database">Database</option>
          </select>

          <div className="flex gap-1.5">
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
            <div className="p-8 text-center text-on-surface-variant">Loading audit logs...</div>
          ) : !data || data.logs.length === 0 ? (
            <div className="p-8 text-center text-on-surface-variant">No audit events found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container border-b border-outline-variant/20 font-label-md text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Target</th>
                    <th className="px-4 py-3">Details / Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/15 text-sm">
                  {data.logs.map((log) => (
                    <tr key={log.id} className="hover:bg-surface-container/40 align-top">
                      <td className="px-4 py-3 font-mono-data text-xs text-on-surface-variant whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-on-surface">{log.actorName}</div>
                        <div className="font-mono-data text-xs text-primary">
                          {log.actorErpId || 'SYSTEM'} • {log.actorRole}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusChip
                          label={log.action}
                          tone={
                            log.action.includes('FAILED') || log.action.includes('REJECTED')
                              ? 'danger'
                              : log.action.includes('CORRECTION') || log.action.includes('OVERRIDE')
                                ? 'warning'
                                : 'primary'
                          }
                        />
                      </td>
                      <td className="px-4 py-3 font-mono-data text-xs text-on-surface">
                        <div>{log.targetType}</div>
                        {log.targetId && (
                          <div className="text-on-surface-variant truncate max-w-[140px]">
                            {log.targetId}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs space-y-1 max-w-md">
                        {log.reason && <div className="text-on-surface">{log.reason}</div>}
                        {log.previousState && (
                          <div className="font-mono-data text-error/90 break-all">
                            prev: {log.previousState}
                          </div>
                        )}
                        {log.newState && (
                          <div className="font-mono-data text-secondary/90 break-all">
                            next: {log.newState}
                          </div>
                        )}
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
