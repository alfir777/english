import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Session } from '@/entities/session';
import { AuthForm, PasswordRecoveryForm } from '@/features/auth';
import { AdminLessonPreviewPage, AdminPage } from '@/pages/admin';
import { HomePage } from '@/pages/home';
import { InvitationPage } from '@/pages/invitation';
import { LearnerDashboardPage } from '@/pages/learner-dashboard';
import { LessonPage } from '@/pages/lesson';
import { LessonEditorPage } from '@/pages/lesson-editor';
import { ParentDashboardPage } from '@/pages/parent-dashboard';
import { TeacherDashboardPage } from '@/pages/teacher-dashboard';
import { api } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import { ErrorView, Loading } from '@/shared/ui';
import { SiteLayout } from '@/widgets/site-layout';
import { WorkspaceLayout } from '@/widgets/workspace-layout';

export function App() {
  const t = useUi();
  const location = useLocation();
  const query = useQueryClient();
  const {
    data: session,
    error,
    isLoading,
  } = useQuery({
    queryKey: ['session'],
    queryFn: () => api<Session>('/session'),
    staleTime: 0,
  });

  if (isLoading) return <Loading />;
  if (error || !session) return <ErrorView message={error?.message} />;

  function refresh() {
    query.invalidateQueries({ queryKey: ['session'] });
    query.invalidateQueries({ queryKey: ['dashboard'] });
    query.invalidateQueries({ queryKey: ['teacher'] });
  }

  const requireUser = (page: ReactNode) =>
    session.user ? page : <Navigate to="/login" replace />;
  const requireAdmin = (page: ReactNode) =>
    session.user?.is_superuser && session.user.role === 'teacher' ? (
      page
    ) : (
      <Navigate to="/dashboard" replace />
    );

  const dashboard = session.user?.is_superuser ? (
    <Navigate to="/admin" replace />
  ) : session.user?.role === 'teacher' ? (
    <TeacherDashboardPage session={session} />
  ) : session.user?.role === 'parent' ? (
    <ParentDashboardPage session={session} />
  ) : (
    <LearnerDashboardPage session={session} />
  );

  const content = (
    <Routes>
      <Route path="/" element={<HomePage session={session} />} />
      <Route
        path="/login"
        element={<AuthForm session={session} mode="login" refresh={refresh} />}
      />
      <Route
        path="/register"
        element={
          <AuthForm session={session} mode="register" refresh={refresh} />
        }
      />
      <Route
        path="/forgot-password"
        element={<PasswordRecoveryForm session={session} />}
      />
      <Route
        path="/reset-password"
        element={<PasswordRecoveryForm session={session} confirm />}
      />
      <Route path="/dashboard" element={requireUser(dashboard)} />
      <Route
        path="/invite/:token"
        element={<InvitationPage session={session} />}
      />
      <Route
        path="/admin"
        element={requireAdmin(<AdminPage session={session} />)}
      />
      <Route
        path="/admin/lessons/:id"
        element={requireAdmin(<LessonEditorPage session={session} />)}
      />
      <Route
        path="/admin/lessons/:id/preview"
        element={requireAdmin(<AdminLessonPreviewPage />)}
      />
      <Route
        path="/lessons/:id"
        element={requireUser(<LessonPage session={session} />)}
      />
      <Route
        path="*"
        element={<ErrorView message={t('Страница не найдена')} />}
      />
    </Routes>
  );
  const workspace =
    session.user &&
    (location.pathname === '/dashboard' ||
      location.pathname.startsWith('/admin') ||
      location.pathname.startsWith('/lessons/'));
  return workspace ? (
    <WorkspaceLayout session={session} refresh={refresh}>
      {content}
    </WorkspaceLayout>
  ) : (
    <SiteLayout session={session} refresh={refresh}>
      {content}
    </SiteLayout>
  );
}
