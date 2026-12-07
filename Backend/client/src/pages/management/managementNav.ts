import {
  BarChart3,
  CheckSquare,
  History,
  LayoutDashboard,
  QrCode,
  Settings,
  Users,
} from 'lucide-react';
import type { SidebarNavItem } from '../../layouts/WorkspaceLayout';

export const MANAGEMENT_NAV_ITEMS: SidebarNavItem[] = [
  { to: '/management', label: 'Command Centre', icon: LayoutDashboard, end: true },
  { to: '/management/sessions', label: 'Live Sessions', icon: QrCode },
  { to: '/management/directory', label: 'Students & Staff', icon: Users },
  { to: '/management/records', label: 'Attendance Records', icon: CheckSquare },
  { to: '/management/audit-logs', label: 'Audit Logs', icon: History },
  { to: '/management/reports', label: 'Reports & Exports', icon: BarChart3 },
  { to: '/management/settings', label: 'Settings', icon: Settings },
];

export const MANAGEMENT_PROFILE_ROUTE = '/management/profile';
