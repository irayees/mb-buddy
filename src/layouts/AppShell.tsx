import { auth } from '../firebase/config';
import { useAdminRolePreview, type PreviewRole } from '../contexts/AdminRolePreviewContext';
import { useEffect, useState } from 'react';
import { getAuth, onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot, collection, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import { PlatformNoticeBanner } from '../components/PlatformNoticeBanner';
import { useIsAdmin } from '../hooks/useIsAdmin';
import { useTheme } from '../hooks/useTheme';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Home,
  BookOpen,
  Compass,
  User,
  ShieldCheck,
  UserCheck,
  Inbox,
  Moon,
  Sun,
} from 'lucide-react';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/library', label: 'Library', icon: BookOpen },
  { to: '/inbox', label: 'Inbox', icon: Inbox },
  { to: '/resources', label: 'Resources', icon: Compass },
  { to: '/profile', label: 'Profile', icon: User },
];

export function AppShell() {
  const { isAdmin } = useIsAdmin();
  const { previewRole } = useAdminRolePreview();
  const { isDark, toggleTheme } = useTheme();
  const [currentUid, setCurrentUid] = useState<string | null>(() => getAuth().currentUser?.uid ?? null);
  const [profile, setProfile] = useState<any>(null);
  const [pendingReqCount, setPendingReqCount] = useState(0);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const inboxUnreadCount = pendingReqCount + unreadNotifCount;

  useEffect(() => {
    const activeUid = currentUid || profile?.uid || auth.currentUser?.uid;
    if (!activeUid) {
      setPendingReqCount(0);
      setUnreadNotifCount(0);
      return;
    }

    const unsubReqs = onSnapshot(
      query(
        collection(db, 'connectionRequests'),
        where('toUid', '==', activeUid),
        where('status', '==', 'pending')
      ),
      (snap) => {
        setPendingReqCount(snap.size);
      },
      () => {}
    );

    const unsubNotifs = onSnapshot(
      query(
        collection(db, 'notifications'),
        where('recipientUid', '==', activeUid),
        where('read', '==', false)
      ),
      (snap) => {
        setUnreadNotifCount(snap.size);
      },
      () => {}
    );

    return () => {
      unsubReqs();
      unsubNotifs();
    };
  }, [currentUid, profile?.uid]);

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
  const showAdminTab =
    isAdmin &&
    effectiveRole === 'admin' &&
    (profile?.role === 'admin' ||
      profile?.isAdmin === true ||
      (auth.currentUser?.email || '').toLowerCase() === 'admin@mb-buddy.web.app');
  const resolvedNavItems: Array<{ to: string; label: string; icon: any }> = [
    ...NAV_ITEMS,
    ...(showCounselorTab
      ? [
          {
            to: '/counselor',
            label:
              profile?.role === 'parent'
                ? 'Parent Hub'
                : profile?.role === 'other'
                ? 'Unit Leader'
                : 'Counselor',
            icon: UserCheck,
          },
        ]
      : []),
    ...(showAdminTab ? [{ to: '/admin', label: 'Admin', icon: ShieldCheck }] : []),
  ];

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50 dark:bg-slate-950">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-6">
        <div className="px-2 mb-8">
          <div className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Merit Badge Buddy
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Digital Scout Organizer
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {resolvedNavItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-800 font-semibold dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                }`
              }
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="flex-1">{label}</span>
              {to === '/inbox' && inboxUnreadCount > 0 && (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-rose-600 px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
                  {inboxUnreadCount > 99 ? '99+' : inboxUnreadCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition"
          >
            {isDark ? (
              <>
                <Sun className="h-5 w-5 shrink-0 text-amber-400" />
                <span>Light Mode</span>
              </>
            ) : (
              <>
                <Moon className="h-5 w-5 shrink-0 text-slate-500" />
                <span>Dark Mode</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Top Header Bar with Theme Toggle */}
      <header className="md:hidden sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs px-4 h-14">
        <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Merit Badge Buddy
        </span>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </header>

      <main className="flex-1 md:pl-60 pb-24 md:pb-10">
        <PlatformNoticeBanner />
        <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
          <Outlet />
        </div>
      </main>

      <nav
        aria-label="Primary Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs w-full overflow-hidden"
      >
        <div className="flex items-center justify-around h-16 px-1">
          {resolvedNavItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center justify-center gap-1 min-w-0 px-1 text-[11px] font-medium ${
                  isActive
                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`
              }
            >
              <span className="relative inline-flex">
                <Icon className="h-5 w-5" />
                {to === '/inbox' && inboxUnreadCount > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 py-0.5 text-[10px] font-bold leading-none text-white">
                    {inboxUnreadCount > 99 ? '99+' : inboxUnreadCount}
                  </span>
                )}
              </span>
              <span className="truncate max-w-full">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
