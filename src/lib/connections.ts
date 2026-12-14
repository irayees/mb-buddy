import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase/config';

export type ConnectionRequestType =
  | 'counselor_badge_link'
  | 'parent_child_link'
  | 'leader_link';

export type ConnectionRequestStatus =
  | 'pending'
  | 'accepted'
  | 'declined'
  | 'cancelled';

export interface ConnectionRequest {
  id: string;
  type: ConnectionRequestType;
  status: ConnectionRequestStatus;
  fromUid: string;
  fromName: string;
  fromEmail?: string;
  fromMemberId?: string;
  fromRole?: string;
  toUid: string;
  toName: string;
  toEmail?: string;
  toMemberId?: string;
  toRole?: string;
  // Merit badge scope (required for counselor_badge_link)
  badgeId?: string;
  badgeName?: string;
  scoutUid?: string;
  scoutName?: string;
  counselorUid?: string;
  counselorName?: string;
  createdAt?: any;
  updatedAt?: any;
}

export type InboxNotificationType =
  | 'workbook_review'
  | 'new_comment'
  | 'request_update';

export interface InboxNotification {
  id: string;
  recipientUid: string;
  type: InboxNotificationType;
  title: string;
  message: string;
  badgeId?: string;
  badgeName?: string;
  scoutUid?: string;
  scoutName?: string;
  senderUid?: string;
  senderName?: string;
  link?: string;
  read: boolean;
  createdAt?: any;
}

function normalize(str?: string | null): string {
  return (str || '').trim().toLowerCase();
}

