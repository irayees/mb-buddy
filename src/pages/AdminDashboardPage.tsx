import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  collectionGroup,
  getDocs,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  EyeOff,
  Link2,
  Lock,
  LogOut,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { auth } from '../firebase/config';
import { db } from '../firebase/config';
import { useIsAdmin } from '../hooks/useIsAdmin';
import { BADGE_CATALOG } from '../data/badges';
import { BadgeArtwork } from '../components/BadgeArtwork';
import { formatFirestoreTimestamp } from '../utils/progress';

interface AdminUserRow {
  uid: string;
  name: string;
  email: string;
  unit: string;
  createdAt: string;
}

interface AdminEnrollmentRow {
  id: string;
  uid: string;
  badgeId: string;
  requirementVersion: string;
  status: string;
  shareEnabled: boolean;
  updatedAt: string;
}

export function AdminDashboardPage() {
  const { user, isAdmin, checking } = useIsAdmin();

  const [email, setEmail] = useState('admin@mb-buddy.web.app');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [enrollments, setEnrollments] = useState<AdminEnrollmentRow[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSigningIn(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const token = await cred.user.getIdTokenResult(true);
      if (token.claims.admin !== true) {
        setAuthError('This account does not have admin permissions.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in.';
      setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;

    (async () => {
      setLoadingData(true);
      setDataError(null);
      try {
        const usersSnap = await getDocs(collection(db, 'users'));
        const userRows: AdminUserRow[] = usersSnap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const fullName = [data.firstName, data.lastName]
            .filter(Boolean)
            .join(' ')
            .trim();
          return {
            uid: d.id,
            name: fullName || String(data.displayName || data.name || 'Scout'),
            email: String(data.email || ''),
            unit: String(
              data.unit ||
                data.troop ||
                [data.unitType, data.unitNumber].filter(Boolean).join(' ') ||
                '—'
            ),
            createdAt: formatFirestoreTimestamp(data.createdAt),
          };
        });

        const enrSnap = await getDocs(
          collectionGroup(db, 'enrollments')
        );

        const enrRows: AdminEnrollmentRow[] = enrSnap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const parentUid =
            d.ref.parent.parent?.id || String(data.uid || data.userId || '');
          return {
            id: d.id,
            uid: parentUid,
            badgeId: String(data.badgeId || ''),
            requirementVersion: String(data.requirementVersion || ''),
            status: String(data.status || 'active'),
            shareEnabled: Boolean(data.shareEnabled),
            updatedAt: formatFirestoreTimestamp(data.updatedAt),
          };
        });

        if (!active) return;
        setUsers(userRows);
        setEnrollments(enrRows);
      } catch (err) {
        console.error('Admin load failed:', err);
        if (active) {
          setDataError(
            'Could not load admin overview. Confirm Firestore rules are deployed and your token is refreshed.'
          );
        }
      } finally {
        if (active) setLoadingData(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [isAdmin]);

  const badgeStats = useMemo(() => {
    return Object.values(BADGE_CATALOG).map((badge) => {
      const matching = enrollments.filter((e) => e.badgeId === badge.id);
      const completed = matching.filter((e) => e.status === 'workbook_complete').length;
      return {
        badge,
        total: matching.length,
        completed,
      };
    });
  }, [enrollments]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.unit.toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  if (checking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-500">Verifying admin credentials...</div>
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to App
            </Link>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
              <Lock className="h-3 w-3" /> Restricted
            </span>
          </div>

          <div className="space-y-1">
            <h1 className="text-lg font-bold text-slate-900">Admin Sign In</h1>
            <p className="text-xs text-slate-500">
              Sign in with your native <code className="font-mono">@mb-buddy.web.app</code> admin account.
            </p>
          </div>

          {user && !isAdmin && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-center justify-between gap-2">
              <span>Signed in as {user.email} (not an admin).</span>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="font-bold underline shrink-0"
              >
                Sign Out
              </button>
            </div>
          )}

          {authError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
              {authError}
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Admin Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={signingIn}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {signingIn ? 'Signing in...' : 'Sign In to Admin Panel'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const activeShareCount = enrollments.filter((e) => e.shareEnabled).length;
  const completedCount = enrollments.filter((e) => e.status === 'workbook_complete').length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-5xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> App
            </Link>
            <span className="text-slate-300">|</span>
            <span className="inline-flex items-center gap-1.5 font-bold text-sm text-slate-900">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              Admin Oversight
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-slate-500">{user.email}</span>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 space-y-6">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 flex items-start gap-2.5 text-xs text-emerald-950">
          <EyeOff className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Privacy &amp; Data Minimization Active: </span>
            This panel displays aggregate enrollment metadata only. Private requirement answers, financial budgets, counselor contact info, and uploaded attachments are blocked by Firestore Security Rules.
          </div>
        </div>

        {dataError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-700">
            {dataError}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <Users className="h-4 w-4 text-emerald-700" /> Registered Accounts
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {loadingData ? '—' : users.length}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <Award className="h-4 w-4 text-emerald-700" /> Active Workbooks
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {loadingData ? '—' : enrollments.length}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" /> Completed
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {loadingData ? '—' : completedCount}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <Link2 className="h-4 w-4 text-emerald-700" /> Live Share Links
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {loadingData ? '—' : activeShareCount}
            </div>
          </div>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Merit Badge Activity</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {badgeStats.map(({ badge, total, completed }) => (
              <div
                key={badge.id}
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-3"
              >
                <BadgeArtwork src={badge.imageUrl} alt={badge.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-900 truncate">{badge.name}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {total} enrolled • {completed} complete
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">User &amp; Workbook Overview</h2>
            <div className="relative w-full sm:w-64">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filter by name, email, unit..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-3.5 py-2.5 font-bold">User</th>
                  <th className="px-3.5 py-2.5 font-bold">Unit</th>
                  <th className="px-3.5 py-2.5 font-bold">Enrolled Badges</th>
                  <th className="px-3.5 py-2.5 font-bold">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingData ? (
                  <tr>
                    <td colSpan={4} className="px-3.5 py-6 text-center text-slate-400">
                      Loading records...
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3.5 py-6 text-center text-slate-400">
                      No matching accounts found.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const userEnrs = enrollments.filter((e) => e.uid === u.uid);
                    return (
                      <tr key={u.uid} className="align-top hover:bg-slate-50/60">
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-slate-900">{u.name}</div>
                          {u.email && <div className="text-[11px] text-slate-500">{u.email}</div>}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-700">{u.unit}</td>
                        <td className="px-3.5 py-2.5">
                          {userEnrs.length === 0 ? (
                            <span className="text-slate-400">None yet</span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {userEnrs.map((e) => {
                                const bName = BADGE_CATALOG[e.badgeId]?.name || e.badgeId;
                                return (
                                  <span
                                    key={e.id}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-800"
                                  >
                                    {bName}
                                    {e.shareEnabled && (
                                      <span className="text-emerald-700 font-bold" title="Shared link active">
                                        • Live
                                      </span>
                                    )}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-500">{u.createdAt || '—'}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
