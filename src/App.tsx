import InboxPage from './pages/InboxPage';
import { AdminRolePreviewProvider } from './contexts/AdminRolePreviewContext';
import { CounselorPage } from './pages/CounselorPage';
import { CounselorWorkbookPage } from './pages/CounselorWorkbookPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { SharedWorkbookPage } from './pages/SharedWorkbookPage';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { useProfile } from './hooks/useProfile';
import { AppShell } from './layouts/AppShell';
import { AuthPage } from './pages/AuthPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { HomePage } from './pages/HomePage';
import { StartBadgePage } from './pages/StartBadgePage';
import { BadgeWorkspacePage } from './pages/BadgeWorkspacePage';
import { LibraryPage } from './pages/LibraryPage';
import { ResourcesPage } from './pages/ResourcesPage';
import { ProfilePage } from './pages/ProfilePage';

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
  if (!user && typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')) {
    return <AdminDashboardPage />;
  }
  if (!user) {
    return <AuthPage />;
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
        <Route path="/admin" element={<AdminDashboardPage embedded />} />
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
