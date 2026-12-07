import React from 'react';

type ChipTone = 'success' | 'primary' | 'tertiary' | 'warning' | 'danger' | 'neutral';

const TONE_CLASSES: Record<ChipTone, string> = {
  success: 'bg-secondary-container/15 border-secondary/30 text-secondary',
  primary: 'bg-primary-container/15 border-primary/30 text-primary',
  tertiary: 'bg-tertiary-container/15 border-tertiary/30 text-tertiary',
  warning: 'bg-warning/15 border-warning/30 text-warning',
  danger: 'bg-error-container/25 border-error/35 text-error',
  neutral: 'bg-surface-container-high border-outline-variant/40 text-on-surface-variant',
};

export function StatusChip({
  label,
  tone = 'neutral',
  pulse = false,
  className = '',
}: {
  label: string;
  tone?: ChipTone;
  pulse?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-mono-badge text-mono-badge uppercase whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {pulse && <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />}
      <span>{label}</span>
    </span>
  );
}

export function getAttendanceTone(status: string, method?: string | null): ChipTone {
  if (status === 'PRESENT') {
    return method === 'MANUAL' || method === 'ADMIN_CORRECTION' ? 'tertiary' : 'success';
  }
  if (status === 'EXCUSED') return 'tertiary';
  if (status === 'PENDING') return 'primary';
  if (status === 'ABSENT') return 'danger';
  if (status === 'ACTIVE') return 'success';
  if (status === 'CLOSED') return 'warning';
  if (status === 'FINALIZED') return 'primary';
  return 'neutral';
}

export function formatAttendanceLabel(status: string, method?: string | null): string {
  if (status === 'PRESENT') {
    if (method === 'QR') return 'QR Scanned';
    if (method === 'MANUAL') return 'Manual Override';
    if (method === 'ADMIN_CORRECTION') return 'Admin Corrected';
    return 'Present';
  }
  if (status === 'EXCUSED') return 'Excused';
  if (status === 'PENDING') return 'Pending';
  if (status === 'ABSENT') return 'Absent';
  return status;
}
