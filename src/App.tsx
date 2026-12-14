import InboxPage from './pages/InboxPage';
import { AdminRolePreviewProvider } from './contexts/AdminRolePreviewContext';
import { CounselorPage } from './pages/CounselorPage';
import { CounselorWorkbookPage } from './pages/CounselorWorkbookPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { SharedWorkbookPage } from './pages/SharedWorkbookPage';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { useProfile } from './hooks/useProfile';
import { useIsAdmin } from './hooks/useIsAdmin';
import { AppShell } from './layouts/AppShell';
import { AuthPage } from './pages/AuthPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { HomePage } from './pages/HomePage';
import { StartBadgePage } from './pages/StartBadgePage';
import { BadgeWorkspacePage } from './pages/BadgeWorkspacePage';
import { LibraryPage } from './pages/LibraryPage';
import { ResourcesPage } from './pages/ResourcesPage';
import { ProfilePage } from './pages/ProfilePage';
import { signOutUser } from './services/authService';
import { ShieldAlert, LogOut } from 'lucide-react';

function AdminRouteGuard({ children }: { children: React.ReactNode }) {
  const { isAdmin, checking } = useIsAdmin();
  if (checking) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Verifying administrator permissions…
      </div>
    );
  }
  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

function AuthenticatedRoutes() {
  const { user, loading: authLoading } = useAuth();
  const { profile, loading: profileLoading, refresh } = useProfile();

  if (authLoading || (user && profileLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Loading Merit Badge Buddy…
      </div>
    );
  }

  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/share/')) {
    return <SharedWorkbookPage />;
  }
  if (!user) {
    return <AuthPage />;
  }

  if ((profile as any)?.disabled === true) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white dark:bg-slate-900 p-6 text-center space-y-4 shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Account Suspended
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Your Merit Badge Buddy account has been temporarily suspended by an administrator.
            Please contact your unit leader or platform administrator for assistance.
          </p>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  if (!profile || !profile.onboardingCompleted) {
    return <OnboardingPage existingProfile={profile} onComplete={refresh} />;
  }

  return (
    <Routes>
      <Route path="/share/:shareId" element={<SharedWorkbookPage />} />
      <Route element={<AppShell />}>
        <Route path="/" element={<HomePage profile={profile} />} />
        <Route path="/badges/start" element={<StartBadgePage />} />
        <Route path="/badges/:badgeSlug" element={<BadgeWorkspacePage profile={profile} />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/inbox" element={<InboxPage />} />
        <Route path="/resources" element={<ResourcesPage />} />
        <Route path="/profile" element={<ProfilePage profile={profile} onSaved={refresh} />} />
        <Route
          path="/admin"
          element={
            <AdminRouteGuard>
              <AdminDashboardPage embedded />
            </AdminRouteGuard>
          }
        />
        <Route path="/counselor" element={<CounselorPage />} />
        <Route path="/counselor/scout/:scoutUid" element={<CounselorWorkbookPage />} />
        <Route path="/counselor/scout/:scoutUid/badge/:badgeId" element={<CounselorWorkbookPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AdminRolePreviewProvider>
      <AuthProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <AuthenticatedRoutes />
        </BrowserRouter>
      </AuthProvider>
    </AdminRolePreviewProvider>
  );
}
