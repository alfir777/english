import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { Session } from '@/entities/session';
import {
  AuthForm,
  PasswordRecoveryForm,
  RecoveryCodeForm,
} from '@/features/auth';
import { ActivateAccountPage } from '@/pages/account-activation';
import { BookingSettingsPage } from '@/pages/booking-settings';
import { AdminLessonPreviewPage, AdminPage } from '@/pages/admin';
import { HomePage } from '@/pages/home';
import { InvitationPage } from '@/pages/invitation';
import { LearnerDashboardPage } from '@/pages/learner-dashboard';
import { LibraryPage } from '@/pages/library';
import { LearnerSchedulePage } from '@/pages/learner-schedule';
import { LessonPage } from '@/pages/lesson';
import { LessonBookingPage } from '@/pages/lesson-booking';
import { LessonEditorPage } from '@/pages/lesson-editor';
import { ParentDashboardPage } from '@/pages/parent-dashboard';
import { TeacherDashboardPage } from '@/pages/teacher-dashboard';
import { TeacherSchedulePage } from '@/pages/teacher-schedule';
import { StudentPreviewPage } from '@/pages/student-preview';
import { api } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import { ErrorView, Loading } from '@/shared/ui';
import { SiteLayout } from '@/widgets/site-layout';
import { WorkspaceLayout } from '@/widgets/workspace-layout';

export function App() {
  const t = useUi();
  const location = useLocation();
  const query = useQueryClient();
  const previousContext = useRef<string | null>(null);
  const {
    data: session,
    error,
    isLoading,
  } = useQuery({
    queryKey: ['session'],
    queryFn: () => api<Session>('/session'),
    staleTime: 0,
  });

  const contextKey = session
    ? `${session.user?.id ?? 'anonymous'}:${session.access_mode?.type ?? 'normal'}:${session.access_mode?.actor_id ?? ''}:${session.access_mode?.profile_id ?? ''}`
    : 'pending';
  useLayoutEffect(() => {
    if (isLoading || error || !session) return;
    if (previousContext.current && previousContext.current !== contextKey) {
      query.removeQueries({ predicate: (item) => item.queryKey[0] !== 'session' });
    }
    previousContext.current = contextKey;
  }, [contextKey, error, isLoading, query, session]);

  if (isLoading) return <Loading />;
  if (error || !session) return <ErrorView message={error?.message} />;
  const readOnlyPreview = session.access_mode?.type === 'teacher_preview';
  const localStudentPreview =
    readOnlyPreview && session.user?.role === 'teacher';
  if (localStudentPreview && location.pathname !== '/student-preview') {
    return <Navigate to="/student-preview" replace />;
  }
  if (
    session.user?.must_change_password &&
    location.pathname !== '/activate-account'
  ) {
    const invite = new URLSearchParams(location.search).get('invite');
    return (
      <Navigate
        to={
          invite
            ? `/activate-account?invite=${encodeURIComponent(invite)}`
            : '/activate-account'
        }
        replace
      />
    );
  }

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
    <LearnerDashboardPage session={session} readOnly={readOnlyPreview} />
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
      <Route
        path="/recover-with-code"
        element={<RecoveryCodeForm session={session} />}
      />
      <Route path="/dashboard" element={requireUser(dashboard)} />
      <Route
        path="/schedule"
        element={requireUser(
          session.user?.role === 'teacher' && !session.user.is_superuser ? (
            <TeacherSchedulePage session={session} />
          ) : session.user?.role === 'adult' ||
            session.user?.role === 'child' ||
            session.user?.role === 'parent' ? (
          <LearnerSchedulePage session={session} readOnly={readOnlyPreview} />
          ) : (
            <Navigate to="/dashboard" replace />
          ),
        )}
      />
      <Route
        path="/booking-settings"
        element={requireUser(
          session.user?.role === 'teacher' && !session.user.is_superuser ? (
            <BookingSettingsPage session={session} />
          ) : (
            <Navigate to="/dashboard" replace />
          ),
        )}
      />
      <Route
        path="/book-lesson"
        element={requireUser(
          !readOnlyPreview && (session.user?.role === 'adult' ||
            session.user?.role === 'child' ||
            session.user?.role === 'parent') ? (
            <LessonBookingPage session={session} />
          ) : (
            <Navigate to="/dashboard" replace />
          ),
        )}
      />
      <Route
        path="/activate-account"
        element={
          session.user?.must_change_password ? (
            <ActivateAccountPage session={session} />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />
      <Route
        path="/invite/:token"
        element={<InvitationPage session={session} />}
      />
      <Route
        path="/admin"
        element={requireAdmin(<AdminPage session={session} />)}
      />
      <Route path="/admin/library" element={requireAdmin(<LibraryPage session={session} />)} />
      <Route path="/teacher/library" element={requireUser(session.user?.role === 'teacher' ? <LibraryPage session={session} /> : <Navigate to="/dashboard" replace />)} />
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
        element={requireUser(<LessonPage session={session} readOnly={readOnlyPreview} />)}
      />
      <Route
        path="/student-preview"
        element={
          readOnlyPreview && localStudentPreview ? (
            <StudentPreviewPage session={session} />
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
  );
  const workspace =
    session.user &&
    (session.access_mode ||
      location.pathname === '/dashboard' ||
      location.pathname === '/schedule' ||
      location.pathname === '/booking-settings' ||
      location.pathname === '/book-lesson' ||
      location.pathname.startsWith('/admin') ||
      location.pathname.startsWith('/teacher/library') ||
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