function fullNameFromUser(u: any): string {
  const combined = [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim();
  return combined || u?.displayName || u?.name || u?.email || 'Member';
}

export async function createInboxNotification(payload: Omit<InboxNotification, 'id' | 'read' | 'createdAt'>) {
  if (!payload.recipientUid) return;
  await addDoc(collection(db, 'notifications'), {
    ...payload,
    read: false,
    createdAt: serverTimestamp(),
  });
}

/**
 * Scout sends a Merit Badge Counselor connection request for a specific merit badge
 * using either (Name + Member ID) or (Name + Email Address).
 */
export async function sendCounselorBadgeRequest(params: {
  scoutUid: string;
  scoutName: string;
  scoutEmail?: string;
  scoutMemberId?: string;
  badgeId: string;
  badgeName: string;
  method: 'memberId' | 'email';
  counselorName: string;
  counselorMemberId?: string;
  counselorEmail?: string;
}) {
  const {
    scoutUid,
    scoutName,
    scoutEmail,
    scoutMemberId,
    badgeId,
    badgeName,
    method,
    counselorName,
    counselorMemberId,
    counselorEmail,
  } = params;

  if (!counselorName.trim()) {
    throw new Error('Please enter the Merit Badge Counselor’s name.');
  }
  if (method === 'memberId' && !(counselorMemberId || '').trim()) {
    throw new Error('Please enter the Merit Badge Counselor’s Scouting America Member ID.');
  }
  if (method === 'email' && !(counselorEmail || '').trim()) {
    throw new Error('Please enter the Merit Badge Counselor’s email address.');
  }

  const targetName = normalize(counselorName);
  const rawMemberId = (counselorMemberId || '').trim();
  const rawEmail = (counselorEmail || '').trim().toLowerCase();

  let matchedUser: any = null;
  try {
    const lookupQ =
      method === 'memberId'
        ? query(collection(db, 'users'), where('memberId', '==', rawMemberId), limit(5))
        : query(collection(db, 'users'), where('email', '==', rawEmail), limit(5));
    const usersSnap = await getDocs(lookupQ);

    usersSnap.forEach((docSnap) => {
      const data = docSnap.data();
      if (docSnap.id === scoutUid || data.isHiddenAdmin === true) return;
      const candidateName = normalize(fullNameFromUser(data));
      const firstOnly = normalize(data.firstName);
      const displayAlt = normalize(data.displayName);
      const nameMatches =
        candidateName === targetName ||
        firstOnly === targetName ||
        displayAlt === targetName ||
        (targetName.length >= 3 && (candidateName.includes(targetName) || targetName.includes(candidateName)));

      if (nameMatches && !matchedUser) {
        matchedUser = { uid: docSnap.id, ...data };
      }
    });
  } catch {
    throw new Error('No Merit Badge Counselor matched those details.');
  }

  if (!matchedUser) {
    throw new Error('No Merit Badge Counselor matched those details.');
  }

  // Prevent duplicate pending or accepted requests for the same Scout + Counselor + Merit Badge
  const existingQ = query(
    collection(db, 'connectionRequests'),
    where('scoutUid', '==', scoutUid),
    where('counselorUid', '==', matchedUser.uid),
    where('badgeId', '==', badgeId)
  );
  const existingSnap = await getDocs(existingQ);
  const activeDup = existingSnap.docs.find((d) =>
    ['pending', 'accepted', 'active'].includes(d.data().status)
  );
  if (activeDup) {
    const st = activeDup.data().status;
    throw new Error(
      st === 'accepted' || st === 'active'
        ? `${fullNameFromUser(matchedUser)} is already linked as your counselor for ${badgeName}.`
        : `A connection request to ${fullNameFromUser(matchedUser)} for ${badgeName} is already pending.`
    );
  }

  const resolvedCounselorName = fullNameFromUser(matchedUser);
  const reqRef = await addDoc(collection(db, 'connectionRequests'), {
    type: 'counselor_badge_link',
    status: 'pending',
    fromUid: scoutUid,
    fromName: scoutName,
    fromEmail: scoutEmail || '',
    fromMemberId: scoutMemberId || '',
    fromRole: 'scout',
    toUid: matchedUser.uid,
    toName: resolvedCounselorName,
    toEmail: matchedUser.email || counselorEmail || '',
    toMemberId: matchedUser.memberId || counselorMemberId || '',
    toRole: matchedUser.role || 'counselor',
    badgeId,
    badgeName,
    badgeIds: [badgeId],
    badgeNames: [badgeName],
    scoutUid,
    scoutName,
    counselorUid: matchedUser.uid,
    counselorName: resolvedCounselorName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await createInboxNotification({
    recipientUid: matchedUser.uid,
    type: 'request_update',
    title: `New Counselor Request: ${badgeName}`,
    message: `${scoutName} requested to connect with you as their Merit Badge Counselor for ${badgeName}.`,
    badgeId,
    badgeName,
    scoutUid,
    scoutName,
    senderUid: scoutUid,
    senderName: scoutName,
    link: '/inbox?tab=requests',
  });

  return reqRef.id;
}

/**
 * Parent / Guardian sends a Link Child request via Child's Scouting America Member ID.
 * Requires acceptance by the Scout.
 */
export async function sendParentLinkRequest(params: {
  parentUid: string;
  parentName: string;
  parentEmail?: string;
  parentMemberId?: string;
  childMemberId: string;
  childNameHint?: string;
}) {
  const { parentUid, parentName, parentEmail, parentMemberId, childMemberId, childNameHint } = params;
  const targetMemberId = normalize(childMemberId);
  if (!targetMemberId) {
    throw new Error('Please enter your child’s Scouting America Member ID.');
  }

  let matchedChild: any = null;
  try {
    const usersSnap = await getDocs(
      query(collection(db, 'users'), where('memberId', '==', childMemberId.trim()), limit(5))
    );
    usersSnap.forEach((docSnap) => {
      if (docSnap.id === parentUid) return;
      const data = docSnap.data();
      if (data.isHiddenAdmin === true) return;
      if (normalize(data.memberId) === targetMemberId) {
        matchedChild = { uid: docSnap.id, ...data };
      }
    });
  } catch {
    throw new Error('No Scout account found with that Scouting America Member ID.');
  }

  if (!matchedChild) {
    throw new Error('No Scout account found with that Scouting America Member ID.');
  }

  const existingQ = query(
    collection(db, 'connectionRequests'),
    where('fromUid', '==', parentUid),
    where('toUid', '==', matchedChild.uid),
    where('type', '==', 'parent_child_link')
  );
  const existingSnap = await getDocs(existingQ);
  const activeDup = existingSnap.docs.find((d) =>
    ['pending', 'accepted'].includes(d.data().status)
  );
  if (activeDup) {
    throw new Error(
      activeDup.data().status === 'accepted'
        ? 'This child is already linked to your Parent account.'
        : 'A parent link request is already pending for this Scout.'
    );
  }

  const resolvedChildName = fullNameFromUser(matchedChild) || childNameHint || 'Scout';
  const reqRef = await addDoc(collection(db, 'connectionRequests'), {
    type: 'parent_child_link',
    status: 'pending',
    fromUid: parentUid,
    fromName: parentName,
    fromEmail: parentEmail || '',
    fromMemberId: parentMemberId || '',
    fromRole: 'parent',
    toUid: matchedChild.uid,
    toName: resolvedChildName,
    toEmail: matchedChild.email || '',
    toMemberId: matchedChild.memberId || childMemberId,
    toRole: matchedChild.role || 'scout',
    scoutUid: matchedChild.uid,
    scoutName: resolvedChildName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await createInboxNotification({
    recipientUid: matchedChild.uid,
    type: 'request_update',
    title: 'New Parent / Guardian Link Request',
    message: `${parentName} requested to link with your account as a Parent / Guardian.`,
    senderUid: parentUid,
    senderName: parentName,
    link: '/inbox?tab=requests',
  });

  return reqRef.id;
}

/**
 * Accept, decline, or cancel a connection request.
 * On acceptance of a counselor_badge_link, grants the counselor access ONLY to that specific merit badge.
 */
export async function respondToConnectionRequest(
  req: ConnectionRequest,
  decision: 'accepted' | 'declined' | 'cancelled'
) {
  const reqRef = doc(db, 'connectionRequests', req.id);
  await updateDoc(reqRef, {
    status: decision,
    updatedAt: serverTimestamp(),
  });

  if (decision === 'accepted') {
    if (req.type === 'counselor_badge_link' && req.scoutUid && req.counselorUid && req.badgeId) {
      // Record badge-scoped counselor link on both profiles for fast lookup
      await updateDoc(doc(db, 'users', req.scoutUid), {
        [`badgeCounselors.${req.badgeId}`]: arrayUnion(req.counselorUid),
        connectedCounselors: arrayUnion(req.counselorUid),
      }).catch(() => {});

      await updateDoc(doc(db, 'users', req.counselorUid), {
        [`approvedScoutBadges.${req.scoutUid}`]: arrayUnion(req.badgeId),
      }).catch(() => {});
    } else if (req.type === 'parent_child_link' && req.fromUid && req.toUid) {
      await updateDoc(doc(db, 'users', req.fromUid), {
        linkedChildren: arrayUnion(req.toUid),
      }).catch(() => {});
      await updateDoc(doc(db, 'users', req.toUid), {
        linkedParents: arrayUnion(req.fromUid),
      }).catch(() => {});
    }
  }

  if (decision === 'accepted' || decision === 'declined') {
    const badgeSuffix = req.badgeName ? ` for ${req.badgeName}` : '';
    await createInboxNotification({
      recipientUid: req.fromUid,
      type: 'request_update',
      title: `Connection Request ${decision === 'accepted' ? 'Accepted' : 'Declined'}`,
      message: `${req.toName} ${decision} your connection request${badgeSuffix}.`,
      badgeId: req.badgeId,
      badgeName: req.badgeName,
      scoutUid: req.scoutUid,
      scoutName: req.scoutName,
      senderUid: req.toUid,
      senderName: req.toName,
      link: req.badgeId ? `/badges/${req.badgeId}` : '/inbox?tab=requests',
    });
  }
}

/**
 * Scout submits workbook updates for counselor review -> creates Inbox notifications
 * for all counselors approved on that specific merit badge.
 */
export async function submitWorkbookForReview(params: {
  scoutUid: string;
  scoutName: string;
  badgeId: string;
  badgeName: string;
  note?: string;
}) {
  const { scoutUid, scoutName, badgeId, badgeName, note } = params;
  const approvedQ = query(
    collection(db, 'connectionRequests'),
    where('type', '==', 'counselor_badge_link'),
    where('scoutUid', '==', scoutUid),
    where('badgeId', '==', badgeId),
    where('status', '==', 'accepted')
  );
  const snap = await getDocs(approvedQ);
  if (snap.empty) {
    throw new Error(
      'You do not have an accepted Merit Badge Counselor linked for this badge yet. Send a counselor link request first.'
    );
  }

  const batch = writeBatch(db);
  snap.docs.forEach((d) => {
    const counselorUid = d.data().counselorUid;
    if (!counselorUid) return;
    const notifRef = doc(collection(db, 'notifications'));
    batch.set(notifRef, {
      recipientUid: counselorUid,
      type: 'workbook_review',
      title: `Workbook Ready for Review: ${badgeName}`,
      message: note?.trim()
        ? `${scoutName} submitted changes in ${badgeName} for your review: "${note.trim()}"`
        : `${scoutName} submitted workbook updates in ${badgeName} for your review.`,
      badgeId,
      badgeName,
      scoutUid,
      scoutName,
      senderUid: scoutUid,
      senderName: scoutName,
      link: `/badges/${badgeId}?scout=${scoutUid}`,
      read: false,
      createdAt: serverTimestamp(),
    });
  });

  await batch.commit();
}

/**
 * Subscribe to all incoming & outgoing connection requests for a user.
 */
export function subscribeToUserRequests(
  uid: string,
  callback: (requests: ConnectionRequest[]) => void
) {
  if (!uid) return () => {};
  let incoming: ConnectionRequest[] = [];
  let outgoing: ConnectionRequest[] = [];

  const emit = () => {
    const map = new Map<string, ConnectionRequest>();
    [...incoming, ...outgoing].forEach((r) => map.set(r.id, r));
    const list = Array.from(map.values()).sort((a, b) => {
      const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
      const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
      return tb - ta;
    });
    callback(list);
  };

  const unsubIn = onSnapshot(
    query(collection(db, 'connectionRequests'), where('toUid', '==', uid)),
    (snap) => {
      incoming = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      emit();
    }
  );

  const unsubOut = onSnapshot(
    query(collection(db, 'connectionRequests'), where('fromUid', '==', uid)),
    (snap) => {
      outgoing = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      emit();
    }
  );

  return () => {
    unsubIn();
    unsubOut();
  };
}

/**
 * Subscribe to a counselor's strictly badge-scoped Scout connections.
 * Returns Map<scoutUid, { scoutUid, scoutName, badges: Array<{ badgeId, badgeName }> }>
 */
export function subscribeToCounselorBadgeScopes(
  counselorUid: string,
  callback: (
    scopes: Map<
      string,
      { scoutUid: string; scoutName: string; badges: Array<{ badgeId: string; badgeName: string }> }
    >
  ) => void
) {
  if (!counselorUid) return () => {};
  const q = query(
    collection(db, 'connectionRequests'),
    where('type', '==', 'counselor_badge_link'),
    where('counselorUid', '==', counselorUid),
    where('status', '==', 'accepted')
  );
  return onSnapshot(q, (snap) => {
    const map = new Map<
      string,
      { scoutUid: string; scoutName: string; badges: Array<{ badgeId: string; badgeName: string }> }
    >();
    snap.docs.forEach((d) => {
      const data = d.data();
      const sUid = data.scoutUid;
      const bId = data.badgeId;
      if (!sUid || !bId) return;
      if (!map.has(sUid)) {
        map.set(sUid, {
          scoutUid: sUid,
          scoutName: data.scoutName || data.fromName || 'Scout',
          badges: [],
        });
      }
      const entry = map.get(sUid)!;
      if (!entry.badges.some((b) => b.badgeId === bId)) {
        entry.badges.push({ badgeId: bId, badgeName: data.badgeName || bId });
      }
    });
    callback(map);
  });
}

export function subscribeToUserNotifications(
  uid: string,
  callback: (notifications: InboxNotification[]) => void
) {
  if (!uid) return () => {};
  const q = query(
    collection(db, 'notifications'),
    where('recipientUid', '==', uid),
    orderBy('createdAt', 'desc')
  );
  // Fallback without composite index requirement
  const fallbackQ = query(collection(db, 'notifications'), where('recipientUid', '==', uid));
  return onSnapshot(fallbackQ, (snap) => {
    const items = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as any) } as InboxNotification))
      .sort((a, b) => {
        const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return tb - ta;
      });
    callback(items);
  });
}

export async function markNotificationRead(notificationId: string) {
  await updateDoc(doc(db, 'notifications', notificationId), { read: true });
}

export async function markAllNotificationsRead(notifications: InboxNotification[]) {
  const unread = notifications.filter((n) => !n.read);
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  unread.forEach((n) => {
    batch.update(doc(db, 'notifications', n.id), { read: true });
  });
  await batch.commit();
}
