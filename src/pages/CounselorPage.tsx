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
import { Link, useNavigate } from 'react-router-dom';
import { Award, CheckCircle2, Clock, FileText, Lock, Mail, Plus, Search, ShieldAlert, ShieldCheck, Trash2, UserCheck, UserPlus, Users, X } from 'lucide-react';
import { getAuth, onAuthStateChanged, type User } from 'firebase/auth';
import { doc, onSnapshot, updateDoc, addDoc, collection, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { addCopiedAdultToConnection, CO_ADULT_ROLE_OPTIONS, connectOrRequestScout, ensureCounselorAccessGrant, fetchScoutProgressDetails, removeConnection, removeCopiedAdultFromConnection, requestAddBadgesToExistingConnection, requestCounselorFromScout, respondToConnectionRequest, subscribeUserConnections, type ScoutBadgeProgressSummary } from '../services/counselorService';
import type { CounselorConnection, ScoutProfile } from '../types/user';

function getConnectionBadgeIds(conn: any): string[] {
  const ids = new Set<string>();
  if (Array.isArray(conn?.assignedBadgeIds)) {
    conn.assignedBadgeIds.forEach((id: string) => id && ids.add(String(id)));
  }
  if (Array.isArray(conn?.badgeIds)) {
    conn.badgeIds.forEach((id: string) => id && ids.add(String(id)));
  }
  if (typeof conn?.badgeId === 'string' && conn.badgeId.trim()) {
    ids.add(conn.badgeId.trim());
  }
  return Array.from(ids);
}

function resolveBadgeNameFromCatalog(badgeId: string): string {
  const found = RESOLVED_BADGE_OPTIONS.find((b) => b.id === badgeId);
  if (found) return found.name;
  return badgeId.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function ScoutLinkedCounselorsSection({
  scoutUid,
  scoutName,
  scoutEmail,
  scoutMemberId,
}: {
  scoutUid: string;
  scoutName: string;
  scoutEmail?: string;
  scoutMemberId?: string;
}) {
  const [activeConnections, setActiveConnections] = useState<any[]>([]);
  const [startedBadges, setStartedBadges] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedCounselorByBadge, setSelectedCounselorByBadge] = useState<Record<string, string>>({});
  const [changingBadgeId, setChangingBadgeId] = useState<string | null>(null);
  const [savingBadgeId, setSavingBadgeId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Request a Counselor form state
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [reqCounselorName, setReqCounselorName] = useState('');
  const [reqCounselorIdOrEmail, setReqCounselorIdOrEmail] = useState('');
  const [reqBadgeIds, setReqBadgeIds] = useState<string[]>([]);
  const [reqBadgeSearch, setReqBadgeSearch] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);

  // Inline Manage Badges editor per connected Counselor card
  const [editingConnId, setEditingConnId] = useState<string | null>(null);
  const [editingBadgeIds, setEditingBadgeIds] = useState<string[]>([]);
  const [editingBadgeSearch, setEditingBadgeSearch] = useState('');
  const [savingConnBadges, setSavingConnBadges] = useState(false);

  useEffect(() => {
    if (!scoutUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'counselorConnections'), where('scoutUid', '==', scoutUid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) }))
          .filter((c) => (c.status === 'active' || c.status === 'connected') && c.counselorUid);
        setActiveConnections(list);
      }
    );
    return () => unsub();
  }, [scoutUid]);

  useEffect(() => {
    if (!scoutUid) return;
    const badgeMapBySource: Record<'enrollments' | 'badges' | 'progress', Array<{ id: string; name: string }>> = {
      enrollments: [],
      badges: [],
      progress: [],
    };

    const syncMerged = () => {
      const merged = new Map<string, { id: string; name: string }>();
      [...badgeMapBySource.enrollments, ...badgeMapBySource.badges, ...badgeMapBySource.progress].forEach((item) => {
        if (!merged.has(item.id)) {
          merged.set(item.id, item);
        }
      });
      setStartedBadges(Array.from(merged.values()));
    };

    const unsubEnrollments = onSnapshot(
      collection(db, 'users', scoutUid, 'enrollments'),
      (snap) => {
        badgeMapBySource.enrollments = snap.docs.map((d) => {
          const data = d.data() as any;
          const bId = String(data.badgeId || data.slug || d.id);
          const catalogMatch = RESOLVED_BADGE_OPTIONS.find((b) => b.id === bId);
          return {
            id: bId,
            name: data.badgeName || data.name || data.title || catalogMatch?.name || resolveBadgeNameFromCatalog(bId),
          };
        });
        syncMerged();
      },
      () => {}
    );

    const unsubSub = onSnapshot(
      collection(db, 'users', scoutUid, 'badges'),
      (snap) => {
        badgeMapBySource.badges = snap.docs.map((d) => {
          const data = d.data() as any;
          const bId = String(data.badgeId || d.id);
          const catalogMatch = RESOLVED_BADGE_OPTIONS.find((b) => b.id === bId);
          return {
            id: bId,
            name: data.badgeName || data.name || catalogMatch?.name || resolveBadgeNameFromCatalog(bId),
          };
        });
        syncMerged();
      },
      () => {}
    );

    const unsubRoot = onSnapshot(
      query(collection(db, 'userBadgeProgress'), where('uid', '==', scoutUid)),
      (snap) => {
        badgeMapBySource.progress = snap.docs.map((d) => {
          const data = d.data() as any;
          const bId = String(data.badgeId || d.id);
          const catalogMatch = RESOLVED_BADGE_OPTIONS.find((b) => b.id === bId);
          return {
            id: bId,
            name: data.badgeName || data.name || catalogMatch?.name || resolveBadgeNameFromCatalog(bId),
          };
        });
        syncMerged();
      },
      () => {}
    );

    return () => {
      unsubEnrollments();
      unsubSub();
      unsubRoot();
    };
  }, [scoutUid]);

  const orderedScoutBadgeOptions = useMemo(() => {
    const startedIds = new Set(startedBadges.map((b) => b.id));
    const startedOpts = startedBadges.map((b) => ({
      id: b.id,
      name: b.name,
      started: true,
    }));
    const restOpts = RESOLVED_BADGE_OPTIONS.filter((b) => !startedIds.has(b.id)).map((b) => ({
      id: b.id,
      name: b.name,
      started: false,
    }));
    return [...startedOpts, ...restOpts];
  }, [startedBadges]);

  const filteredReqBadges = useMemo(() => {
    const q = reqBadgeSearch.trim().toLowerCase();
    if (!q) return orderedScoutBadgeOptions.slice(0, 40);
    return orderedScoutBadgeOptions.filter((b) => b.name.toLowerCase().includes(q));
  }, [orderedScoutBadgeOptions, reqBadgeSearch]);

  const filteredEditBadges = useMemo(() => {
    const q = editingBadgeSearch.trim().toLowerCase();
    if (!q) return orderedScoutBadgeOptions.slice(0, 40);
    return orderedScoutBadgeOptions.filter((b) => b.name.toLowerCase().includes(q));
  }, [orderedScoutBadgeOptions, editingBadgeSearch]);

  async function handleRequestCounselor(e: React.FormEvent) {
    e.preventDefault();
    setReqError(null);
    setStatusMsg(null);
    if (!reqCounselorName.trim() || !reqCounselorIdOrEmail.trim()) {
      setReqError('Please enter the Counselor’s Name and their Member ID or Email.');
      return;
    }
    setSubmittingReq(true);
    try {
      const badgeNames = reqBadgeIds.map(resolveBadgeNameFromCatalog);
      const res = await requestCounselorFromScout({
        scoutUid,
        scoutName,
        scoutEmail: scoutEmail || '',
        scoutMemberId,
        counselorNameInput: reqCounselorName.trim(),
        counselorIdentifier: reqCounselorIdOrEmail.trim(),
        badgeIds: reqBadgeIds,
        badgeNames,
      });
      const badgeNote = badgeNames.length > 0 ? ` for ${badgeNames.join(', ')}` : '';
      setStatusMsg(`Connection request sent to ${res.counselorName}${badgeNote}. They can approve it from their Inbox.`);
      setReqCounselorName('');
      setReqCounselorIdOrEmail('');
      setReqBadgeIds([]);
      setReqBadgeSearch('');
      setShowRequestForm(false);
    } catch (err: any) {
      setReqError(err?.message || 'Unable to send connection request.');
    } finally {
      setSubmittingReq(false);
    }
  }

  async function handleUnlinkBadgeFromConnection(conn: any, badgeId: string) {
    setSavingBadgeId(badgeId);
    setStatusMsg(null);
    try {
      const prevIds = getConnectionBadgeIds(conn);
      const nextIds = prevIds.filter((id) => id !== badgeId);
      const nextNames = nextIds.map(resolveBadgeNameFromCatalog);

      await setDoc(
        doc(db, 'counselorConnections', conn.id),
        {
          assignedBadgeIds: nextIds,
          assignedBadgeNames: nextNames,
          badgeIds: nextIds,
          badgeNames: nextNames,
          ...(nextIds[0] ? { badgeId: nextIds[0], badgeName: nextNames[0] } : { badgeId: null, badgeName: null }),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      await setDoc(
        doc(db, 'users', scoutUid, 'badges', badgeId),
        {
          counselorUid: null,
          counselorName: null,
          counselorConnectionId: null,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});

      setChangingBadgeId(null);
      setStatusMsg(`Unlinked ${conn.counselorName || 'Counselor'} from ${resolveBadgeNameFromCatalog(badgeId)}.`);
    } catch (err: any) {
      setStatusMsg(err?.message || 'Unable to unlink counselor from badge.');
    } finally {
      setSavingBadgeId(null);
    }
  }

  async function handleSaveConnectionBadges(conn: any) {
    setSavingConnBadges(true);
    setStatusMsg(null);
    try {
      const prevIds = getConnectionBadgeIds(conn);
      const nextIds = Array.from(new Set(editingBadgeIds));
      const nextNames = nextIds.map(resolveBadgeNameFromCatalog);

      await setDoc(
        doc(db, 'counselorConnections', conn.id),
        {
          assignedBadgeIds: nextIds,
          assignedBadgeNames: nextNames,
          badgeIds: nextIds,
          badgeNames: nextNames,
          ...(nextIds[0] ? { badgeId: nextIds[0], badgeName: nextNames[0] } : { badgeId: null, badgeName: null }),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      const addedIds = nextIds.filter((id) => !prevIds.includes(id));
      const removedIds = prevIds.filter((id) => !nextIds.includes(id));

      await Promise.all(
        nextIds.map((bId) =>
          setDoc(
            doc(db, 'users', scoutUid, 'badges', bId),
            {
              badgeId: bId,
              badgeName: resolveBadgeNameFromCatalog(bId),
              counselorUid: conn.counselorUid,
              counselorName: conn.counselorName || 'Merit Badge Counselor',
              counselorConnectionId: conn.id,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          ).catch(() => {})
        )
      );

      await Promise.all(
        removedIds.map((bId) =>
          setDoc(
            doc(db, 'users', scoutUid, 'badges', bId),
            {
              counselorUid: null,
              counselorName: null,
              counselorConnectionId: null,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          ).catch(() => {})
        )
      );

      if (addedIds.length > 0 && conn.counselorUid) {
        const addedNames = addedIds.map(resolveBadgeNameFromCatalog);
        const firstAddedId = addedIds[0];
        await addDoc(collection(db, 'notifications'), {
          recipientUid: conn.counselorUid,
          type: 'badge_assigned',
          title: 'Scout Updated Merit Badges',
          message: `${scoutName || 'A Scout'} linked you as their Merit Badge Counselor for ${addedNames.join(', ')}.`,
          badgeId: firstAddedId,
          badgeName: addedNames[0] || firstAddedId,
          scoutUid,
          counselorUid: conn.counselorUid,
          targetUrl: `/counselor/scout/${scoutUid}/badge/${firstAddedId}`,
          read: false,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }

      setStatusMsg(`Updated merit badges for ${conn.counselorName || 'Counselor'}.`);
      setEditingConnId(null);
      setEditingBadgeSearch('');
    } catch (err: any) {
      setStatusMsg(err?.message || 'Unable to save merit badges.');
    } finally {
      setSavingConnBadges(false);
    }
  }

  async function handleAssignCounselor(badge: { id: string; name: string }, previousConn?: any) {
    const connId = selectedCounselorByBadge[badge.id];
    const conn = activeConnections.find((c) => c.id === connId);
    if (!conn || conn.id === previousConn?.id) return;

    setSavingBadgeId(badge.id);
    setStatusMsg(null);
    try {
      if (previousConn && previousConn.id !== conn.id) {
        const prevIds = getConnectionBadgeIds(previousConn).filter((id) => id !== badge.id);
        const prevNames = prevIds.map(resolveBadgeNameFromCatalog);
        await setDoc(
          doc(db, 'counselorConnections', previousConn.id),
          {
            assignedBadgeIds: prevIds,
            assignedBadgeNames: prevNames,
            badgeIds: prevIds,
            badgeNames: prevNames,
            ...(prevIds[0] ? { badgeId: prevIds[0], badgeName: prevNames[0] } : { badgeId: null, badgeName: null }),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});
      }

      const existingIds = getConnectionBadgeIds(conn);
      const updatedIds = Array.from(new Set([...existingIds, badge.id]));
      const updatedNames = updatedIds.map(resolveBadgeNameFromCatalog);

      await setDoc(
        doc(db, 'counselorConnections', conn.id),
        {
          assignedBadgeIds: updatedIds,
          assignedBadgeNames: updatedNames,
          badgeIds: updatedIds,
          badgeNames: updatedNames,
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
        badgeId: badge.id,
        badgeName: badge.name,
        scoutUid,
        counselorUid: conn.counselorUid,
        targetUrl: `/counselor/scout/${scoutUid}/badge/${badge.id}`,
        read: false,
        createdAt: serverTimestamp(),
      });

      setChangingBadgeId(null);
      setStatusMsg('Assigned ' + (conn.counselorName || 'Counselor') + ' to ' + badge.name + '.');
    } catch (err: any) {
      setStatusMsg(err?.message || 'Unable to assign counselor to badge.');
    } finally {
      setSavingBadgeId(null);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">My Merit Badge Counselors</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Request a Merit Badge Counselor or manage which merit badges each connected Counselor is working on with you.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setReqError(null);
            setShowRequestForm((prev) => !prev);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
        >
          <UserPlus className="h-3.5 w-3.5" />
          <span>{showRequestForm ? 'Close Form' : 'Request a New Counselor'}</span>
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {statusMsg}
        </div>
      )}

      {showRequestForm && (
        <form
          onSubmit={handleRequestCounselor}
          className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3.5"
        >
          <div className="text-sm font-bold text-slate-900">Request a Merit Badge Counselor</div>
          <p className="text-xs text-slate-600">
            Enter your Counselor&apos;s name and Member ID (or email) and select the merit badge(s) you want to work on together.
          </p>
          {reqError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {reqError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Counselor Name *</label>
              <input
                type="text"
                required
                value={reqCounselorName}
                onChange={(e) => setReqCounselorName(e.target.value)}
                placeholder="e.g., Jordan Lee"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Counselor Member ID or Email *
              </label>
              <input
                type="text"
                required
                value={reqCounselorIdOrEmail}
                onChange={(e) => setReqCounselorIdOrEmail(e.target.value)}
                placeholder="Member ID or counselor@example.com"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Merit Badge(s) for This Request
            </label>
            {reqBadgeIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {reqBadgeIds.map((bId) => (
                  <span
                    key={bId}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800"
                  >
                    {resolveBadgeNameFromCatalog(bId)}
                    <button
                      type="button"
                      onClick={() => setReqBadgeIds((prev) => prev.filter((id) => id !== bId))}
                      className="hover:text-emerald-950"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <input
              type="text"
              value={reqBadgeSearch}
              onChange={(e) => setReqBadgeSearch(e.target.value)}
              placeholder="Search merit badges..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
            <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
              {filteredReqBadges.map((b) => {
                const checked = reqBadgeIds.includes(b.id);
                return (
                  <label
                    key={b.id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setReqBadgeIds((prev) =>
                          prev.includes(b.id) ? prev.filter((id) => id !== b.id) : [...prev, b.id]
                        )
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                    />
                    <span className="truncate text-slate-800">{b.name}</span>
                    {b.started && (
                      <span className="ml-auto shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                        Started
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowRequestForm(false)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingReq}
              className="rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {submittingReq ? 'Sending...' : 'Send Request'}
            </button>
          </div>
        </form>
      )}

      {activeConnections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 p-6 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-800">No linked Counselors yet</p>
          <p className="text-xs text-slate-500">
            Click <span className="font-semibold text-slate-700">Request a New Counselor</span> above, or share your Scouting America Member ID and name with your Counselor and approve their request in your Inbox.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {activeConnections.map((c) => {
              const linkedIds = getConnectionBadgeIds(c);
              const isEditing = editingConnId === c.id;
              const isTwoDeepReady =
                Boolean(c.twoDeepVerified) || (Array.isArray(c.coAdults) && c.coAdults.length > 0);
              return (
                <div key={c.id} className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {c.counselorName || 'Merit Badge Counselor'}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        {c.counselorMemberId && (
                          <span className="text-xs text-slate-500">
                            Member ID #{c.counselorMemberId}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            isTwoDeepReady
                              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                              : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                          }`}
                        >
                          {isTwoDeepReady ? (
                            <>
                              <ShieldCheck className="h-3 w-3" />
                              Two-Deep Active
                            </>
                          ) : (
                            <>
                              <Lock className="h-3 w-3" />
                              Waiting for 2nd Adult
                            </>
                          )}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditing) {
                          setEditingConnId(null);
                          setEditingBadgeSearch('');
                        } else {
                          setEditingConnId(c.id);
                          setEditingBadgeIds(linkedIds);
                          setEditingBadgeSearch('');
                        }
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {isEditing ? 'Close' : 'Manage Badges'}
                    </button>
                  </div>

                  {linkedIds.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {linkedIds.map((bId: string) => {
                        const bName = resolveBadgeNameFromCatalog(bId);
                        return (
                          <span
                            key={bId}
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-50 pl-2.5 pr-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/70"
                          >
                            <Link
                              to={`/badges/${bId}`}
                              className="hover:underline"
                            >
                              {bName}
                            </Link>
                            <button
                              type="button"
                              disabled={savingBadgeId === bId}
                              onClick={() => void handleUnlinkBadgeFromConnection(c, bId)}
                              aria-label={`Unlink ${bName}`}
                              title={`Unlink ${bName}`}
                              className="rounded-full p-0.5 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-900 disabled:opacity-50"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">No merit badges linked yet.</p>
                  )}

                  {isEditing && (
                    <div className="border-t border-slate-100 pt-2.5 space-y-2">
                      <input
                        type="text"
                        value={editingBadgeSearch}
                        onChange={(e) => setEditingBadgeSearch(e.target.value)}
                        placeholder="Search merit badges to link..."
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                      />
                      <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/50 p-1.5 space-y-1">
                        {filteredEditBadges.map((b) => {
                          const checked = editingBadgeIds.includes(b.id);
                          return (
                            <label
                              key={b.id}
                              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-xs hover:bg-white"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setEditingBadgeIds((prev) =>
                                    prev.includes(b.id)
                                      ? prev.filter((id) => id !== b.id)
                                      : [...prev, b.id]
                                  )
                                }
                                className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                              />
                              <span className="truncate text-slate-800">{b.name}</span>
                              {b.started && (
                                <span className="ml-auto shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                  Started
                                </span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingConnId(null);
                            setEditingBadgeSearch('');
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingConnBadges}
                          onClick={() => void handleSaveConnectionBadges(c)}
                          className="rounded-lg bg-emerald-700 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          {savingConnBadges ? 'Saving...' : 'Save Badges'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              My Started Merit Badges
            </h3>
            {startedBadges.length === 0 ? (
              <p className="text-xs text-slate-500">
                Start any merit badge workbook first, then return here or open the badge workbook to link your Counselor.
              </p>
            ) : (
              <div className="space-y-2.5">
                {startedBadges.map((badge) => {
                  const currentConn = activeConnections.find((c) =>
                    getConnectionBadgeIds(c).includes(badge.id)
                  );
                  const isChanging = changingBadgeId === badge.id;
                  const selectedConnId = selectedCounselorByBadge[badge.id] ?? '';
                  return (
                    <div
                      key={badge.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5"
                    >
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{badge.name}</div>
                        <div className="text-xs text-slate-500">
                          {currentConn
                            ? `Assigned to: ${currentConn.counselorName || 'Merit Badge Counselor'}`
                            : 'No Counselor assigned yet'}
                        </div>
                      </div>
                      {currentConn && !isChanging ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/badges/${badge.id}`}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            <span>Open Workbook →</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCounselorByBadge((prev) => ({
                                ...prev,
                                [badge.id]: currentConn.id,
                              }));
                              setChangingBadgeId(badge.id);
                            }}
                            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Change / Unlink
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={selectedConnId}
                            onChange={(e) =>
                              setSelectedCounselorByBadge((prev) => ({
                                ...prev,
                                [badge.id]: e.target.value,
                              }))
                            }
                            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                          >
                            <option value="">Select connected counselor...</option>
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
                              !selectedConnId ||
                              selectedConnId === currentConn?.id
                            }
                            onClick={() => void handleAssignCounselor(badge, currentConn)}
                            className="rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                          >
                            {savingBadgeId === badge.id ? 'Saving...' : 'Assign Counselor'}
                          </button>
                          {currentConn && (
                            <>
                              <button
                                type="button"
                                disabled={savingBadgeId === badge.id}
                                onClick={() => void handleUnlinkBadgeFromConnection(currentConn, badge.id)}
                                className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                              >
                                Unlink
                              </button>
                              <button
                                type="button"
                                onClick={() => setChangingBadgeId(null)}
                                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                              >
                                Cancel
                              </button>
                            </>
                          )}
                        </div>
                      )}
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
  const navigate = useNavigate();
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
  const [selectedRequestBadgeIds, setSelectedRequestBadgeIds] = useState<string[]>([]);
  const [requestBadgeSearch, setRequestBadgeSearch] = useState('');
  const [showAllRequestBadges, setShowAllRequestBadges] = useState(false);
  const [submittingAdd, setSubmittingAdd] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);

  const counselorTaughtBadgeOptions = useMemo(() => {
    const raw = Array.isArray(profile?.taughtBadges) ? profile.taughtBadges : [];
    return raw
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      .map((id) => ({
        id,
        name: resolveBadgeNameFromCatalog(id),
      }));
  }, [profile?.taughtBadges]);

  const filteredCatalogRequestBadges = useMemo(() => {
    const q = requestBadgeSearch.trim().toLowerCase();
    if (!q) return RESOLVED_BADGE_OPTIONS.slice(0, 45);
    return RESOLVED_BADGE_OPTIONS.filter((b) => b.name.toLowerCase().includes(q));
  }, [requestBadgeSearch]);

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

  // Add Merit Badges to Existing Scout Connection state
  const [activeAddBadgesConnId, setActiveAddBadgesConnId] = useState<string | null>(null);
  const [addBadgeSelectionIds, setAddBadgeSelectionIds] = useState<string[]>([]);
  const [addBadgeSearch, setAddBadgeSearch] = useState('');
  const [savingAddBadges, setSavingAddBadges] = useState(false);
  const [addBadgesFeedback, setAddBadgesFeedback] = useState<{ connId: string; type: 'ok' | 'err'; text: string } | null>(null);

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
        await removeConnection(
          confirmDeleteModal.conn.id,
          confirmDeleteModal.conn.scoutUid,
          confirmDeleteModal.conn.counselorUid
        );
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

  // Ensure authorizedCounselors access grant exists for every active Scout connection
  useEffect(() => {
    myCounselorConnections.forEach((conn) => {
      if (conn.status === 'active') {
        void ensureCounselorAccessGrant(conn);
      }
    });
  }, [myCounselorConnections]);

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

  async function handleRequestAdditionalBadges(conn: CounselorConnection) {
    if (!user?.uid) return;
    const existing = new Set(getConnectionBadgeIds(conn));
    const newIds = addBadgeSelectionIds.filter((id) => !existing.has(id));
    if (newIds.length === 0) {
      setAddBadgesFeedback({ connId: conn.id, type: 'err', text: 'Select at least one new merit badge to request.' });
      return;
    }
    setSavingAddBadges(true);
    setAddBadgesFeedback(null);
    try {
      const newNames = newIds.map(resolveBadgeNameFromCatalog);
      await requestAddBadgesToExistingConnection({
        connectionId: conn.id,
        counselorUid: user.uid,
        counselorName,
        counselorEmail: user.email || '',
        counselorMemberId: profile?.memberId,
        scoutUid: conn.scoutUid,
        scoutMemberId: conn.scoutMemberId,
        badgeIds: newIds,
        badgeNames: newNames,
      });
      setAddBadgesFeedback({
        connId: conn.id,
        type: 'ok',
        text: `Requested to add ${newNames.join(', ')}. The Scout can approve from their Inbox.`,
      });
      setAddBadgeSelectionIds([]);
      setAddBadgeSearch('');
      setActiveAddBadgesConnId(null);
    } catch (err: any) {
      setAddBadgesFeedback({ connId: conn.id, type: 'err', text: err?.message || 'Unable to send badge request.' });
    } finally {
      setSavingAddBadges(false);
    }
  }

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
      const badgeIds = selectedRequestBadgeIds;
      const badgeNames = badgeIds.map(resolveBadgeNameFromCatalog);
      const res = await connectOrRequestScout({
        counselorUid: user.uid,
        counselorName,
        counselorEmail: user.email || '',
        counselorMemberId: profile?.memberId,
        memberId: cleanMemberId,
        firstName: cleanFirstName,
        lastName: lastNameInput.trim(),
        badgeIds,
        badgeNames,
      });

      if (res.addedToExisting) {
        setAddSuccess(
          `Request sent to add ${badgeNames.join(', ')} to your existing connection with Member ID #${cleanMemberId}. They can approve it from their Inbox.`
        );
      } else {
        setAddSuccess(
          `Connection request sent for Member ID #${cleanMemberId}. They can approve it from their Inbox.`
        );
      }

      setMemberIdInput('');
      setFirstNameInput('');
      setLastNameInput('');
      setSelectedRequestBadgeIds([]);
      setRequestBadgeSearch('');
      setShowAllRequestBadges(false);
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
        <ScoutLinkedCounselorsSection
          scoutUid={user.uid}
          scoutName={counselorName}
          scoutEmail={user.email || ''}
          scoutMemberId={profile?.memberId}
        />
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
            initialSelectedBadges={profile?.taughtBadges || []}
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

            {/* Merit Badge(s) for This Request */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-800">
                    Merit Badge(s) for This Connection
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Choose which merit badge(s) you will counsel for this Scout. They will see these on the Inbox approval card.
                  </p>
                </div>
                {counselorTaughtBadgeOptions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAllRequestBadges((prev) => !prev)}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                  >
                    {showAllRequestBadges ? 'Show my registered badges only' : 'Browse all merit badges'}
                  </button>
                )}
              </div>

              {selectedRequestBadgeIds.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedRequestBadgeIds.map((bId) => (
                    <span
                      key={bId}
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800"
                    >
                      {resolveBadgeNameFromCatalog(bId)}
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedRequestBadgeIds((prev) => prev.filter((id) => id !== bId))
                        }
                        className="hover:text-emerald-950"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {counselorTaughtBadgeOptions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {counselorTaughtBadgeOptions.map((b) => {
                    const active = selectedRequestBadgeIds.includes(b.id);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() =>
                          setSelectedRequestBadgeIds((prev) =>
                            prev.includes(b.id) ? prev.filter((id) => id !== b.id) : [...prev, b.id]
                          )
                        }
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                          active
                            ? 'bg-emerald-700 text-white'
                            : 'border border-slate-200 bg-white text-slate-700 hover:border-emerald-400 hover:bg-emerald-50'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {b.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {(counselorTaughtBadgeOptions.length === 0 || showAllRequestBadges) && (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={requestBadgeSearch}
                    onChange={(e) => setRequestBadgeSearch(e.target.value)}
                    placeholder="Search all merit badges..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                  />
                  <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {filteredCatalogRequestBadges.map((b) => {
                      const checked = selectedRequestBadgeIds.includes(b.id);
                      return (
                        <label
                          key={b.id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedRequestBadgeIds((prev) =>
                                prev.includes(b.id)
                                  ? prev.filter((id) => id !== b.id)
                                  : [...prev, b.id]
                              )
                            }
                            className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                          />
                          <span className="truncate text-slate-800">{b.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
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
                          {!isPending && conn.scoutName ? (
                            <Link
                              to={
                                getConnectionBadgeIds(conn)[0]
                                  ? `/counselor/scout/${conn.scoutUid}/badge/${getConnectionBadgeIds(conn)[0]}`
                                  : `/counselor/scout/${conn.scoutUid}`
                              }
                              className="text-base font-bold text-slate-900 hover:text-emerald-700 hover:underline"
                            >
                              {conn.scoutName}
                            </Link>
                          ) : (
                            <h3 className="text-base font-bold text-slate-900">
                              Pending Scout
                            </h3>
                          )}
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

                        {(() => {
                          const connBadgeIds = getConnectionBadgeIds(conn);
                          if (connBadgeIds.length === 0) return null;
                          return (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-semibold text-slate-500">Merit Badges:</span>
                              {connBadgeIds.map((bId) =>
                                !isPending ? (
                                  <Link
                                    key={bId}
                                    to={`/counselor/scout/${conn.scoutUid}/badge/${bId}`}
                                    className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/70 hover:bg-emerald-100 transition"
                                  >
                                    <Award className="h-3 w-3" />
                                    {resolveBadgeNameFromCatalog(bId)}
                                  </Link>
                                ) : (
                                  <span
                                    key={bId}
                                    className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/70"
                                  >
                                    <Award className="h-3 w-3" />
                                    {resolveBadgeNameFromCatalog(bId)}
                                  </span>
                                )
                              )}
                            </div>
                          );
                        })()}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {!isPending && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                const firstLinked = getConnectionBadgeIds(conn)[0];
                                navigate(
                                  firstLinked
                                    ? `/counselor/scout/${conn.scoutUid}/badge/${firstLinked}`
                                    : `/counselor/scout/${conn.scoutUid}`
                                );
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                            >
                              <Award className="h-3.5 w-3.5" />
                              <span>View Progress</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAddBadgesFeedback(null);
                                setAddBadgeSelectionIds([]);
                                setAddBadgeSearch('');
                                setActiveAddBadgesConnId(
                                  activeAddBadgesConnId === conn.id ? null : conn.id
                                );
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Add Badges</span>
                            </button>
                          </>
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

                    {addBadgesFeedback?.connId === conn.id && (
                      <div
                        className={`mt-3 rounded-xl border px-3.5 py-2 text-xs font-medium ${
                          addBadgesFeedback.type === 'ok'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-red-200 bg-red-50 text-red-700'
                        }`}
                      >
                        {addBadgesFeedback.text}
                      </div>
                    )}

                    {activeAddBadgesConnId === conn.id && !isPending && (() => {
                      const alreadyLinked = new Set(getConnectionBadgeIds(conn));
                      const q = addBadgeSearch.trim().toLowerCase();
                      const candidateBadges = RESOLVED_BADGE_OPTIONS.filter(
                        (b) => !alreadyLinked.has(b.id) && (!q || b.name.toLowerCase().includes(q))
                      ).slice(0, 40);
                      return (
                        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2.5">
                          <div className="text-xs font-bold text-slate-900">
                            Request Additional Merit Badge(s) for {conn.scoutName || 'Scout'}
                          </div>
                          {counselorTaughtBadgeOptions.filter((b) => !alreadyLinked.has(b.id)).length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {counselorTaughtBadgeOptions
                                .filter((b) => !alreadyLinked.has(b.id))
                                .map((b) => {
                                  const selected = addBadgeSelectionIds.includes(b.id);
                                  return (
                                    <button
                                      key={b.id}
                                      type="button"
                                      onClick={() =>
                                        setAddBadgeSelectionIds((prev) =>
                                          prev.includes(b.id)
                                            ? prev.filter((id) => id !== b.id)
                                            : [...prev, b.id]
                                        )
                                      }
                                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                                        selected
                                          ? 'bg-emerald-700 text-white'
                                          : 'border border-slate-200 bg-white text-slate-700 hover:border-emerald-400'
                                      }`}
                                    >
                                      {selected ? '✓ ' : '+ '}
                                      {b.name}
                                    </button>
                                  );
                                })}
                            </div>
                          )}
                          <input
                            type="text"
                            value={addBadgeSearch}
                            onChange={(e) => setAddBadgeSearch(e.target.value)}
                            placeholder="Search all merit badges to add..."
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                          />
                          <div className="max-h-32 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
                            {candidateBadges.map((b) => (
                              <label
                                key={b.id}
                                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-slate-50"
                              >
                                <input
                                  type="checkbox"
                                  checked={addBadgeSelectionIds.includes(b.id)}
                                  onChange={() =>
                                    setAddBadgeSelectionIds((prev) =>
                                      prev.includes(b.id)
                                        ? prev.filter((id) => id !== b.id)
                                        : [...prev, b.id]
                                    )
                                  }
                                  className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-700"
                                />
                                <span className="truncate text-slate-800">{b.name}</span>
                              </label>
                            ))}
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveAddBadgesConnId(null)}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={savingAddBadges || addBadgeSelectionIds.length === 0}
                              onClick={() => void handleRequestAdditionalBadges(conn)}
                              className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                            >
                              {savingAddBadges ? 'Sending...' : 'Request to Add Badge(s)'}
                            </button>
                          </div>
                        </div>
                      );
                    })()}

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
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {isCounselorRole
                ? 'Threads Where I Am Copied / Scout'
                : 'Two-Deep Leadership & Copied Adults'}
            </h2>
            {!isCounselorRole && (
              <p className="mt-0.5 text-xs text-slate-500">
                Scouting America Two-Deep Leadership requires at least one parent, guardian, or unit leader to be copied on Counselor threads before comments are unlocked.
              </p>
            )}
          </div>
          <div className="space-y-3">
            {sharedOrScoutConnections.map((conn) => {
              const isScoutHere = conn.scoutUid === user?.uid;
              const isTwoDeepReady =
                Boolean(conn.twoDeepVerified) || (conn.coAdults && conn.coAdults.length > 0);
              return (
                <div
                  key={conn.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-bold text-slate-900">
                          {isScoutHere
                            ? `Counselor: ${conn.counselorName}`
                            : `Scout: ${conn.status === 'active' && conn.scoutName ? conn.scoutName : 'Pending Scout'} • Counselor: ${conn.counselorName}`}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            conn.status === 'pending'
                              ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                              : isTwoDeepReady
                              ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                              : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                          }`}
                        >
                          {conn.status === 'pending'
                            ? 'Approval Needed'
                            : isTwoDeepReady
                            ? 'Two-Deep Active'
                            : 'Waiting for 2nd Adult'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Copied Parent / Leaders:{' '}
                        {conn.coAdults && conn.coAdults.length > 0
                          ? conn.coAdults.map((a) => `${a.name} (${a.roleLabel})`).join(', ')
                          : 'None copied yet'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {(isAdminUser || isScoutHere) && conn.status === 'pending' ? (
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
                      ) : isScoutHere ? (
                        <button
                          type="button"
                          onClick={() => {
                            setCoAdultError(null);
                            setActiveCoAdultConnId(
                              activeCoAdultConnId === conn.id ? null : conn.id
                            );
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          <span>
                            {activeCoAdultConnId === conn.id
                              ? 'Close Form'
                              : 'Add / Copy a Parent or Leader'}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => navigate(`/counselor/scout/${conn.scoutUid}`)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>View Workbook Progress</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isScoutHere && activeCoAdultConnId === conn.id && (
                    <form
                      onSubmit={(e) => handleAddCoAdult(e, conn)}
                      className="space-y-3 border-t border-slate-100 pt-3"
                    >
                      {coAdultError && (
                        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                          {coAdultError}
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">
                            Parent or Leader Full Name *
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
                            Email Address *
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
                            Role *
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
                          <span>{savingCoAdult ? 'Adding...' : 'Copy Adult onto Thread'}</span>
                        </button>
                      </div>
                    </form>
                  )}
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
