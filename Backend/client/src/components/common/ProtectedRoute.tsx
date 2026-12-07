import React from 'react';
import { Navigate } from 'react-router-dom';
import { USER_ROLES, type UserRole } from '@flashcheck/shared';
import { useAuth } from '../../contexts/AuthContext';

export function getRoleHomePath(role: UserRole): string {
  switch (role) {
    case USER_ROLES.STUDENT:
      return '/student';
    case USER_ROLES.TEACHER:
      return '/teacher';
    case USER_ROLES.MANAGEMENT:
      return '/management';
    default:
      return '/login';
  }
}

export function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background text-on-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-primary-container border-t-secondary animate-spin" />
          <span className="font-mono-badge text-mono-badge text-on-surface-variant uppercase">
            Verifying Session...
          </span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  return <>{children}</>;
}
