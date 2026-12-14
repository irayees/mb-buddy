import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Award,
  Bell,
  Check,
  CheckCheck,
  Inbox as InboxIcon,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { auth, db } from '../firebase/config';

interface ConnectionRequestDoc {
  id: string;
  type?: string;
  fromUid: string;
  fromName?: string;
  fromEmail?: string;
  fromMemberId?: string;
  toUid: string;
  scoutUid?: string;
  scoutMemberId?: string;
  counselorUid?: string;
  counselorName?: string;
  connectionId?: string;
  badgeId?: string;
  badgeName?: string;
  badgeIds?: string[];
  badgeNames?: string[];
  status: 'pending' | 'active' | 'declined';
  createdAt?: any;
}

interface NotificationDoc {
  id: string;
  recipientUid: string;
  type?: string;
  title: string;
  message: string;
  read: boolean;
  createdAt?: any;
}

function toMillis(ts: any): number {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts === 'string') return Date.parse(ts) || 0;
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

function getRequestedBadges(req: ConnectionRequestDoc): Array<{ id: string; name: string }> {
  const ids = Array.isArray(req.badgeIds)
    ? req.badgeIds.filter(Boolean)
    : req.badgeId
    ? [req.badgeId]
    : [];
  const names = Array.isArray(req.badgeNames)
    ? req.badgeNames.filter(Boolean)
    : req.badgeName
    ? [req.badgeName]
    : [];
  return ids.map((id, idx) => ({
    id,
    name: names[idx] || id.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
  }));
}

