import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { USER_ROLES } from '@flashcheck/shared';
import { ProtectedRoute, getRoleHomePath } from './components/common/ProtectedRoute';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { SocketProvider } from './contexts/SocketContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { LoginPage } from './pages/auth/LoginPage';
import { ManagementAuditLogsPage } from './pages/management/ManagementAuditLogsPage';
import { ManagementDashboardPage } from './pages/management/ManagementDashboardPage';
import { ManagementDirectoryPage } from './pages/management/ManagementDirectoryPage';
import { ManagementLiveSessionsPage } from './pages/management/ManagementLiveSessionsPage';
import { ManagementProfilePage } from './pages/management/ManagementProfilePage';
import { ManagementRecordsPage } from './pages/management/ManagementRecordsPage';
import { ManagementReportsPage } from './pages/management/ManagementReportsPage';
import { ManagementSettingsPage } from './pages/management/ManagementSettingsPage';
import { StudentDashboardPage } from './pages/student/StudentDashboardPage';
import { StudentHistoryPage } from './pages/student/StudentHistoryPage';
import { StudentProfilePage } from './pages/student/StudentProfilePage';
import { StudentScannerPage } from './pages/student/StudentScannerPage';
import { TeacherDashboardPage } from './pages/teacher/TeacherDashboardPage';
import { TeacherLiveSessionPage } from './pages/teacher/TeacherLiveSessionPage';
import { TeacherProfilePage } from './pages/teacher/TeacherProfilePage';
import { TeacherSessionsPage } from './pages/teacher/TeacherSessionsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 10_000,
    },
  },
});

function RootRedirect() {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getRoleHomePath(user.role)} replace />;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <SocketProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<RootRedirect />} />
                <Route path="/login" element={<LoginPage />} />

                {/* Student Routes */}
                <Route
                  path="/student"
                  element={
                    <ProtectedRoute allowedRoles={[USER_ROLES.STUDENT]}>
                      <StudentDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/student/scan"
                  element={
                    <ProtectedRoute allowedRoles={[USER_ROLES.STUDENT]}>
                      <StudentScannerPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/student/history"
                  element={
                    <ProtectedRoute allowedRoles={[USER_ROLES.STUDENT]}>
                      <StudentHistoryPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/student/profile"
                  element={
                    <ProtectedRoute allowedRoles={[USER_ROLES.STUDENT]}>
                      <StudentProfilePage />
                    </ProtectedRoute>
                  }
                />

                {/* Teacher Routes */}
                <Route
                  path="/teacher"
                  element={
                    <ProtectedRoute allowedRoles={[USER_ROLES.TEACHER]}>
                      <TeacherDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/teacher/live"
                  element={
                    <ProtectedRoute allowedRoles={[USER_ROLES.TEACHER]}>
                      <TeacherLiveSessionPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/teacher/sessions"
                  element={
                    <ProtectedRoute allowedRoles={[USER_ROLES.TEACHER]}>
                      <TeacherSessionsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/teacher/sessions/:id"
                  element={
                    <ProtectedRoute allowedRoles={[USER_ROLES.TEACHER]}>
                      <TeacherLiveSessionPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/teacher/profile"
                  element={
                    <ProtectedRoute allowedRoles={[USER_ROLES.TEACHER]}>
                      <TeacherProfilePage />
                    </ProtectedRoute>
                  }
                />

                {/* Management Routes */}
                <Route
                  path="/management"
                  element={
                    <ProtectedRoute allowedRoles={[USER_ROLES.MANAGEMENT]}>
                      <ManagementDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/management/sessions"
                  element={
                    <ProtectedRoute allowedRoles={[USER_ROLES.MANAGEMENT]}>
                      <ManagementLiveSessionsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/management/directory"
                  element={
                    <ProtectedRoute allowedRoles={[USER_ROLES.MANAGEMENT]}>
                      <ManagementDirectoryPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/management/records"
                  element={
                    <ProtectedRoute allowedRoles={[USER_ROLES.MANAGEMENT]}>
                      <ManagementRecordsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/management/audit-logs"
                  element={
                    <ProtectedRoute allowedRoles={[USER_ROLES.MANAGEMENT]}>
                      <ManagementAuditLogsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/management/reports"
                  element={
                    <ProtectedRoute allowedRoles={[USER_ROLES.MANAGEMENT]}>
                      <ManagementReportsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/management/settings"
                  element={
                    <ProtectedRoute allowedRoles={[USER_ROLES.MANAGEMENT]}>
                      <ManagementSettingsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/management/profile"
                  element={
                    <ProtectedRoute allowedRoles={[USER_ROLES.MANAGEMENT]}>
                      <ManagementProfilePage />
                    </ProtectedRoute>
                  }
                />

                <Route path="*" element={<RootRedirect />} />
              </Routes>
            </BrowserRouter>
          </SocketProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
