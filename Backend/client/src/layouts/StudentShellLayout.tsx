import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { CalendarDays, Home, LogOut, QrCode, User, Zap } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { NotificationBell } from '../components/common/NotificationBell';
import { ThemeToggle } from '../components/common/ThemeToggle';

export function StudentShellLayout({
  subtitle = 'Student Portal',
  children,
}: {
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-background text-on-background transition-colors duration-300">
      <div className="max-w-lg mx-auto min-h-screen flex flex-col bg-surface border-x border-outline-variant/10">
        <header className="sticky top-0 z-40 w-full bg-surface/85 backdrop-blur-md px-space-md py-space-md flex items-center justify-between border-b border-outline-variant/15">
          <div className="flex items-center gap-space-sm">
            <div className="w-9 h-9 rounded-lg bg-primary-container/20 border border-primary/30 flex items-center justify-center text-primary">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <span className="font-headline-sm text-headline-sm font-bold tracking-tight text-on-surface block leading-none">
                FlashCheck V2
              </span>
              <span className="font-label-md text-label-md text-on-surface-variant">
                {subtitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <NotificationBell />
            <ThemeToggle />
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="w-10 h-10 rounded-full bg-surface-container-low border border-outline-variant/20 flex items-center justify-center text-on-surface-variant hover:text-error hover:border-error/30 transition-all"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 px-space-md pb-24 pt-space-md space-y-space-lg">
          {children}
        </main>

        {/* Sticky Bottom Mobile App Nav */}
        <nav className="fixed bottom-0 left-0 right-0 z-40">
          <div className="max-w-lg mx-auto px-space-md pb-3 pt-2 bg-surface/90 backdrop-blur-md border-t border-outline-variant/20">
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-surface-container-low border border-outline-variant/20">
              {[
                { to: '/student', label: 'Home', icon: Home, end: true },
                { to: '/student/scan', label: 'Scan QR', icon: QrCode },
                { to: '/student/history', label: 'History', icon: CalendarDays },
                { to: '/student/profile', label: 'Profile', icon: User },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `py-2 px-2 rounded-lg font-label-md text-label-md flex flex-col items-center gap-1 transition-all ${
                        isActive
                          ? 'bg-primary-container text-on-primary-container font-semibold'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        </nav>
      </div>
    </div>
  );
}