export function InboxPage() {
  const [uid, setUid] = useState<string | null>(auth.currentUser?.uid ?? null);
  const [userEmail, setUserEmail] = useState<string>(auth.currentUser?.email ?? '');
  const [requests, setRequests] = useState<ConnectionRequestDoc[]>([]);
  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);
  const [loadingReqs, setLoadingReqs] = useState(true);
  const [loadingNotifs, setLoadingNotifs] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUid(u?.uid ?? null);
      setUserEmail(u?.email ?? '');
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!uid) {
      setRequests([]);
      setNotifications([]);
      setLoadingReqs(false);
      setLoadingNotifs(false);
      return;
    }

    const reqQuery = query(
      collection(db, 'connectionRequests'),
      where('toUid', '==', uid)
    );
    const unsubReqs = onSnapshot(
      reqQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) } as ConnectionRequestDoc))
          .filter((r) => r.status === 'pending')
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setRequests(list);
        setLoadingReqs(false);
      },
      () => setLoadingReqs(false)
    );

    const notifQuery = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', uid)
    );
    const unsubNotifs = onSnapshot(
      notifQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) } as NotificationDoc))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setNotifications(list);
        setLoadingNotifs(false);
      },
      () => setLoadingNotifs(false)
    );

    return () => {
      unsubReqs();
      unsubNotifs();
    };
  }, [uid]);

  async function handleAcceptRequest(req: ConnectionRequestDoc) {
    if (!uid) return;
    setBusyId(req.id);
    setFeedback(null);

    try {
      const meSnap = await getDoc(doc(db, 'users', uid));
      const meData = meSnap.exists() ? (meSnap.data() as any) : {};
      const myFullName =
        [meData.firstName, meData.lastName].filter(Boolean).join(' ').trim() ||
        userEmail ||
        'Member';
      const myMemberId = String(meData.memberId || req.scoutMemberId || '').trim();
      const requestedBadges = getRequestedBadges(req);
      const requestedBadgeIds = requestedBadges.map((b) => b.id);
      const requestedBadgeNames = requestedBadges.map((b) => b.name);

      await updateDoc(doc(db, 'connectionRequests', req.id), {
        status: 'active',
        respondedAt: serverTimestamp(),
      });

      if (req.type === 'parent_link') {
        const parentEmail = (req.fromEmail || '').trim().toLowerCase();
        const connId = 'parent_' + req.fromUid + '_' + uid;
        await setDoc(
          doc(db, 'counselorConnections', connId),
          {
            type: 'parent_link',
            parentUid: req.fromUid,
            parentName: req.fromName || parentEmail || 'Parent / Guardian',
            parentEmail,
            coAdultEmails: parentEmail ? [parentEmail] : [],
            scoutUid: uid,
            scoutName: myFullName,
            scoutMemberId: myMemberId,
            status: 'active',
            updatedAt: serverTimestamp(),
            createdAt: serverTimestamp(),
          },
          { merge: true }
        );
      } else if (req.type === 'scout_counselor_request' || req.type === 'counselor_badge_link') {
        // Counselor accepting a Scout-initiated request
        const deterministicId = uid + '_' + req.fromUid;
        const targetConnId = req.connectionId || deterministicId;
        const existingSnap = await getDoc(doc(db, 'counselorConnections', targetConnId));
        const existingData = existingSnap.exists() ? (existingSnap.data() as any) : {};
        const mergedIds = Array.from(
          new Set([
            ...(Array.isArray(existingData.assignedBadgeIds) ? existingData.assignedBadgeIds : []),
            ...(Array.isArray(existingData.badgeIds) ? existingData.badgeIds : []),
            ...requestedBadgeIds,
          ])
        );
        const mergedNames = Array.from(
          new Set([
            ...(Array.isArray(existingData.assignedBadgeNames) ? existingData.assignedBadgeNames : []),
            ...(Array.isArray(existingData.badgeNames) ? existingData.badgeNames : []),
            ...requestedBadgeNames,
          ])
        );

        const connectionPayload = {
          counselorUid: uid,
          counselorName: myFullName,
          counselorEmail: userEmail.trim().toLowerCase(),
          counselorMemberId: myMemberId,
          scoutUid: req.fromUid,
          scoutName: req.fromName || 'Scout',
          scoutMemberId: req.fromMemberId || req.scoutMemberId || '',
          badgeIds: mergedIds,
          badgeNames: mergedNames,
          assignedBadgeIds: mergedIds,
          assignedBadgeNames: mergedNames,
          status: 'active',
          updatedAt: serverTimestamp(),
        };

        await setDoc(doc(db, 'counselorConnections', targetConnId), connectionPayload, {
          merge: true,
        });

        if (targetConnId !== deterministicId) {
          await setDoc(doc(db, 'counselorConnections', deterministicId), connectionPayload, {
            merge: true,
          }).catch(() => {});
        }

        // Grant deterministic counselor workbook access on the Scout's account
        await setDoc(
          doc(db, 'users', req.fromUid, 'authorizedCounselors', uid),
          {
            active: true,
            connectionId: targetConnId,
            counselorUid: uid,
            scoutUid: req.fromUid,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});
      } else {
        // Scout accepting a Counselor-initiated request or adding badges to an existing connection
        const deterministicId = req.fromUid + '_' + uid;
        const targetConnId = req.connectionId || deterministicId;
        const existingSnap = await getDoc(doc(db, 'counselorConnections', targetConnId));
        const existingData = existingSnap.exists() ? (existingSnap.data() as any) : {};
        const mergedIds = Array.from(
          new Set([
            ...(Array.isArray(existingData.assignedBadgeIds) ? existingData.assignedBadgeIds : []),
            ...(Array.isArray(existingData.badgeIds) ? existingData.badgeIds : []),
            ...requestedBadgeIds,
          ])
        );
        const mergedNames = Array.from(
          new Set([
            ...(Array.isArray(existingData.assignedBadgeNames) ? existingData.assignedBadgeNames : []),
            ...(Array.isArray(existingData.badgeNames) ? existingData.badgeNames : []),
            ...requestedBadgeNames,
          ])
        );

        const connectionPayload = {
          counselorUid: req.fromUid,
          counselorName: req.fromName || req.fromEmail || 'Merit Badge Counselor',
          counselorEmail: (req.fromEmail || '').trim().toLowerCase(),
          counselorMemberId: req.fromMemberId || '',
          scoutUid: uid,
          scoutName: myFullName,
          scoutMemberId: myMemberId,
          badgeIds: mergedIds,
          badgeNames: mergedNames,
          assignedBadgeIds: mergedIds,
          assignedBadgeNames: mergedNames,
          status: 'active',
          updatedAt: serverTimestamp(),
        };

        await setDoc(doc(db, 'counselorConnections', targetConnId), connectionPayload, {
          merge: true,
        });

        if (targetConnId !== deterministicId) {
          await setDoc(doc(db, 'counselorConnections', deterministicId), connectionPayload, {
            merge: true,
          }).catch(() => {});
        }

        // Grant deterministic counselor workbook access on the Scout's account
        await setDoc(
          doc(db, 'users', uid, 'authorizedCounselors', req.fromUid),
          {
            active: true,
            connectionId: targetConnId,
            counselorUid: req.fromUid,
            scoutUid: uid,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});

        // Automatically link this Counselor to each requested merit badge on the Scout's profile
        for (const badge of requestedBadges) {
          await setDoc(
            doc(db, 'users', uid, 'badges', badge.id),
            {
              badgeId: badge.id,
              badgeName: badge.name,
              counselorUid: req.fromUid,
              counselorName: req.fromName || 'Merit Badge Counselor',
              counselorConnectionId: targetConnId,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          ).catch(() => {});
        }
      }

      const badgeSuffix =
        requestedBadgeNames.length > 0 ? ` (${requestedBadgeNames.join(', ')})` : '';
      await addDoc(collection(db, 'notifications'), {
        recipientUid: req.fromUid,
        type: 'connection_accepted',
        title: 'Connection Request Accepted',
        message: myFullName + ' accepted your connection request' + badgeSuffix + '.',
        read: false,
        createdAt: serverTimestamp(),
      });

      setFeedback('Accepted request from ' + (req.fromName || 'member') + badgeSuffix + '.');
    } catch (err: any) {
      setFeedback(err?.message || 'Could not accept connection request.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeclineRequest(req: ConnectionRequestDoc) {
    if (!uid) return;
    setBusyId(req.id);
    setFeedback(null);

    try {
      await updateDoc(doc(db, 'connectionRequests', req.id), {
        status: 'declined',
        respondedAt: serverTimestamp(),
      });

      if (req.connectionId && req.type !== 'counselor_add_badges') {
        await deleteDoc(doc(db, 'counselorConnections', req.connectionId)).catch(() => {});
      }

      setFeedback('Connection request declined.');
    } catch (err: any) {
      setFeedback(err?.message || 'Could not decline connection request.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkRead(notif: NotificationDoc) {
    if (notif.read) return;
    await updateDoc(doc(db, 'notifications', notif.id), { read: true }).catch(() => {});
  }

  async function handleMarkAllRead() {
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    const batch = writeBatch(db);
    unread.forEach((n) => {
      batch.update(doc(db, 'notifications', n.id), { read: true });
    });
    await batch.commit().catch(() => {});
  }

  const unreadNotifsCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <InboxIcon className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Inbox &amp; Notifications</h1>
              <p className="text-xs text-slate-500">
                Approve Counselor or Parent/Guardian link requests and review Two-Deep updates.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-800">
              {requests.length} Pending {requests.length === 1 ? 'Request' : 'Requests'}
            </span>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">
              {unreadNotifsCount} Unread
            </span>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4">
        <div className="flex items-center gap-2">
          <UserCheck className="h-4 w-4 text-emerald-700" />
          <h2 className="text-base font-bold text-slate-900">
            Connection Requests ({requests.length})
          </h2>
        </div>

        {loadingReqs ? (
          <div className="rounded-xl border border-slate-200 p-6 text-center text-sm text-slate-500">
            Loading requests...
          </div>
        ) : requests.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center text-xs text-slate-500">
            No pending connection requests right now.
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map((req) => {
              const isParent = req.type === 'parent_link';
              const isAddBadges = req.type === 'counselor_add_badges';
              const isScoutInitiated =
                req.type === 'scout_counselor_request' || req.type === 'counselor_badge_link';
              const requestedBadges = getRequestedBadges(req);
              return (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 p-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {req.fromName || req.fromEmail || 'Member'}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                        {isParent ? (
                          <>
                            <Users className="h-3 w-3" /> Parent / Guardian Request
                          </>
                        ) : isAddBadges ? (
                          <>
                            <Award className="h-3 w-3" /> Add Merit Badge Request
                          </>
                        ) : isScoutInitiated ? (
                          <>
                            <Award className="h-3 w-3" /> Scout Connection Request
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="h-3 w-3" /> Merit Badge Counselor Request
                          </>
                        )}
                      </span>
                      {req.fromMemberId && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          Member ID #{req.fromMemberId}
                        </span>
                      )}
                    </div>
                    {req.fromEmail && (
                      <p className="text-xs text-slate-500">{req.fromEmail}</p>
                    )}
                    <p className="text-xs text-slate-600">
                      {isParent
                        ? 'Wants to link as your Parent / Guardian for Two-Deep oversight.'
                        : isAddBadges
                        ? 'Wants to add the merit badge(s) below to your existing Merit Badge Counselor connection.'
                        : isScoutInitiated
                        ? 'Wants to connect with you as their Merit Badge Counselor.'
                        : requestedBadges.length > 0
                        ? 'Wants to connect as your Merit Badge Counselor for the merit badge(s) below. Approving will automatically link them to those badge(s).'
                        : 'Wants to connect as a Merit Badge Counselor. Once accepted, you can assign them to any merit badge you have started.'}
                    </p>
                    {requestedBadges.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] font-semibold text-slate-600">
                          Merit Badge{requestedBadges.length === 1 ? '' : 's'}:
                        </span>
                        {requestedBadges.map((b) => (
                          <span
                            key={b.id}
                            className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800"
                          >
                            <Award className="h-3 w-3 text-emerald-600" />
                            {b.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => void handleDeclineRequest(req)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Decline</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => void handleAcceptRequest(req)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{busyId === req.id ? 'Approving...' : 'Accept'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-900">Notifications</h2>
          </div>
          {unreadNotifsCount > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>Mark all read</span>
            </button>
          )}
        </div>

        {loadingNotifs ? (
          <div className="rounded-xl border border-slate-200 p-6 text-center text-sm text-slate-500">
            Loading notifications...
          </div>
        ) : notifications.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center text-xs text-slate-500">
            No notifications yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {notifications.map((notif) => (
              <button
                key={notif.id}
                type="button"
                onClick={() => void handleMarkRead(notif)}
                className={
                  'flex w-full items-start justify-between gap-3 p-4 text-left transition ' +
                  (notif.read ? 'bg-white hover:bg-slate-50/60' : 'bg-emerald-50/40 hover:bg-emerald-50/70')
                }
              >
                <div>
                  <div className="flex items-center gap-2">
                    {!notif.read && (
                      <span className="h-2 w-2 rounded-full bg-emerald-600" />
                    )}
                    <span className="text-sm font-semibold text-slate-900">
                      {notif.title}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{notif.message}</p>
                </div>
                {!notif.read && (
                  <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                    New
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default InboxPage;
