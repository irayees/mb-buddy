import { ParentDashboardSection } from '../components/ParentDashboardSection';
import { AdultLeaderDashboardSection } from '../components/AdultLeaderDashboardSection';
import { CounselorBadgesSelector, BadgeOption } from '../components/CounselorBadgesSelector';
import { subscribeToCounselorBadgeScopes } from '../lib/connections';
import * as BadgeDataModule from '../data/badges/index';

const RESOLVED_BADGE_OPTIONS: BadgeOption[] = (() => {
  const rawCatalog = (BadgeDataModule as any).BADGE_CATALOG;
  const arr = Array.isArray(rawCatalog)
    ? rawCatalog
    : rawCatalog && typeof rawCatalog === 'object'
    ? Object.values(rawCatalog)
    : [];
  return arr
    .map((b: any) => ({
      id: String(b.id || b.slug || b.name || ''), name: String(b.name || b.title || b.id || ''), eagleRequired: Boolean(b.eagleRequired || b.isEagleRequired), }))
    .filter((b: BadgeOption) => b.id && b.name)
    .sort((a: BadgeOption, b: BadgeOption) => a.name.localeCompare(b.name));
})();

import { useAdminRolePreview } from '../contexts/AdminRolePreviewContext';
import { useIsAdmin } from '../hooks/useIsAdmin';
import React, { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, Clock, FileText, Lock, Mail, Search, ShieldAlert, ShieldCheck, Trash2, UserCheck, UserPlus, Users, X } from 'lucide-react';
import { getAuth, onAuthStateChanged, type User } from 'firebase/auth';
import { doc, onSnapshot, updateDoc, addDoc, collection, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { addCopiedAdultToConnection, CO_ADULT_ROLE_OPTIONS, connectOrRequestScout, fetchScoutProgressDetails, removeConnection, removeCopiedAdultFromConnection, respondToConnectionRequest, subscribeUserConnections, type ScoutBadgeProgressSummary } from '../services/counselorService';
import type { CounselorConnection, ScoutProfile } from '../types/user';

function ScoutLinkedCounselorsSection({
  scoutUid,
  scoutName,
}: {
  scoutUid: string;
  scoutName: string;
}) {
  const [activeConnections, setActiveConnections] = useState<any[]>([]);
  const [startedBadges, setStartedBadges] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedCounselorByBadge, setSelectedCounselorByBadge] = useState<Record<string, string>>({});
  const [savingBadgeId, setSavingBadgeId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!scoutUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'counselorConnections'), where('scoutUid', '==', scoutUid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) }))
          .filter((c) => c.status === 'active' && c.counselorUid);
        setActiveConnections(list);
      }
    );
    return () => unsub();
  }, [scoutUid]);

  useEffect(() => {
    if (!scoutUid) return;
    const unsubSub = onSnapshot(
      collection(db, 'users', scoutUid, 'badges'),
      (snap) => {
        if (!snap.empty) {
          const items = snap.docs.map((d) => {
            const data = d.data() as any;
            const catalogMatch = RESOLVED_BADGE_OPTIONS.find((b) => b.id === d.id);
            return {
              id: d.id,
              name: data.badgeName || data.name || catalogMatch?.name || d.id,
            };
          });
          setStartedBadges(items);
        }
      },
      () => {}
    );

    const unsubRoot = onSnapshot(
      query(collection(db, 'userBadgeProgress'), where('uid', '==', scoutUid)),
      (snap) => {
        if (!snap.empty) {
          const items = snap.docs.map((d) => {
            const data = d.data() as any;
            const bId = data.badgeId || d.id;
            const catalogMatch = RESOLVED_BADGE_OPTIONS.find((b) => b.id === bId);
            return {
              id: bId,
              name: data.badgeName || data.name || catalogMatch?.name || bId,
            };
          });
          setStartedBadges((prev) => (prev.length > 0 ? prev : items));
        }
      },
      () => {}
    );

    return () => {
      unsubSub();
      unsubRoot();
    };
  }, [scoutUid]);

  async function handleAssignCounselor(badge: { id: string; name: string }) {
    const connId = selectedCounselorByBadge[badge.id];
    const conn = activeConnections.find((c) => c.id === connId);
    if (!conn) return;

    setSavingBadgeId(badge.id);
    setStatusMsg(null);
    try {
      const existingIds: string[] = Array.isArray(conn.assignedBadgeIds)
        ? conn.assignedBadgeIds
        : [];
      const updatedIds = Array.from(new Set([...existingIds, badge.id]));

      await setDoc(
        doc(db, 'counselorConnections', conn.id),
        {
          assignedBadgeIds: updatedIds,
          badgeId: badge.id,
          badgeName: badge.name,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      await setDoc(
        doc(db, 'users', scoutUid, 'badges', badge.id),
        {
          badgeId: badge.id,
          badgeName: badge.name,
          counselorUid: conn.counselorUid,
          counselorName: conn.counselorName || 'Merit Badge Counselor',
          counselorConnectionId: conn.id,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});

      await addDoc(collection(db, 'notifications'), {
        recipientUid: conn.counselorUid,
        type: 'badge_assigned',
        title: 'Scout Assigned Merit Badge',
        message: (scoutName || 'A Scout') + ' added you as their Merit Badge Counselor for ' + badge.name + '.',
        read: false,
        createdAt: serverTimestamp(),
      });

      setStatusMsg('Added ' + (conn.counselorName || 'Counselor') + ' to ' + badge.name + '.');
    } catch (err: any) {
      setStatusMsg(err?.message || 'Unable to assign counselor to badge.');
    } finally {
      setSavingBadgeId(null);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-5">
      <div>
        <h2 className="text-base font-bold text-slate-900">My Linked Merit Badge Counselors</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Once you accept a Counselor&apos;s request in your Inbox, assign them to any merit badge you have started.
        </p>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {statusMsg}
        </div>
      )}

      {activeConnections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 p-6 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-800">No linked Counselors yet</p>
          <p className="text-xs text-slate-500">
            Share your Scouting America Member ID and name with your Counselor, then approve their request in your Inbox.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {activeConnections.map((c) => (
              <div key={c.id} className="rounded-xl border border-slate-200 p-4">
                <div className="text-sm font-bold text-slate-900">
                  {c.counselorName || 'Merit Badge Counselor'}
                </div>
                {c.counselorMemberId && (
                  <div className="mt-0.5 text-xs text-slate-500">
                    Member ID #{c.counselorMemberId}
                  </div>
                )}
                {Array.isArray(c.assignedBadgeIds) && c.assignedBadgeIds.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {c.assignedBadgeIds.map((bId: string) => {
                      const bName =
                        RESOLVED_BADGE_OPTIONS.find((b) => b.id === bId)?.name || bId;
                      return (
                        <span
                          key={bId}
                          className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700"
                        >
                          {bName}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Assign a Counselor to a Started Merit Badge
            </h3>
            {startedBadges.length === 0 ? (
              <p className="text-xs text-slate-500">
                Start any merit badge workbook first, then return here or open the badge workbook to link your Counselor.
              </p>
            ) : (
              <div className="space-y-2.5">
                {startedBadges.map((badge) => {
                  const currentConn = activeConnections.find(
                    (c) =>
                      Array.isArray(c.assignedBadgeIds) &&
                      c.assignedBadgeIds.includes(badge.id)
                  );
                  return (
                    <div
                      key={badge.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5"
                    >
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{badge.name}</div>
                        <div className="text-xs text-slate-500">
                          {currentConn
                            ? ('Linked Counselor: ' + currentConn.counselorName)
                            : 'No Counselor assigned yet'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          value={selectedCounselorByBadge[badge.id] || currentConn?.id || ''}
                          onChange={(e) =>
                            setSelectedCounselorByBadge((prev) => ({
                              ...prev,
                              [badge.id]: e.target.value,
                            }))
                          }
                          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                        >
                          <option value="">Select linked counselor...</option>
                          {activeConnections.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.counselorName || c.counselorEmail || 'Counselor'}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={
                            savingBadgeId === badge.id ||
                            !(selectedCounselorByBadge[badge.id] || currentConn?.id)
                          }
                          onClick={() => void handleAssignCounselor(badge)}
                          className="rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          {savingBadgeId === badge.id ? 'Saving...' : 'Add to Badge'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export function CounselorPage() {
  const { isAdmin: isAdminHook } = useIsAdmin();
  const [user, setUser] = useState<User | null>(() => getAuth().currentUser);
  const [profile, setProfile] = useState<Partial<ScoutProfile> | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(getAuth(), (u) => setUser(u));
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user?.uid) {
      setProfile(null);
      return;
    }
    const unsub = onSnapshot(doc(db, 'users', user.uid), (snap) => {
      setProfile(snap.exists() ? (snap.data() as Partial<ScoutProfile>) : null);
    });
    return () => unsub();
  }, [user?.uid]);

  const isAdminUser = Boolean(
    profile?.role === 'admin' ||
    (profile as any)?.isAdmin === true ||
    auth.currentUser?.email?.toLowerCase() === 'admin@mb-buddy.web.app'
  );
  const [adminRoleView, setAdminRoleView] = useState<'counselor' | 'parent' | 'other'>('counselor');
  const effectivePageRole: 'counselor' | 'parent' | 'other' | 'scout' = isAdminUser ? adminRoleView : ((profile?.role as any) || 'scout');
  const isCounselorRole = isAdminUser || (profile?.role === 'counselor');

  // Add Scout form state
  const [memberIdInput, setMemberIdInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [quickFirstName, setQuickFirstName] = useState('');
  const [quickLastName, setQuickLastName] = useState('');
  const [quickMemberId, setQuickMemberId] = useState('');
  const [savingCredentials, setSavingCredentials] = useState(false);

  useEffect(() => {
    if (profile) {
      setQuickFirstName((profile.firstName ?? '').trim());
      setQuickLastName((profile.lastName ?? '').trim());
      setQuickMemberId((profile.memberId ?? '').trim());
    }
  }, [profile]);

  const hasFullName = Boolean(
    (profile?.firstName ?? '').trim() && (profile?.lastName ?? '').trim()
  );
  const hasMemberId = Boolean((profile?.memberId ?? '').trim());
const hasRequiredCounselorCredentials = hasFullName && hasMemberId;

  const handleSaveCounselorCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetUid = auth.currentUser?.uid || profile?.uid;
    if (!targetUid) return;
    if (!quickFirstName.trim() || !quickLastName.trim()) {
      setError('Please enter both your First Name and Last Name.');
      return;
    }
    if (!quickMemberId.trim()) {
      setError('Please enter your Scouting America Member ID.');
      return;
    }
    setSavingCredentials(true);
    setError('');
    try {
      await updateDoc(doc(db, 'users', targetUid), {
        firstName: quickFirstName.trim(),
        lastName: quickLastName.trim(),
        memberId: quickMemberId.trim(),
        updatedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      setError(err?.message || 'Failed to save counselor details.');
    } finally {
      setSavingCredentials(false);
    }
  };
  const [firstNameInput, setFirstNameInput] = useState('');
  const [lastNameInput, setLastNameInput] = useState('');
  const [submittingAdd, setSubmittingAdd] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);

  // Connections list
  const [connections, setConnections] = useState<CounselorConnection[]>([]);
  const [loadingConnections, setLoadingConnections] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Two-Deep Second Adult form per connection
  const [activeCoAdultConnId, setActiveCoAdultConnId] = useState<string | null>(null);
  const [coAdultName, setCoAdultName] = useState('');
  const [coAdultEmail, setCoAdultEmail] = useState('');
  const [coAdultRole, setCoAdultRole] = useState(CO_ADULT_ROLE_OPTIONS[0]);
  const [savingCoAdult, setSavingCoAdult] = useState(false);
  const [coAdultError, setCoAdultError] = useState<string | null>(null);

  // Scout Progress Modal state
  const [inspectingConnection, setInspectingConnection] = useState<CounselorConnection | null>(null);
  const [loadingProgress, setLoadingProgress] = useState(false);
  const [scoutDetailProfile, setScoutDetailProfile] = useState<Partial<ScoutProfile> | null>(null);
  const [scoutBadges, setScoutBadges] = useState<ScoutBadgeProgressSummary[]>([]);
  const [selectedBadgeId, setSelectedBadgeId] = useState<string | null>(null);

  // Delete Confirmation Modal state
  const [confirmDeleteModal, setConfirmDeleteModal] = useState<
    | { type: 'connection'; conn: CounselorConnection }
    | {
        type: 'coAdult';
        conn: CounselorConnection;
        adultName: string;
        adultEmail: string;
        adultRole: string;
      }
    | null
  >(null);
  const [deletingConfirmed, setDeletingConfirmed] = useState(false);

  async function handleConfirmDelete() {
    if (!confirmDeleteModal) return;
    setDeletingConfirmed(true);
    try {
      if (confirmDeleteModal.type === 'connection') {
        await removeConnection(confirmDeleteModal.conn.id);
      } else {
        await removeCopiedAdultFromConnection({
          connection: confirmDeleteModal.conn,
          adultEmail: confirmDeleteModal.adultEmail,
        });
      }
      setConfirmDeleteModal(null);
    } finally {
      setDeletingConfirmed(false);
    }
  }

  useEffect(() => {
    if (!user?.uid) return;
    setLoadingConnections(true);
    const unsub = subscribeUserConnections(user.uid, user.email, (items) => {
      setConnections(items);
      setLoadingConnections(false);
    });
    return () => unsub();
  }, [user?.uid, user?.email]);

  const counselorName = useMemo(() => {
    return (
      [profile?.firstName, profile?.lastName].filter(Boolean).join(' ').trim() ||
      user?.displayName ||
      user?.email ||
      'Merit Badge Counselor'
    );
  }, [profile?.firstName, profile?.lastName, user?.displayName, user?.email]);

  // Separate connections where current user is the Counselor vs Scout/Copied Adult
  const myCounselorConnections = useMemo(
    () => connections.filter((c) => c.counselorUid === user?.uid),
    [connections, user?.uid]
  );

  const sharedOrScoutConnections = useMemo(
    () => connections.filter((c) => c.counselorUid !== user?.uid),
    [connections, user?.uid]
  );

  const filteredCounselorConnections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return myCounselorConnections;
    return myCounselorConnections.filter((c) => {
      const visibleName = c.status === 'active' && c.scoutName ? c.scoutName : 'Pending Scout';
      return (
        visibleName.toLowerCase().includes(q) ||
        (c.scoutMemberId || '').toLowerCase().includes(q) ||
        (c.coAdults || []).some(
          (a) => a.name.toLowerCase().includes(q) || a.email.toLowerCase().includes(q)
        )
      );
    });
  }, [myCounselorConnections, searchQuery]);

  async function handleAddScout(e: React.FormEvent) {
    e.preventDefault();
    if (!user?.uid) return;
    setAddError(null);
    setAddSuccess(null);

    const cleanMemberId = memberIdInput.trim();
    const cleanFirstName = firstNameInput.trim();
    if (!cleanMemberId || !cleanFirstName) {
      setAddError('Please enter both the Scout’s Scouting America Member ID and First Name.');
      return;
    }

    setSubmittingAdd(true);

    try {
      await connectOrRequestScout({
        counselorUid: user.uid,
        counselorName,
        counselorEmail: user.email || '',
        counselorMemberId: profile?.memberId,
        memberId: cleanMemberId,
        firstName: cleanFirstName,
        lastName: lastNameInput.trim(),
      });

      setAddSuccess(
        `Connection request sent for Member ID #${cleanMemberId}. They can approve it from their Inbox.`
      );

      setMemberIdInput('');
      setFirstNameInput('');
      setLastNameInput('');
    } catch (err: any) {
      setAddError(
        err?.message ||
          'No Scout account matched that Member ID and name. Please verify both with the Scout.'
      );
    } finally {
      setSubmittingAdd(false);
    }
  }

  async function handleAddCoAdult(e: React.FormEvent, conn: CounselorConnection) {
    e.preventDefault();
    if (!user?.uid) return;
    setCoAdultError(null);
    setSavingCoAdult(true);

    try {
      await addCopiedAdultToConnection({
        connection: conn,
        adultName: coAdultName,
        adultEmail: coAdultEmail,
        roleLabel: coAdultRole,
        addedByUid: user.uid,
        addedByName: counselorName,
      });
      setCoAdultName('');
      setCoAdultEmail('');
      setCoAdultRole(CO_ADULT_ROLE_OPTIONS[0]);
      setActiveCoAdultConnId(null);
    } catch (err: any) {
      setCoAdultError(err?.message || 'Failed to copy second adult onto thread.');
    } finally {
      setSavingCoAdult(false);
    }
  }

  async function openScoutProgressModal(conn: CounselorConnection) {
    setInspectingConnection(conn);
    setLoadingProgress(true);
    setScoutDetailProfile(null);
    setScoutBadges([]);
    setSelectedBadgeId(null);

    try {
      const details = await fetchScoutProgressDetails(conn.scoutUid);
      setScoutDetailProfile(details.profile);
      setScoutBadges(details.badges);
      if (details.badges.length > 0) {
        setSelectedBadgeId(details.badges[0].badgeId);
      }
    } finally {
      setLoadingProgress(false);
    }
  }

  const activeInspectedBadge = useMemo(
    () => scoutBadges.find((b) => b.badgeId === selectedBadgeId) || scoutBadges[0] || null,
    [scoutBadges, selectedBadgeId]
  );

  const normalizedRole = String((profile as any)?.role || '').toLowerCase();
  
  

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      {/* Header & Two-Deep Policy Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>Two-Deep Leadership & Counselor Workspace</span>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              {effectivePageRole === 'counselor'
                ? 'Merit Badge Counselor Dashboard'
                : effectivePageRole === 'parent'
                ? 'Parent & Guardian Oversight'
                : effectivePageRole === 'other'
                ? 'Unit & Adult Leader Oversight'
                : 'My Counselors & Two-Deep Connections'}
            </h1>
            {isAdminUser && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-medium text-slate-500">Viewing as:</span>
                {(['counselor', 'parent', 'other'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setAdminRoleView(r)}
                    className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                      adminRoleView === r
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {r === 'counselor' ? 'Counselor' : r === 'parent' ? 'Parent' : 'Adult Leader'}
                  </button>
                ))}
              </div>
            )}
            <p className="mt-1.5 text-sm text-slate-600">
              {effectivePageRole === 'counselor'
                ? 'Select the merit badges you counsel, connect with Scouts via Scouting America Member ID, and copy a Parent or Unit Leader for Two-Deep Leadership.'
                : effectivePageRole === 'parent'
                ? 'Link your child using their Scouting America Member ID and monitor their merit badge threads under Two-Deep Leadership.'
                : 'View merit badge workbooks where a Scout or Merit Badge Counselor has added you as a Two-Deep adult participant.'}
            </p>
          </div>
        </div>

        {effectivePageRole === 'counselor' && (
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <span className="font-semibold">Two-Deep Leadership Requirement:</span> Counselors can view connected Scout workbooks immediately, but{' '}
              <span className="font-semibold">commenting and replying on a Scout’s work remains locked</span> until at least one other adult (Parent/Guardian, Scoutmaster, Committee Chair, etc.) is copied onto the thread so they can view it anytime.
            </div>
          </div>
        )}
      </div>

      {/* Scout Section */}
      {effectivePageRole === 'scout' && user?.uid && (
        <ScoutLinkedCounselorsSection scoutUid={user.uid} scoutName={counselorName} />
      )}

      {/* Parent / Guardian Section */}
      {effectivePageRole === 'parent' && user?.uid && (
        <ParentDashboardSection
          parentUid={user.uid}
          parentName={counselorName}
          parentEmail={user.email || ''}
          parentMemberId={profile?.memberId}
        />
      )}

      {/* Adult Leader / Other Adult Section */}
      {effectivePageRole === 'other' && user?.uid && (
        <AdultLeaderDashboardSection
          leaderUid={user.uid}
          leaderName={counselorName}
          leaderEmail={user.email || ''}
        />
      )}

      {/* Merit Badges I Teach (Counselors Only, with clean gap above) */}
      {effectivePageRole === 'counselor' && user?.uid && (
        <div className="mt-2">
          <CounselorBadgesSelector
            uid={user.uid}
            badgeOptions={RESOLVED_BADGE_OPTIONS}
          />
        </div>
      )}

      {/* Add a Scout Form (Shown for Counselors or any user managing Scouts) */}
      {effectivePageRole === 'counselor' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-900">Add a Scout</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Enter the Scout’s <span className="font-semibold text-slate-700">Scouting America Member ID</span> and{' '}
            <span className="font-semibold text-slate-700">First Name</span> (plus Last Name if set on their profile) to send a connection request.
          </p>

          {!hasRequiredCounselorCredentials && (
        <div className="mt-4 mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">
            Required Before Sending Scout Requests
          </p>
          <p className="mt-1 text-xs text-amber-800">
            Merit Badge Counselors must enter their full name (first and last name) and Scouting America Member ID before sending a request to a Scout.
          </p>
          {error && (
            <p className="mt-2 text-xs font-medium text-rose-700">{error}</p>
          )}
          <form onSubmit={handleSaveCounselorCredentials} className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <input
              type="text"
              required
              value={quickFirstName}
              onChange={(e) => setQuickFirstName(e.target.value)}
              placeholder="First Name *"
              className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
            <input
              type="text"
              required
              value={quickLastName}
              onChange={(e) => setQuickLastName(e.target.value)}
              placeholder="Last Name *"
              className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
            <input
              type="text"
              required
              value={quickMemberId}
              onChange={(e) => setQuickMemberId(e.target.value)}
              placeholder="Scouting America Member ID *"
              className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
            <div className="sm:col-span-3 flex justify-end">
              <button
                type="submit"
                disabled={savingCredentials || !hasRequiredCounselorCredentials}
                className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {savingCredentials ? 'Saving...' : 'Save Name & Member ID'}
              </button>
            </div>
          </form>
        </div>
      )}
      <form onSubmit={handleAddScout} className="mt-4 space-y-4">
            {addError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                {addError}
              </div>
            )}
            {addSuccess && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
                {addSuccess}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Scouting America Member ID *
                </label>
                <input
                  type="text"
                  value={memberIdInput}
                  onChange={(e) => setMemberIdInput(e.target.value)}
                  placeholder="e.g., 137482910"
                  required
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Scout First Name <span className="font-normal text-slate-400">*</span>
                </label>
                <input
                  type="text"
                  value={firstNameInput}
                  onChange={(e) => setFirstNameInput(e.target.value)}
                  placeholder="Required"
                  required
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Scout Last Name <span className="font-normal text-slate-400">(required if set on profile)</span>
                </label>
                <input
                  type="text"
                  value={lastNameInput}
                  onChange={(e) => setLastNameInput(e.target.value)}
                  placeholder="Optional"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>
            </div>

            <div className="flex items-center justify-end pt-1">
              <button
                type="submit"
                disabled={submittingAdd}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-800 disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                <span>{submittingAdd ? 'Sending...' : 'Send Connection Request'}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Counselor's Managed Scouts Roster */}
      {effectivePageRole === 'counselor' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-emerald-700" />
              <h2 className="text-lg font-bold text-slate-900">
                My Scouts ({myCounselorConnections.length})
              </h2>
            </div>

            {myCounselorConnections.length > 0 && (
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Scout, Member ID, or adult..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>
            )}
          </div>

          {loadingConnections ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading your Scouts...
            </div>
          ) : filteredCounselorConnections.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <Users className="mx-auto h-8 w-8 text-slate-400" />
              <h3 className="mt-2 text-sm font-semibold text-slate-900">No Scouts connected yet</h3>
              <p className="mt-1 text-xs text-slate-500">
                Use the form above with a Scout’s Scouting America Member ID to connect immediately or send a request.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredCounselorConnections.map((conn) => {
                const isTwoDeepReady =
                  Boolean(conn.twoDeepVerified) || (conn.coAdults && conn.coAdults.length > 0);
                const isPending = conn.status === 'pending';

                return (
                  <div
                    key={conn.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition-all"
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900">
                            {conn.status === 'active' && conn.scoutName ? conn.scoutName : 'Pending Scout'}
                          </h3>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
                            ID #{conn.scoutMemberId}
                          </span>
                          {isPending ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
                              <Clock className="h-3 w-3" />
                              Pending Scout Approval
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
                              <CheckCircle2 className="h-3 w-3" />
                              Connected
                            </span>
                          )}
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {isTwoDeepReady ? (
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                              Two-Deep Active • Commenting Enabled
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                              <Lock className="h-3.5 w-3.5 text-amber-600" />
                              Two-Deep Required • Copy a 2nd Adult to Unlock Comments
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {!isPending && (
                          <button
                            type="button"
                            onClick={() => openScoutProgressModal(conn)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            <Award className="h-3.5 w-3.5" />
                            <span>View Progress</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setCoAdultError(null);
                            setActiveCoAdultConnId(
                              activeCoAdultConnId === conn.id ? null : conn.id
                            );
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <UserPlus className="h-3.5 w-3.5 text-emerald-700" />
                          <span>Copy 2nd Adult</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setConfirmDeleteModal({ type: 'connection', conn })}
                          title="Remove connection"
                          className="rounded-xl border border-slate-200 p-2 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Copied Adults (Two-Deep Roster) */}
                    <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                      <div className="text-xs font-semibold text-slate-700">
                        Copied Adults on Thread (Anytime View Access)
                      </div>

                      {conn.coAdults && conn.coAdults.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {conn.coAdults.map((adult) => (
                            <div
                              key={adult.email}
                              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                            >
                              <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                              <div>
                                <span className="font-semibold text-slate-900">{adult.name}</span>{' '}
                                <span className="text-slate-500">({adult.roleLabel})</span>
                                <div className="text-[11px] text-slate-400">{adult.email}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDeleteModal({
                                    type: 'coAdult',
                                    conn,
                                    adultName: adult.name,
                                    adultEmail: adult.email,
                                    adultRole: adult.roleLabel,
                                  })
                                }
                                title="Remove copied adult"
                                className="ml-1 rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-1 text-xs text-slate-500">
                          No second adult copied yet. Click <span className="font-semibold">Copy 2nd Adult</span> above to copy a Parent, Scoutmaster, Committee Chair, or Advancement Chair onto this thread.
                        </p>
                      )}

                      {/* Inline Add Copied Adult Form */}
                      {activeCoAdultConnId === conn.id && (
                        <form
                          onSubmit={(e) => handleAddCoAdult(e, conn)}
                          className="mt-3 space-y-3 border-t border-slate-200 pt-3"
                        >
                          {coAdultError && (
                            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                              {coAdultError}
                            </div>
                          )}

                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">
                                Adult Full Name *
                              </label>
                              <input
                                type="text"
                                value={coAdultName}
                                onChange={(e) => setCoAdultName(e.target.value)}
                                placeholder="e.g., Sarah Miller"
                                required
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">
                                Adult Email Address *
                              </label>
                              <input
                                type="email"
                                value={coAdultEmail}
                                onChange={(e) => setCoAdultEmail(e.target.value)}
                                placeholder="parent@example.com"
                                required
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">
                                Leadership / Guardian Role *
                              </label>
                              <select
                                value={coAdultRole}
                                onChange={(e) => setCoAdultRole(e.target.value)}
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                              >
                                {CO_ADULT_ROLE_OPTIONS.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveCoAdultConnId(null)}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={savingCoAdult}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                            >
                              <Mail className="h-3.5 w-3.5" />
                              <span>{savingCoAdult ? 'Copying...' : 'Copy Adult & Unlock Comments'}</span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Threads Where Current User is the Scout or a Copied Parent / Leader */}
      {sharedOrScoutConnections.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            {isCounselorRole ? 'Threads Where I Am Copied / Scout' : 'My Counselor & Two-Deep Threads'}
          </h2>
          <div className="space-y-3">
            {sharedOrScoutConnections.map((conn) => {
              const isScoutHere = conn.scoutUid === user?.uid;
              return (
                <div
                  key={conn.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-slate-900">
                        {isScoutHere
                          ? `Counselor: ${conn.counselorName}`
                          : `Scout: ${conn.status === 'active' && conn.scoutName ? conn.scoutName : 'Pending Scout'} • Counselor: ${conn.counselorName}`}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          conn.status === 'pending'
                            ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                            : 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                        }`}
                      >
                        {conn.status === 'pending' ? 'Approval Needed' : 'Active Two-Deep Thread'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Copied adults:{' '}
                      {conn.coAdults && conn.coAdults.length > 0
                        ? conn.coAdults.map((a) => `${a.name} (${a.roleLabel})`).join(', ')
                        : 'None copied yet'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(isAdminUser || isScoutHere ) && conn.status === 'pending' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => respondToConnectionRequest({ connection: conn, accept: true })}
                          className="rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          Accept Request
                        </button>
                        <button
                          type="button"
                          onClick={() => respondToConnectionRequest({ connection: conn, accept: false })}
                          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Decline
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openScoutProgressModal(conn)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>View Workbook Progress</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Scout Progress & Workbook Responses Modal */}
      {inspectingConnection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {inspectingConnection.scoutName} — Merit Badge Progress
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Member ID #{inspectingConnection.scoutMemberId}
                  {scoutDetailProfile?.troopNumber ? ` • Troop ${scoutDetailProfile.troopNumber}` : ''}
                  {scoutDetailProfile?.council ? ` • ${scoutDetailProfile.council}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectingConnection(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {loadingProgress ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  Loading Scout’s merit badge workbooks...
                </div>
              ) : scoutBadges.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-sm text-slate-500">
                  This Scout has not started any Merit Badge workbooks yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                  {/* Badge List */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Started Badges ({scoutBadges.length})
                    </div>
                    {scoutBadges.map((b) => {
                      const active = activeInspectedBadge?.badgeId === b.badgeId;
                      
return (
                        <button
                          key={b.badgeId}
                          type="button"
                          onClick={() => setSelectedBadgeId(b.badgeId)}
                          className={`w-full rounded-xl border p-3 text-left transition-all ${
                            active
                              ? 'border-emerald-600 bg-emerald-50/80 ring-1 ring-emerald-600'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="text-sm font-semibold text-slate-900">{b.badgeTitle}</div>
                          <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
                            <span>
                              {b.completedCount} / {b.totalCount} reqs
                            </span>
                            <span className="font-semibold text-emerald-700">{b.percentComplete}%</span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-emerald-600"
                              style={{ width: `${b.percentComplete}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Badge Requirement Responses */}
                  <div className="space-y-3 md:col-span-2">
                    {activeInspectedBadge && (
                      <>
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <h4 className="text-base font-bold text-slate-900">
                            {activeInspectedBadge.badgeTitle} Workbook
                          </h4>
                          <span className="rounded-full bg-emerald-50 px-3 py-0.5 text-xs font-semibold text-emerald-800">
                            {activeInspectedBadge.percentComplete}% Complete
                          </span>
                        </div>

                        {activeInspectedBadge.responses.length === 0 ? (
                          <p className="py-6 text-xs text-slate-500">
                            No requirement responses recorded yet for this badge.
                          </p>
                        ) : (
                          <div className="space-y-3">
                            {activeInspectedBadge.responses.map((resp) => (
                              <div
                                key={resp.requirementId}
                                className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-slate-800">
                                    Requirement {resp.label}
                                  </span>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                      resp.completed
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-slate-200 text-slate-700'
                                    }`}
                                  >
                                    {resp.completed ? 'Completed' : 'In Progress'}
                                  </span>
                                </div>
                                <p className="mt-1.5 whitespace-pre-wrap text-xs text-slate-700">
                                  {resp.answer.trim() || (
                                    <span className="italic text-slate-400">No written answer yet.</span>
                                  )}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-bold text-slate-900">
                {confirmDeleteModal.type === 'connection'
                  ? 'Remove Scout Connection?'
                  : 'Remove Copied Adult?'}
              </h3>
              <button
                type="button"
                disabled={deletingConfirmed}
                onClick={() => setConfirmDeleteModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-sm text-slate-600">
              {confirmDeleteModal.type === 'connection' ? (
                <>
                  Are you sure you want to remove{' '}
                  <span className="font-semibold text-slate-900">
                    {confirmDeleteModal.conn.status === 'active' && confirmDeleteModal.conn.scoutName
                      ? confirmDeleteModal.conn.scoutName
                      : 'Pending Scout'}
                  </span>{' '}
                  (ID #{confirmDeleteModal.conn.scoutMemberId})? Reconnecting later will require sending a new connection request.
                </>
              ) : (
                <>
                  Are you sure you want to remove{' '}
                  <span className="font-semibold text-slate-900">
                    {confirmDeleteModal.adultName}
                  </span>{' '}
                  ({confirmDeleteModal.adultEmail}) from this thread? Commenting will remain locked unless another adult is copied onto the thread.
                </>
              )}
            </p>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingConfirmed}
                onClick={() => setConfirmDeleteModal(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingConfirmed}
                onClick={() => void handleConfirmDelete()}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deletingConfirmed ? 'Removing...' : 'Confirm Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default CounselorPage;
