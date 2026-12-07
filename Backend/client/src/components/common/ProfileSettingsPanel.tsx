import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Camera, KeyRound, Save, ShieldCheck } from 'lucide-react';
import type { AuthUserDTO } from '@flashcheck/shared';
import { useAuth } from '../../contexts/AuthContext';
import { apiFetch, ApiError } from '../../services/api';
import { AvatarBadge } from './AvatarBadge';
import { StatusChip } from './StatusChip';

interface MeResponse {
  user: AuthUserDTO;
  phone: string | null;
  lastLoginAt: string | null;
  createdAt: string | null;
}

export function ProfileSettingsPanel() {
  const { user, refreshUser, setUser } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState('');
  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const { data: meData } = useQuery({
    queryKey: ['auth-me-detail'],
    queryFn: async () => {
      const res = await apiFetch<MeResponse>('/api/auth/me');
      setFullName(res.user.fullName);
      setPhone(res.phone ?? '');
      return res;
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ user: AuthUserDTO }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim() ? phone.trim() : null,
        }),
      }),
    onSuccess: (res) => {
      setUser(res.user);
      setProfileMsg({ type: 'ok', text: 'Profile updated successfully.' });
    },
    onError: (err) => {
      setProfileMsg({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to update profile',
      });
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ success: boolean; message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    onSuccess: (res) => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMsg({ type: 'ok', text: res.message });
    },
    onError: (err) => {
      setPasswordMsg({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to change password',
      });
    },
  });

  const avatarMutation = useMutation({
    mutationFn: (dataUrl: string) =>
      apiFetch<{ avatarUrl: string }>('/api/auth/avatar', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      }),
    onSuccess: () => {
      void refreshUser();
      setProfileMsg({ type: 'ok', text: 'Avatar saved locally.' });
    },
    onError: (err) => {
      setProfileMsg({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Avatar upload failed',
      });
    },
  });

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      setProfileMsg({ type: 'err', text: 'Please select an image smaller than 512 KB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        avatarMutation.mutate(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: 'err', text: 'New password and confirmation do not match.' });
      return;
    }
    changePasswordMutation.mutate();
  };

  if (!user) return null;

  return (
    <div className="space-y-space-lg">
      <section className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-space-md border-b border-outline-variant/20">
          <div className="flex items-center gap-4">
            <AvatarBadge fullName={user.fullName} avatarUrl={user.avatarUrl} size="lg" />
            <div>
              <h2 className="font-headline-md text-xl text-on-surface">{user.fullName}</h2>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className="px-2 py-0.5 rounded bg-surface-container-high font-mono-data text-mono-data text-primary">
                  {user.erpId}
                </span>
                <StatusChip label={user.role} tone="primary" />
                <StatusChip
                  label={user.isActive ? 'ACTIVE' : 'INACTIVE'}
                  tone={user.isActive ? 'success' : 'danger'}
                />
              </div>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-surface-container border border-outline-variant/30 hover:border-primary/40 text-on-surface font-label-md text-label-md cursor-pointer transition-colors">
            <Camera className="w-4 h-4 text-primary" />
            <span>{avatarMutation.isPending ? 'Uploading...' : 'Change Avatar'}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleAvatarFile}
              className="hidden"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-space-md text-sm">
          <div>
            <span className="font-label-md text-label-md text-on-surface-variant block">Institutional Email</span>
            <span className="font-mono-data text-on-surface">{user.email}</span>
          </div>
          {user.studentProfile && (
            <>
              <div>
                <span className="font-label-md text-label-md text-on-surface-variant block">Academic Class</span>
                <span className="text-on-surface">
                  {user.studentProfile.className} ({user.studentProfile.classCode}) • {user.studentProfile.divisionName}
                </span>
              </div>
              <div>
                <span className="font-label-md text-label-md text-on-surface-variant block">Semester & Roll</span>
                <span className="font-mono-data text-on-surface">
                  {user.studentProfile.semester} • Roll {user.studentProfile.rollNumber ?? 'N/A'}
                </span>
              </div>
            </>
          )}
          {user.teacherProfile && (
            <>
              <div>
                <span className="font-label-md text-label-md text-on-surface-variant block">Department</span>
                <span className="text-on-surface">{user.teacherProfile.department}</span>
              </div>
              <div>
                <span className="font-label-md text-label-md text-on-surface-variant block">Designation</span>
                <span className="text-on-surface">{user.teacherProfile.designation}</span>
              </div>
            </>
          )}
          <div>
            <span className="font-label-md text-label-md text-on-surface-variant block">Last Sign In</span>
            <span className="font-mono-data text-on-surface-variant">
              {meData?.lastLoginAt ? new Date(meData.lastLoginAt).toLocaleString() : 'Current session'}
            </span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setProfileMsg(null);
            updateProfileMutation.mutate();
          }}
          className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-lg space-y-4"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-secondary" />
            <h3 className="font-headline-sm text-headline-sm text-on-surface">Personal Details</h3>
          </div>

          {profileMsg && (
            <div
              className={`px-3 py-2 rounded-lg border text-sm ${
                profileMsg.type === 'ok'
                  ? 'bg-secondary-container/15 border-secondary/30 text-secondary'
                  : 'bg-error-container/25 border-error/40 text-error'
              }`}
            >
              {profileMsg.text}
            </div>
          )}

          <div>
            <label className="block font-label-md text-label-md text-on-surface-variant mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-on-surface focus:outline-none focus:border-primary-container"
            />
          </div>

          <div>
            <label className="block font-label-md text-label-md text-on-surface-variant mb-1">
              Contact Phone (Optional)
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98XXXXXXXX"
              className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-on-surface font-mono-data focus:outline-none focus:border-primary-container"
            />
          </div>

          <button
            type="submit"
            disabled={updateProfileMutation.isPending}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary-container text-on-primary-container font-label-lg font-semibold hover:brightness-110 disabled:opacity-60 transition-all"
          >
            <Save className="w-4 h-4" />
            <span>{updateProfileMutation.isPending ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </form>

        <form
          onSubmit={handlePasswordSubmit}
          className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-lg space-y-4"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-primary" />
            <h3 className="font-headline-sm text-headline-sm text-on-surface">Change Password</h3>
          </div>

          {passwordMsg && (
            <div
              className={`px-3 py-2 rounded-lg border text-sm ${
                passwordMsg.type === 'ok'
                  ? 'bg-secondary-container/15 border-secondary/30 text-secondary'
                  : 'bg-error-container/25 border-error/40 text-error'
              }`}
            >
              {passwordMsg.text}
            </div>
          )}

          <div>
            <label className="block font-label-md text-label-md text-on-surface-variant mb-1">
              Current Password
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-on-surface focus:outline-none focus:border-primary-container"
            />
          </div>

          <div>
            <label className="block font-label-md text-label-md text-on-surface-variant mb-1">
              New Password (min 8 chars)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-on-surface focus:outline-none focus:border-primary-container"
            />
          </div>

          <div>
            <label className="block font-label-md text-label-md text-on-surface-variant mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-on-surface focus:outline-none focus:border-primary-container"
            />
          </div>

          <button
            type="submit"
            disabled={changePasswordMutation.isPending}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-surface-container border border-primary/40 text-primary font-label-lg font-semibold hover:bg-primary-container/15 disabled:opacity-60 transition-all"
          >
            <KeyRound className="w-4 h-4" />
            <span>{changePasswordMutation.isPending ? 'Updating...' : 'Update Password'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
