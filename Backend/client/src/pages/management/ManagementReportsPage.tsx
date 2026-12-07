import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { apiFetch, downloadCsvFromEndpoint } from '../../services/api';
import { MANAGEMENT_NAV_ITEMS, MANAGEMENT_PROFILE_ROUTE } from './managementNav';

type ReportType = 'daily' | 'monthly' | 'class' | 'subject' | 'student' | 'teacher';

export function ManagementReportsPage() {
  const [reportType, setReportType] = useState<ReportType>('daily');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [exportedFile, setExportedFile] = useState<string | null>(null);

  const params = new URLSearchParams({ type: reportType });
  if (from) params.set('from', from);
  if (to) params.set('to', to);

  const { data, isLoading } = useQuery({
    queryKey: ['mgmt-report', reportType, from, to],
    queryFn: () =>
      apiFetch<{ headers: string[]; rows: Array<Array<string | number>> }>(
        `/api/management/reports?${params.toString()}`,
      ),
  });

  const handleExport = async () => {
    const filename = await downloadCsvFromEndpoint(
      '/api/management/reports/export',
      `flashcheck_${reportType}.csv`,
      {
        method: 'POST',
        body: JSON.stringify({
          type: reportType,
          from: from || undefined,
          to: to || undefined,
        }),
      },
    );
    setExportedFile(filename);
  };

  return (
    <WorkspaceLayout
      roleTitle="Smart Attendance"
      brandIcon="shield"
      navItems={MANAGEMENT_NAV_ITEMS}
      profileRoute={MANAGEMENT_PROFILE_ROUTE}
      headerTitle={
        <h1 className="font-headline-md text-headline-md text-on-surface">
          Reports &amp; Local CSV Exports
        </h1>
      }
    >
      <div className="space-y-space-lg">
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-md flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['daily', 'Daily'],
                ['monthly', 'Monthly'],
                ['class', 'Class-Wise'],
                ['subject', 'Subject-Wise'],
                ['student', 'Student-Wise'],
                ['teacher', 'Teacher / Sessions'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setReportType(key)}
                className={`px-3 py-2 rounded-lg font-label-md text-sm ${
                  reportType === key
                    ? 'bg-primary-container text-on-primary-container font-semibold'
                    : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-2 px-4 h-10 rounded-lg bg-primary-container text-on-primary-container font-label-lg font-semibold"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {exportedFile && (
          <div className="px-4 py-2.5 rounded-lg bg-secondary-container/15 border border-secondary/30 text-secondary font-mono-data text-sm">
            CSV report exported and downloaded ({exportedFile}).
          </div>
        )}

        <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 overflow-hidden">
          {isLoading ? (
            <div className="p-8 text-center text-on-surface-variant">Generating report...</div>
          ) : !data || data.rows.length === 0 ? (
            <div className="p-8 text-center text-on-surface-variant">No records found for this report.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container border-b border-outline-variant/20 font-label-md text-on-surface-variant">
                  <tr>
                    {data.headers.map((h) => (
                      <th key={h} className="px-4 py-3">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/15 text-sm">
                  {data.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-surface-container/40">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-4 py-3 font-mono-data text-on-surface">
                          {String(cell)}
                        </td>
                      ))}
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
