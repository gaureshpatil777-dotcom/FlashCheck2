import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Eye,
  EyeOff,
  IdCard,
  Lock,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import { USER_ROLES, type UserRole } from '@flashcheck/shared';
import { LoginTelemetryArtwork } from '../../components/common/LoginTelemetryArtwork';
import { getRoleHomePath } from '../../components/common/ProtectedRoute';
import { ThemeToggle } from '../../components/common/ThemeToggle';
import { useAuth } from '../../contexts/AuthContext';
import { ApiError } from '../../services/api';

const ROLE_TABS: Array<{ key: UserRole; label: string; placeholder: string }> = [
  {
    key: USER_ROLES.STUDENT,
    label: 'Student',
    placeholder: '2023CS101 or aarav.sharma@flashcheck.local',
  },
  {
    key: USER_ROLES.TEACHER,
    label: 'Teacher',
    placeholder: 'FAC-2026-0108 or elena.vance@flashcheck.local',
  },
  {
    key: USER_ROLES.MANAGEMENT,
    label: 'Admin',
    placeholder: 'ADM-2026-0001 or admin@flashcheck.local',
  },
];

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();

  const [selectedRole, setSelectedRole] = useState<UserRole>(USER_ROLES.STUDENT);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showForgotModal, setShowForgotModal] = useState(false);

  if (user) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  const activeTab = ROLE_TABS.find((t) => t.key === selectedRole) ?? ROLE_TABS[0]!;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const authenticated = await login({
        identifier: identifier.trim(),
        password,
        role: selectedRole,
        rememberMe,
      });
      navigate(getRoleHomePath(authenticated.role), { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-background text-on-background transition-colors duration-300 antialiased">
      {/* Left Split Panel: Brand, Tagline & Local Holographic QR Telemetry Artwork */}
      <section className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between p-space-xl overflow-hidden bg-[#090e1a] border-r border-outline-variant/20 text-[#dee2f4]">
        <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-primary-container/20 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 right-0 w-[28rem] h-[28rem] rounded-full bg-secondary/10 blur-3xl" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-container/20 border border-primary/30 flex items-center justify-center text-[#abc7ff] shadow-lg shadow-primary-container/10">
            <QrCode className="w-5 h-5" />
          </div>
          <span className="font-headline-md text-headline-md text-[#dee2f4] tracking-tight">
            FlashCheck V2
          </span>
        </div>

        <div className="relative z-10 my-auto py-space-lg flex flex-col items-center justify-center">
          <div className="relative w-full max-w-lg aspect-[4/3] rounded-xl overflow-hidden border border-[#414754]/50 bg-[#161b28] shadow-2xl">
            <LoginTelemetryArtwork />
            <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between px-4 py-2.5 rounded-lg bg-[#090e1a]/90 backdrop-blur-md border border-[#414754]/50">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#5de6ff] animate-pulse" />
                <span className="font-mono-badge text-mono-badge text-[#5de6ff] uppercase">
                  Telemetry Active
                </span>
              </div>
              <span className="font-mono-data text-mono-data text-[#c1c6d6]">
                POSTGRESQL • HMAC-SHA256
              </span>
            </div>
          </div>
        </div>

        <div className="relative z-10 max-w-xl">
          <h1 className="font-headline-lg text-headline-lg text-[#dee2f4] mb-space-sm">
            Dynamic QR Attendance &amp; Institutional Telemetry
          </h1>
          <p className="font-body-md text-body-md text-[#c1c6d6]">
            Zero-ambiguity situational awareness for campus operations, faculty verification, and real-time attendance streams.
          </p>
        </div>
      </section>

      {/* Right Split Panel: Authentication Card */}
      <section className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between p-space-md sm:p-space-xl bg-surface transition-colors duration-300">
        <div className="flex items-center justify-between w-full">
          <div className="flex lg:hidden items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary-container/20 border border-primary/30 flex items-center justify-center text-primary">
              <QrCode className="w-5 h-5" />
            </div>
            <span className="font-headline-sm text-headline-sm text-on-surface">
              FlashCheck V2
            </span>
          </div>
          <div className="hidden lg:block" />
          <ThemeToggle />
        </div>

        <div className="w-full max-w-md mx-auto my-space-lg">
          <div className="rounded-xl p-space-lg sm:p-space-xl bg-surface-container-low border border-outline-variant/25 shadow-xl dark:shadow-[0_0_24px_-4px_rgba(57,139,255,0.12)] transition-colors duration-300">
            <div className="mb-space-lg">
              <h2 className="font-headline-md text-headline-md text-on-surface mb-1">
                Workspace Sign In
              </h2>
              <p className="font-body-md text-body-md text-on-surface-variant">
                Select your institutional role to authenticate.
              </p>
            </div>

            {/* Role Selector Tabs */}
            <div
              aria-label="Role Selector"
              className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-surface-container-lowest border border-outline-variant/25 mb-space-lg"
              role="tablist"
            >
              {ROLE_TABS.map((tab) => {
                const active = selectedRole === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setSelectedRole(tab.key);
                      setErrorMsg(null);
                    }}
                    className={`py-2 px-3 rounded-md font-label-lg text-label-lg transition-all duration-200 ${
                      active
                        ? 'bg-primary-container text-on-primary-container font-semibold shadow-sm'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mb-space-md px-3.5 py-2.5 rounded-lg bg-error-container/25 border border-error/40 text-error font-body-sm text-body-sm"
              >
                {errorMsg}
              </div>
            )}

            <form className="space-y-space-md" onSubmit={handleSubmit}>
              <div>
                <label
                  htmlFor="erp-input"
                  className="block font-label-lg text-label-lg text-on-surface mb-1.5"
                >
                  ERP ID or Institutional Email
                </label>
                <div className="relative">
                  <IdCard className="w-[18px] h-[18px] absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                  <input
                    id="erp-input"
                    type="text"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={activeTab.placeholder}
                    className="w-full h-[40px] pl-10 pr-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 font-mono-data text-mono-data text-on-surface placeholder:text-outline/70 focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary-container/20 transition-all"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password-input"
                  className="block font-label-lg text-label-lg text-on-surface mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-[18px] h-[18px] absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                  <input
                    id="password-input"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full h-[40px] pl-10 pr-10 rounded-lg bg-surface-container-lowest border border-outline-variant/40 font-body-md text-body-md text-on-surface placeholder:text-outline/70 focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary-container/20 transition-all"
                  />
                  <button
                    type="button"
                    aria-label="Toggle password visibility"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-[18px] h-[18px] rounded bg-surface-container-lowest border-outline-variant text-primary-container focus:ring-primary-container/30"
                  />
                  <span className="font-body-sm text-body-sm text-on-surface-variant">
                    Remember me
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="font-label-md text-label-md text-primary hover:underline"
                >
                  Forgot password?
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-[44px] mt-space-sm rounded-lg bg-primary-container hover:bg-primary-container/90 text-on-primary-container font-label-lg text-label-lg font-semibold flex items-center justify-center gap-2 shadow-lg shadow-primary-container/20 transition-all duration-200 active:scale-[0.99] disabled:opacity-60"
              >
                <span>{submitting ? 'Authenticating...' : 'Sign In to Workspace'}</span>
                <ArrowRight className="w-[18px] h-[18px]" />
              </button>
            </form>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 text-on-surface-variant pt-space-md border-t border-outline-variant/20">
          <div className="flex items-center gap-2">
            <BadgeCheck className="w-4 h-4 text-secondary" />
            <span className="font-body-sm text-body-sm">
              Protected by Argon2id Session Auth &amp; Encrypted Audit Telemetry
            </span>
          </div>
          <span className="font-mono-badge text-mono-badge uppercase">v2.0.0-PROD</span>
        </footer>
      </section>

      {showForgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="max-w-md w-full rounded-xl bg-surface-container-low border border-outline-variant/30 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-primary" />
                <h3 className="font-headline-sm text-headline-sm text-on-surface">
                  Local Account Recovery
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="font-body-md text-body-md text-on-surface-variant">
              FlashCheck V2 uses institutional Argon2id authentication without external password-reset emails.
              Contact your Institutional Administrator to update your credentials, or check the deployment demo credentials if evaluating the demo instance.
            </p>
            <button
              type="button"
              onClick={() => setShowForgotModal(false)}
              className="w-full py-2.5 rounded-lg bg-primary-container text-on-primary-container font-label-lg font-semibold"
            >
              Understood
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
