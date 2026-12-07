import { CalendarClock, LayoutDashboard, Radio, UserCircle } from 'lucide-react';
import type { SidebarNavItem } from '../../layouts/WorkspaceLayout';

export const TEACHER_NAV_ITEMS: SidebarNavItem[] = [
  { to: '/teacher', label: 'Command Center', icon: LayoutDashboard, end: true },
  { to: '/teacher/live', label: 'Live Attendance', icon: Radio },
  { to: '/teacher/sessions', label: 'Session History', icon: CalendarClock },
];

export const TEACHER_PROFILE_ROUTE = '/teacher/profile';
