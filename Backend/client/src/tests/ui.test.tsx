import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { USER_ROLES } from '@flashcheck/shared';
import { getRoleHomePath } from '../components/common/ProtectedRoute';
import {
  StatusChip,
  formatAttendanceLabel,
  getAttendanceTone,
} from '../components/common/StatusChip';
import { ThemeToggle } from '../components/common/ThemeToggle';
import { ThemeProvider } from '../contexts/ThemeContext';

describe('FlashCheck V2 Client UI Components & Helpers', () => {
  it('routes roles to their dedicated home portals', () => {
    expect(getRoleHomePath(USER_ROLES.STUDENT)).toBe('/student');
    expect(getRoleHomePath(USER_ROLES.TEACHER)).toBe('/teacher');
    expect(getRoleHomePath(USER_ROLES.MANAGEMENT)).toBe('/management');
  });

  it('formats attendance statuses and tones consistently', () => {
    expect(formatAttendanceLabel('PRESENT', 'QR')).toBe('QR Scanned');
    expect(formatAttendanceLabel('PRESENT', 'MANUAL')).toBe('Manual Override');
    expect(getAttendanceTone('PRESENT', 'QR')).toBe('success');
    expect(getAttendanceTone('ABSENT')).toBe('danger');
  });

  it('toggles dark and light mode via ThemeToggle capsule switch', () => {
    document.documentElement.classList.add('dark');
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    const toggle = screen.getByRole('switch', { name: /toggle dark and light mode/i });
    expect(toggle.getAttribute('aria-checked')).toBe('true');

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('renders StatusChip with label text', () => {
    render(<StatusChip label="TELEMETRY LIVE" tone="success" pulse />);
    expect(screen.getByText('TELEMETRY LIVE')).toBeTruthy();
  });
});
