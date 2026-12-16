import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Session } from '@/entities/session';
import { AuthForm, PasswordRecoveryForm } from '@/features/auth';
import { HomePage } from '@/pages/home';
import { LearnerDashboardPage } from '@/pages/learner-dashboard';
import { LessonPage } from '@/pages/lesson';
import { LessonEditorPage } from '@/pages/lesson-editor';
import { ParentDashboardPage } from '@/pages/parent-dashboard';
import { TeacherDashboardPage } from '@/pages/teacher-dashboard';
import { api } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import { ErrorView, Loading } from '@/shared/ui';
import { SiteLayout } from '@/widgets/site-layout';

export function App() {
  const t = useUi();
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

  const dashboard =
    session.user?.role === 'teacher' ? (
      <TeacherDashboardPage session={session} />
    ) : session.user?.role === 'parent' ? (
      <ParentDashboardPage session={session} />
    ) : (
      <LearnerDashboardPage session={session} />
    );

  return (
    <SiteLayout session={session} refresh={refresh}>
      <Routes>
        <Route path="/" element={<HomePage session={session} />} />
        <Route
          path="/login"
          element={
            <AuthForm session={session} mode="login" refresh={refresh} />
          }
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
          path="/lessons/:id"
          element={requireUser(<LessonPage session={session} />)}
        />
        <Route
          path="/teacher/lessons/:id"
          element={
            session.user?.role === 'teacher' && session.user.is_superuser ? (
              <LessonEditorPage session={session} />
            ) : (
              <Navigate to="/dashboard" replace />
            )
          }
        />
        <Route
          path="*"
          element={<ErrorView message={t('Страница не найдена')} />}
        />
      </Routes>
    </SiteLayout>
  );
}
