import { auth } from '../firebase/config';
import { useAdminRolePreview, type PreviewRole } from '../contexts/AdminRolePreviewContext';
import { useEffect, useState } from 'react';
import { getAuth, onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot, collection, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import { PlatformNoticeBanner } from '../components/PlatformNoticeBanner';
import { useIsAdmin } from '../hooks/useIsAdmin';
import { NavLink, Outlet } from 'react-router-dom';
import { Home, BookOpen, Compass, User, ShieldCheck, UserCheck, Inbox } from 'lucide-react';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/library', label: 'Library', icon: BookOpen },
  { to: '/resources', label: 'Resources', icon: Compass },
  { to: '/profile', label: 'Profile', icon: User },
];

export function AppShell() {
  const { isAdmin } = useIsAdmin();
  const { previewRole, setPreviewRole } = useAdminRolePreview();
  const [currentUid, setCurrentUid] = useState<string | null>(() => getAuth().currentUser?.uid ?? null);
  const [profile, setProfile] = useState<any>(null);
  const [pendingReqCount, setPendingReqCount] = useState(0);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const inboxUnreadCount = pendingReqCount + unreadNotifCount;

  useEffect(() => {
    const activeUid = profile?.uid || auth.currentUser?.uid;
    if (!activeUid) {
      setPendingReqCount(0);
      setUnreadNotifCount(0);
      return;
    }

    const unsubReqs = onSnapshot(
      query(collection(db, 'connectionRequests'), where('toUid', '==', activeUid)),
      (snap) => {
        const count = snap.docs.filter((d) => d.data()?.status === 'pending').length;
        setPendingReqCount(count);
      },
      () => {}
    );

    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('recipientUid', '==', activeUid)),
      (snap) => {
        const count = snap.docs.filter((d) => d.data()?.read === false).length;
        setUnreadNotifCount(count);
      },
      () => {}
    );

    return () => {
      unsubReqs();
      unsubNotifs();
    };
  }, [profile?.uid]);

  useEffect(() => {
    const unsub = onAuthStateChanged(getAuth(), (u) => {
      setCurrentUid(u?.uid ?? null);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!currentUid) {
      setProfile(null);
      return;
    }
    const unsub = onSnapshot(doc(db, 'users', currentUid), (snap) => {
      setProfile(snap.exists() ? snap.data() : null);
    });
    return () => unsub();
  }, [currentUid]);
  const effectiveRole: PreviewRole = isAdmin
    ? previewRole
    : ((profile?.role as PreviewRole) || 'scout');
  const showCounselorTab =
    effectiveRole === 'admin' ||
    effectiveRole === 'counselor' ||
    effectiveRole === 'parent' ||
    effectiveRole === 'other';
  const showAdminTab = isAdmin && effectiveRole === 'admin';
  const resolvedNavItems: Array<{ to: string; label: string; icon: any }> = [
    ...NAV_ITEMS,
    ...(showCounselorTab ? [{
      to: '/counselor',
      label:
        profile?.role === 'parent'
          ? 'Parent Hub'
          : profile?.role === 'other'
          ? 'Unit Leader'
          : 'Counselor',
      icon: UserCheck,
    }] : []),
    ...(showAdminTab ? [{ to: '/admin', label: 'Admin', icon: ShieldCheck }] : []),
  ];
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 border-r border-slate-200 bg-white px-4 py-6">
        <div className="px-2 mb-8">
          <div className="text-lg font-bold tracking-tight text-slate-900">
            Merit Badge Buddy
          </div>
          <div className="text-xs text-slate-500">Digital Scout Organizer</div>
        </div>
        <nav className="space-y-1">
          {resolvedNavItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Icon className="h-5 w-5" />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className="flex-1 md:pl-60 pb-24 md:pb-10">
        <PlatformNoticeBanner />
        <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
          <Outlet />
        </div>
      </main>

      <nav
        aria-label="Primary Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-xs w-full overflow-hidden w-full overflow-hidden"
      >
        <div className="grid grid-cols-4 h-16">
          {resolvedNavItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                  isActive ? 'text-emerald-700 font-semibold' : 'text-slate-500'
                }`
              }
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
