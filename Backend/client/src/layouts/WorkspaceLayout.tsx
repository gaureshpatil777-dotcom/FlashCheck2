import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  ShieldCheck,
  UserCircle,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { AvatarBadge } from '../components/common/AvatarBadge';
import { NotificationBell } from '../components/common/NotificationBell';
import { ThemeToggle } from '../components/common/ThemeToggle';

export interface SidebarNavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

export function WorkspaceLayout({
  roleTitle,
  brandIcon = 'bolt',
  navItems,
  profileRoute,
  headerTitle,
  headerBadge,
  headerExtras,
  children,
}: {
  roleTitle: string;
  brandIcon?: 'bolt' | 'shield';
  navItems: SidebarNavItem[];
  profileRoute: string;
  headerTitle: React.ReactNode;
  headerBadge?: React.ReactNode;
  headerExtras?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex flex-col justify-between h-full px-space-md py-space-lg">
      <div className="flex flex-col gap-space-lg">
        <div className="flex items-center justify-between px-space-xs">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-9 h-9 rounded-lg bg-primary-container/20 border border-primary/30 flex items-center justify-center shrink-0 text-primary">
              {brandIcon === 'shield' ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <Zap className="w-5 h-5" />
              )}
            </div>
            {(!collapsed || isMobile) && (
              <div className="min-w-0">
                <div className="font-headline-sm text-base text-on-surface tracking-tight leading-tight">
                  FlashCheck V2
                </div>
                <div className="font-body-sm text-body-sm text-on-surface-variant truncate">
                  {roleTitle}
                </div>
              </div>
            )}
          </div>
          {!isMobile ? (
            <button
              type="button"
              aria-label="Toggle Sidebar"
              onClick={() => setCollapsed((prev) => !prev)}
              className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-all active:scale-95"
            >
              {collapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          ) : (
            <button
              type="button"
              aria-label="Close Navigation"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <nav className="flex flex-col gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 ${
                    isActive
                      ? 'bg-primary-container/10 text-primary font-semibold border-l-2 border-primary active-glow'
                      : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  }`
                }
              >
                <Icon className="w-5 h-5 shrink-0" />
                {(!collapsed || isMobile) && (
                  <span className="font-label-lg text-label-lg truncate">{item.label}</span>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="flex flex-col gap-1 pt-space-md border-t border-outline-variant/20">
        <NavLink
          to={profileRoute}
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-3 px-3 py-2 rounded-lg transition-all ${
              isActive
                ? 'bg-primary-container/10 text-primary font-semibold'
                : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`
          }
        >
          <UserCircle className="w-5 h-5 shrink-0" />
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="font-label-lg text-sm text-on-surface truncate">
                {user?.fullName ?? 'Account'}
              </div>
              <div className="font-body-sm text-body-sm text-on-surface-variant truncate">
                {user?.erpId}
              </div>
            </div>
          )}
        </NavLink>

        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-3 px-3 py-2 rounded-lg text-on-surface-variant hover:bg-error-container/20 hover:text-error transition-all text-left"
        >
          <LogOut className="w-5 h-5 shrink-0" />
          {(!collapsed || isMobile) && (
            <span className="font-label-lg text-label-lg truncate">Sign Out</span>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-background text-on-background">
      {/* Desktop Fixed Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex fixed left-0 top-0 h-full z-40 border-r border-outline-variant/20 bg-surface-container-low dark:bg-surface-container-lowest flex-col transition-all duration-300 ${
          collapsed ? 'w-[72px]' : 'w-60'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[85vw] h-full bg-surface-container-lowest border-r border-outline-variant/20 z-10">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ${
          collapsed ? 'lg:pl-[72px]' : 'lg:pl-60'
        }`}
      >
        <header className="sticky top-0 w-full z-30 border-b border-outline-variant/20 bg-surface/80 backdrop-blur-md">
          <div className="flex items-center justify-between px-4 sm:px-margin py-space-md gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label="Open Menu"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-lg bg-surface-container-low border border-outline-variant/20 text-on-surface"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">{headerTitle}</div>
              {headerBadge}
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              {headerExtras}
              <NotificationBell />
              <ThemeToggle />
              <AvatarBadge
                fullName={user?.fullName ?? 'User'}
                avatarUrl={user?.avatarUrl}
              />
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-margin max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
