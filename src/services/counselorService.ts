import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import type {
  CoAdultParticipant,
  CounselorConnection,
  ScoutProfile,
} from '../types/user';
import { normalizeBadgeId } from '../utils/badgeMatching';


export const resolveBadgeTitle = (badgeId: string) => badgeId.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export const CO_ADULT_ROLE_OPTIONS = [
  'Parent / Guardian',
  'Scoutmaster',
  'Assistant Scoutmaster',
  'Committee Chair',
  'Advancement Chair',
  'Other Adult Leader',
];

export interface MatchedScoutUser {
  uid: string;
  firstName: string;
  lastName?: string;
  email: string;
  memberId: string;
  troopNumber?: string;
  council?: string;
}

export function getDeterministicConnectionId(counselorUid: string, scoutUid: string): string {
  return `${counselorUid}_${scoutUid}`;
}

export function isActiveConnectionStatus(status?: string | null): boolean {
  return status === 'active' || status === 'connected';
}

export async function ensureCounselorAccessGrant(conn: {
  id: string;
  scoutUid?: string;
  counselorUid?: string;
  status?: string;
  scoutName?: string;
  scoutEmail?: string;
  scoutMemberId?: string;
  counselorName?: string;
  counselorEmail?: string;
  counselorMemberId?: string;
  badgeIds?: string[];
  badgeNames?: string[];
  assignedBadgeIds?: string[];
  assignedBadgeNames?: string[];
  twoDeepVerified?: boolean;
  coAdults?: CoAdultParticipant[];
  coAdultUids?: string[];
  coAdultEmails?: string[];
}): Promise<void> {
  if (!conn.id || !conn.scoutUid || !conn.counselorUid || !isActiveConnectionStatus(conn.status)) {
    return;
  }

  const deterministicId = getDeterministicConnectionId(conn.counselorUid, conn.scoutUid);
  const normalizedBadgeIds = Array.from(
    new Set(
      [
        ...(Array.isArray(conn.assignedBadgeIds) ? conn.assignedBadgeIds : []),
        ...(Array.isArray(conn.badgeIds) ? conn.badgeIds : []),
        ...(Array.isArray(conn.assignedBadgeNames) ? conn.assignedBadgeNames : []),
        ...(Array.isArray(conn.badgeNames) ? conn.badgeNames : []),
      ]
        .map((id) => normalizeBadgeId(id))
        .filter(Boolean)
    )
  );

  if (conn.id !== deterministicId) {
    try {
      await setDoc(
        doc(db, 'counselorConnections', deterministicId),
        {
          scoutUid: conn.scoutUid,
          counselorUid: conn.counselorUid,
          status: 'active',
          ...(conn.scoutName ? { scoutName: conn.scoutName } : {}),
          ...(conn.scoutEmail ? { scoutEmail: conn.scoutEmail } : {}),
          ...(conn.scoutMemberId ? { scoutMemberId: conn.scoutMemberId } : {}),
          ...(conn.counselorName ? { counselorName: conn.counselorName } : {}),
          ...(conn.counselorEmail ? { counselorEmail: conn.counselorEmail } : {}),
          ...(conn.counselorMemberId ? { counselorMemberId: conn.counselorMemberId } : {}),
          ...(normalizedBadgeIds.length > 0
            ? { badgeIds: normalizedBadgeIds, assignedBadgeIds: normalizedBadgeIds }
            : {}),
          ...(Array.isArray(conn.badgeNames) ? { badgeNames: conn.badgeNames } : {}),
          ...(Array.isArray(conn.assignedBadgeNames)
            ? { assignedBadgeNames: conn.assignedBadgeNames }
            : {}),
          ...(typeof conn.twoDeepVerified === 'boolean'
            ? { twoDeepVerified: conn.twoDeepVerified }
            : {}),
          ...(Array.isArray(conn.coAdults) ? { coAdults: conn.coAdults } : {}),
          ...(Array.isArray(conn.coAdultUids) ? { coAdultUids: conn.coAdultUids } : {}),
          ...(Array.isArray(conn.coAdultEmails) ? { coAdultEmails: conn.coAdultEmails } : {}),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch {
      // Non-blocking deterministic mirror
    }
  }

  try {
    await setDoc(
      doc(db, 'users', conn.scoutUid, 'authorizedCounselors', conn.counselorUid),
      {
        active: true,
        connectionId: conn.id,
        counselorUid: conn.counselorUid,
        scoutUid: conn.scoutUid,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Non-blocking sync
  }
}

export async function findScoutByMemberId(memberId: string): Promise<MatchedScoutUser | null> {
  const cleanId = memberId.trim();
  if (!cleanId) return null;

  const q = query(collection(db, 'users'), where('memberId', '==', cleanId), limit(5));
  const snap = await getDocs(q);

  for (const docSnap of snap.docs) {
    const data = docSnap.data() as Partial<ScoutProfile> & { email?: string; isHiddenAdmin?: boolean };
    if (data.isHiddenAdmin === true) continue;
    // Prefer accounts with role === 'scout' or legacy accounts where role is unset
    if (!data.role || data.role === 'scout') {
      return {
        uid: docSnap.id,
        firstName: (data.firstName || '').trim(),
        lastName: (data.lastName || '').trim() || undefined,
        email: (data.email || '').trim(),
        memberId: cleanId,
        troopNumber: (data.troopNumber || '').trim() || undefined,
        council: (data.council || '').trim() || undefined,
      };
    }
  }

  return null;
}

export async function connectOrRequestScout(params: {
  counselorUid: string;
  counselorName: string;
  counselorEmail: string;
  counselorMemberId?: string;
  memberId: string;
  firstName?: string;
  lastName?: string;
  badgeIds?: string[];
  badgeNames?: string[];
}): Promise<{ status: 'pending'; scoutName: string; connectionId: string; addedToExisting?: boolean }> {
  const cleanMemberId = params.memberId.trim();
  const enteredFirst = (params.firstName || '').trim();
  const enteredLast = (params.lastName || '').trim();
  const cleanBadgeIds = Array.from(new Set((params.badgeIds || []).map((b) => b.trim()).filter(Boolean)));
  const cleanBadgeNames = Array.from(
    new Set((params.badgeNames || []).map((n) => n.trim()).filter(Boolean))
  );

  if (!cleanMemberId || !enteredFirst) {
    throw new Error('Please enter both the Scout’s Scouting America Member ID and First Name.');
  }

  if (auth.currentUser?.uid) {
    const meSnap = await getDoc(doc(db, 'users', auth.currentUser.uid));
    const me = meSnap.exists() ? meSnap.data() : null;
    if (!me?.firstName?.trim() || !me?.lastName?.trim() || !me?.memberId?.trim()) {
      throw new Error('Counselor full name and Scouting America Member ID are required before sending a request to a Scout.');
    }
  }

  const GENERIC_MISMATCH_ERROR =
    'No Scout account matched that Member ID and name. Please verify both with the Scout.';

  const scout = await findScoutByMemberId(cleanMemberId);
  if (!scout) {
    throw new Error(GENERIC_MISMATCH_ERROR);
  }

  const firstMatches = enteredFirst.toLowerCase() === scout.firstName.toLowerCase();
  const scoutHasLast = Boolean(scout.lastName && scout.lastName.trim());
  const lastMatches = scoutHasLast
    ? enteredLast.toLowerCase() === (scout.lastName || '').trim().toLowerCase()
    : enteredLast === '' || enteredLast.toLowerCase() === (scout.lastName || '').toLowerCase();

  if (!firstMatches || !lastMatches) {
    throw new Error(GENERIC_MISMATCH_ERROR);
  }

  if (scout.uid === params.counselorUid) {
    throw new Error('You cannot add your own account as a Scout.');
  }

  // Check for existing active or pending connection
  const existingQ = query(
    collection(db, 'counselorConnections'),
    where('counselorUid', '==', params.counselorUid),
    where('scoutUid', '==', scout.uid)
  );
  const existingSnap = await getDocs(existingQ);
  for (const d of existingSnap.docs) {
    const existingData = d.data() as any;
    const st = existingData.status;
    if (st === 'active') {
      if (cleanBadgeIds.length === 0) {
        throw new Error(
          'You are already connected with this Scout. Select one or more additional merit badges to request adding them to this connection.'
        );
      }
      const alreadyLinked = new Set<string>([
        ...(Array.isArray(existingData.assignedBadgeIds) ? existingData.assignedBadgeIds : []),
        ...(Array.isArray(existingData.badgeIds) ? existingData.badgeIds : []),
      ]);
      const newEntries = cleanBadgeIds
        .map((id, idx) => ({ id, name: cleanBadgeNames[idx] || resolveBadgeTitle(id) }))
        .filter((b) => !alreadyLinked.has(b.id));
      if (newEntries.length === 0) {
        throw new Error('You are already connected with this Scout for those merit badge(s).');
      }
      await requestAddBadgesToExistingConnection({
        connectionId: d.id,
        counselorUid: params.counselorUid,
        counselorName: params.counselorName,
        counselorEmail: params.counselorEmail,
        counselorMemberId: params.counselorMemberId,
        scoutUid: scout.uid,
        scoutMemberId: cleanMemberId,
        badgeIds: newEntries.map((b) => b.id),
        badgeNames: newEntries.map((b) => b.name),
      });
      return {
        status: 'pending',
        scoutName: '',
        connectionId: d.id,
        addedToExisting: true,
      };
    }
    if (st === 'pending') {
      throw new Error('A connection request is already pending for this Scout.');
    }
  }

  const scoutFullName = [scout.firstName, scout.lastName].filter(Boolean).join(' ').trim() || 'Scout';
  const status: 'pending' = 'pending';
  const connectionMethod = 'member_id_request';

  const docRef = await addDoc(collection(db, 'counselorConnections'), {
    scoutUid: scout.uid,
    scoutName: scoutFullName,
    scoutEmail: scout.email,
    scoutMemberId: cleanMemberId,
    counselorUid: params.counselorUid,
    counselorName: params.counselorName || 'Merit Badge Counselor',
    counselorEmail: params.counselorEmail || '',
    counselorMemberId: (params.counselorMemberId || '').trim(),
    badgeIds: cleanBadgeIds,
    badgeNames: cleanBadgeNames,
    assignedBadgeIds: cleanBadgeIds,
    assignedBadgeNames: cleanBadgeNames,
    status,
    connectionMethod,
    twoDeepVerified: false,
    coAdults: [],
    coAdultUids: [],
    coAdultEmails: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Create Inbox connection request for the Scout to approve/decline
  try {
    await addDoc(collection(db, 'connectionRequests'), {
      type: 'counselor_request',
      fromUid: params.counselorUid,
      fromName: params.counselorName || 'Merit Badge Counselor',
      fromEmail: (params.counselorEmail || '').trim().toLowerCase(),
      fromMemberId: (params.counselorMemberId || '').trim(),
      toUid: scout.uid,
      scoutUid: scout.uid,
      scoutMemberId: cleanMemberId,
      connectionId: docRef.id,
      badgeIds: cleanBadgeIds,
      badgeNames: cleanBadgeNames,
      status: 'pending',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking request mirror
  }

  // Notify the Scout in their Inbox notifications
  try {
    const badgeLabel =
      cleanBadgeNames.length > 0 ? ` for ${cleanBadgeNames.join(', ')}` : '';
    await addDoc(collection(db, 'notifications'), {
      recipientUid: scout.uid,
      type: 'connection_request',
      title: 'New Merit Badge Counselor Request',
      message: `${params.counselorName || 'A Merit Badge Counselor'} requested to connect with you as your Merit Badge Counselor${badgeLabel}.`,
      ...(cleanBadgeIds[0] ? { badgeId: cleanBadgeIds[0] } : {}),
      ...(cleanBadgeNames[0] ? { badgeName: cleanBadgeNames[0] } : {}),
      scoutUid: scout.uid,
      counselorUid: params.counselorUid,
      targetUrl: '/inbox',
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking notification
  }

  return {
    status,
    scoutName: '',
    connectionId: docRef.id,
  };
}

export async function requestAddBadgesToExistingConnection(params: {
  connectionId: string;
  counselorUid: string;
  counselorName: string;
  counselorEmail: string;
  counselorMemberId?: string;
  scoutUid: string;
  scoutMemberId?: string;
  badgeIds: string[];
  badgeNames: string[];
}): Promise<void> {
  const cleanBadgeIds = Array.from(new Set((params.badgeIds || []).map((b) => b.trim()).filter(Boolean)));
  const cleanBadgeNames = cleanBadgeIds.map(
    (id, idx) => (params.badgeNames[idx] || '').trim() || resolveBadgeTitle(id)
  );
  if (cleanBadgeIds.length === 0) {
    throw new Error('Please select at least one merit badge to add.');
  }

  await addDoc(collection(db, 'connectionRequests'), {
    type: 'counselor_add_badges',
    fromUid: params.counselorUid,
    fromName: params.counselorName || 'Merit Badge Counselor',
    fromEmail: (params.counselorEmail || '').trim().toLowerCase(),
    fromMemberId: (params.counselorMemberId || '').trim(),
    toUid: params.scoutUid,
    scoutUid: params.scoutUid,
    scoutMemberId: (params.scoutMemberId || '').trim(),
    counselorUid: params.counselorUid,
    counselorName: params.counselorName || 'Merit Badge Counselor',
    connectionId: params.connectionId,
    badgeIds: cleanBadgeIds,
    badgeNames: cleanBadgeNames,
    status: 'pending',
    createdAt: serverTimestamp(),
  });

  await addDoc(collection(db, 'notifications'), {
    recipientUid: params.scoutUid,
    type: 'connection_request',
    title: 'Request to Add Merit Badge(s)',
    message: `${params.counselorName || 'Your Merit Badge Counselor'} requested to add ${cleanBadgeNames.join(', ')} to your existing connection.`,
    ...(cleanBadgeIds[0] ? { badgeId: cleanBadgeIds[0] } : {}),
    ...(cleanBadgeNames[0] ? { badgeName: cleanBadgeNames[0] } : {}),
    scoutUid: params.scoutUid,
    counselorUid: params.counselorUid,
    targetUrl: '/inbox',
    read: false,
    createdAt: serverTimestamp(),
  }).catch(() => {});
}

export async function requestCounselorFromScout(params: {
  scoutUid: string;
  scoutName: string;
  scoutEmail: string;
  scoutMemberId?: string;
  counselorIdentifier: string;
  counselorNameInput: string;
  badgeIds: string[];
  badgeNames: string[];
}): Promise<{ connectionId: string; counselorName: string }> {
  const cleanIdOrEmail = params.counselorIdentifier.trim();
  const cleanName = params.counselorNameInput.trim();
  const cleanBadgeIds = Array.from(new Set((params.badgeIds || []).map((b) => b.trim()).filter(Boolean)));
  const cleanBadgeNames = Array.from(
    new Set((params.badgeNames || []).map((n) => n.trim()).filter(Boolean))
  );

  if (!cleanIdOrEmail || !cleanName) {
    throw new Error('Please enter the Counselor’s Name and their Member ID or Email Address.');
  }

  const isEmail = cleanIdOrEmail.includes('@');
  const q = isEmail
    ? query(collection(db, 'users'), where('email', '==', cleanIdOrEmail.toLowerCase()), limit(5))
    : query(collection(db, 'users'), where('memberId', '==', cleanIdOrEmail), limit(5));

  let matchedCounselor: {
    uid: string;
    name: string;
    email: string;
    memberId: string;
  } | null = null;

  try {
    const snap = await getDocs(q);
    const targetLower = cleanName.toLowerCase();
    for (const d of snap.docs) {
      if (d.id === params.scoutUid) continue;
      const data = d.data() as Partial<ScoutProfile> & { displayName?: string; isHiddenAdmin?: boolean };
      if (data.isHiddenAdmin === true) continue;
      const fullName =
        [data.firstName, data.lastName].filter(Boolean).join(' ').trim() ||
        (data.displayName || '').trim();
      const firstOnly = (data.firstName || '').trim();
      if (
        fullName.toLowerCase() === targetLower ||
        firstOnly.toLowerCase() === targetLower ||
        fullName.toLowerCase().includes(targetLower)
      ) {
        matchedCounselor = {
          uid: d.id,
          name: fullName || data.email || 'Merit Badge Counselor',
          email: (data.email || '').trim().toLowerCase(),
          memberId: (data.memberId || '').trim(),
        };
        break;
      }
    }
  } catch {
    throw new Error('No Merit Badge Counselor matched those details.');
  }

  if (!matchedCounselor) {
    throw new Error('No Merit Badge Counselor matched those details.');
  }

  const existingQ = query(
    collection(db, 'counselorConnections'),
    where('counselorUid', '==', matchedCounselor.uid),
    where('scoutUid', '==', params.scoutUid)
  );
  const existingSnap = await getDocs(existingQ);
  for (const d of existingSnap.docs) {
    const st = d.data().status;
    if (st === 'active') {
      throw new Error('You are already connected with this Counselor. Use "Manage Badges" on their card to add merit badges.');
    }
    if (st === 'pending') {
      throw new Error('A connection request with this Counselor is already pending.');
    }
  }

  const docRef = await addDoc(collection(db, 'counselorConnections'), {
    scoutUid: params.scoutUid,
    scoutName: params.scoutName || 'Scout',
    scoutEmail: (params.scoutEmail || '').trim().toLowerCase(),
    scoutMemberId: (params.scoutMemberId || '').trim(),
    counselorUid: matchedCounselor.uid,
    counselorName: matchedCounselor.name,
    counselorEmail: matchedCounselor.email,
    counselorMemberId: matchedCounselor.memberId,
    badgeIds: cleanBadgeIds,
    badgeNames: cleanBadgeNames,
    assignedBadgeIds: cleanBadgeIds,
    assignedBadgeNames: cleanBadgeNames,
    status: 'pending',
    connectionMethod: 'member_id_request',
    twoDeepVerified: false,
    coAdults: [],
    coAdultUids: [],
    coAdultEmails: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await addDoc(collection(db, 'connectionRequests'), {
    type: 'scout_counselor_request',
    fromUid: params.scoutUid,
    fromName: params.scoutName || 'Scout',
    fromEmail: (params.scoutEmail || '').trim().toLowerCase(),
    fromMemberId: (params.scoutMemberId || '').trim(),
    toUid: matchedCounselor.uid,
    scoutUid: params.scoutUid,
    scoutMemberId: (params.scoutMemberId || '').trim(),
    counselorUid: matchedCounselor.uid,
    counselorName: matchedCounselor.name,
    connectionId: docRef.id,
    badgeIds: cleanBadgeIds,
    badgeNames: cleanBadgeNames,
    status: 'pending',
    createdAt: serverTimestamp(),
  });

  const badgeLabel = cleanBadgeNames.length > 0 ? ` for ${cleanBadgeNames.join(', ')}` : '';
  await addDoc(collection(db, 'notifications'), {
    recipientUid: matchedCounselor.uid,
    type: 'connection_request',
    title: 'New Scout Counselor Request',
    message: `${params.scoutName || 'A Scout'} requested to connect with you as their Merit Badge Counselor${badgeLabel}.`,
    ...(cleanBadgeIds[0] ? { badgeId: cleanBadgeIds[0] } : {}),
    ...(cleanBadgeNames[0] ? { badgeName: cleanBadgeNames[0] } : {}),
    scoutUid: params.scoutUid,
    counselorUid: matchedCounselor.uid,
    targetUrl: '/inbox',
    read: false,
    createdAt: serverTimestamp(),
  });

  return {
    connectionId: docRef.id,
    counselorName: matchedCounselor.name,
  };
}

export async function respondToConnectionRequest(params: {
  connection: CounselorConnection;
  accept: boolean;
}) {
  const nextStatus = params.accept ? 'active' : 'declined';
  await updateDoc(doc(db, 'counselorConnections', params.connection.id), {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });

  if (params.accept) {
    await ensureCounselorAccessGrant({
      ...params.connection,
      status: 'active',
    });

    try {
      await addDoc(collection(db, 'inboxNotifications'), {
        recipientUid: params.connection.counselorUid,
        type: 'connection_accepted',
        title: 'Scout Accepted Counselor Request',
        body: `${params.connection.scoutName} accepted your Merit Badge Counselor connection request.`,
        connectionId: params.connection.id,
        scoutUid: params.connection.scoutUid,
        actorName: params.connection.scoutName,
        actorRoleLabel: 'Scout',
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking
    }
  }
}

export async function removeConnection(
  connectionId: string,
  scoutUid?: string,
  counselorUid?: string
) {
  await deleteDoc(doc(db, 'counselorConnections', connectionId));
  if (scoutUid && counselorUid) {
    await deleteDoc(doc(db, 'users', scoutUid, 'authorizedCounselors', counselorUid)).catch(() => {});
  }
}

export async function addCopiedAdultToConnection(params: {
  connection: CounselorConnection;
  adultName: string;
  adultEmail: string;
  roleLabel: string;
  addedByUid: string;
  addedByName: string;
}) {
  const cleanName = params.adultName.trim();
  const cleanEmail = params.adultEmail.trim().toLowerCase();
  const cleanRole = params.roleLabel.trim() || 'Parent / Guardian';

  if (!cleanName) {
    throw new Error('Please enter the second adult’s name.');
  }
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid email address for the second adult.');
  }

  const existingEmails = (params.connection.coAdultEmails || []).map((e) => e.toLowerCase());
  if (existingEmails.includes(cleanEmail)) {
    throw new Error('This adult is already copied on this Scout’s thread.');
  }

  const callerEmail = (auth.currentUser?.email || '').trim().toLowerCase();
  if (
    cleanEmail === (params.connection.counselorEmail || '').trim().toLowerCase() ||
    cleanEmail === (params.connection.scoutEmail || '').trim().toLowerCase() ||
    (callerEmail && cleanEmail === callerEmail && params.addedByUid === params.connection.counselorUid)
  ) {
    throw new Error('The copied adult must be a separate adult from the Scout and Counselor.');
  }

  // Check if this adult already has an account in users collection so we can link their uid & send an inbox alert
  let matchedUid: string | undefined;
  try {
    const userQ = query(
      collection(db, 'users'),
      where('isHiddenAdmin', '==', false),
      where('email', '==', cleanEmail),
      limit(5)
    );
    const userSnap = await getDocs(userQ);
    if (!userSnap.empty) {
      matchedUid = userSnap.docs[0].id;
    }
  } catch {
    // Email-only CC still grants access via coAdultEmails
  }

  if (matchedUid && (matchedUid === params.connection.counselorUid || matchedUid === params.connection.scoutUid)) {
    throw new Error('The copied adult must be a separate adult from the Scout and Counselor.');
  }

  const newAdult: CoAdultParticipant = {
    ...(matchedUid ? { uid: matchedUid } : {}),
    email: cleanEmail,
    name: cleanName,
    roleLabel: cleanRole,
    status: 'copied',
    addedByUid: params.addedByUid,
    addedAt: new Date().toISOString(),
  };

  const nextCoAdults = [...(params.connection.coAdults || []), newAdult];
  const nextEmails = Array.from(new Set([...existingEmails, cleanEmail]));
  const nextUids = Array.from(
    new Set([...(params.connection.coAdultUids || []), ...(matchedUid ? [matchedUid] : [])])
  );

  await updateDoc(doc(db, 'counselorConnections', params.connection.id), {
    coAdults: nextCoAdults,
    coAdultEmails: nextEmails,
    coAdultUids: nextUids,
    twoDeepVerified: nextCoAdults.length > 0,
    updatedAt: serverTimestamp(),
  });

  // Notify Scout (and matched co-adult if they have an account)
  try {
    await addDoc(collection(db, 'inboxNotifications'), {
      recipientUid: params.connection.scoutUid,
      type: 'two_deep_added',
      title: 'Two-Deep Leadership Adult Copied on Thread',
      body: `${cleanName} (${cleanRole}) was copied onto your Merit Badge thread with ${params.connection.counselorName}.`,
      connectionId: params.connection.id,
      scoutUid: params.connection.scoutUid,
      actorName: params.addedByName,
      actorRoleLabel: 'Counselor',
      read: false,
      createdAt: serverTimestamp(),
    });

    if (matchedUid) {
      await addDoc(collection(db, 'inboxNotifications'), {
        recipientUid: matchedUid,
        type: 'two_deep_added',
        title: 'Copied on Merit Badge Two-Deep Thread',
        body: `You were copied as ${cleanRole} on ${params.connection.scoutName}’s Merit Badge thread with ${params.connection.counselorName}.`,
        connectionId: params.connection.id,
        scoutUid: params.connection.scoutUid,
        actorName: params.addedByName,
        actorRoleLabel: 'Counselor',
        read: false,
        createdAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking
  }
}

export async function removeCopiedAdultFromConnection(params: {
  connection: CounselorConnection;
  adultEmail: string;
}) {
  const targetEmail = params.adultEmail.toLowerCase();
  const nextCoAdults = (params.connection.coAdults || []).filter(
    (a) => a.email.toLowerCase() !== targetEmail
  );
  const nextEmails = nextCoAdults.map((a) => a.email.toLowerCase());
  const nextUids = nextCoAdults.map((a) => a.uid).filter((u): u is string => Boolean(u));

  await updateDoc(doc(db, 'counselorConnections', params.connection.id), {
    coAdults: nextCoAdults,
    coAdultEmails: nextEmails,
    coAdultUids: nextUids,
    twoDeepVerified: nextCoAdults.length > 0,
    updatedAt: serverTimestamp(),
  });
}

export function subscribeUserConnections(
  uid: string,
  email: string | null | undefined,
  callback: (connections: CounselorConnection[]) => void
) {
  const buckets = new Map<string, Map<string, CounselorConnection>>();

  function emit() {
    const merged = new Map<string, CounselorConnection>();
    for (const bucket of buckets.values()) {
      for (const [id, conn] of bucket.entries()) {
        merged.set(id, conn);
      }
    }
    const list = Array.from(merged.values()).filter((c) => c.status !== 'declined');
    list.sort((a, b) => {
      if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
      return (a.scoutName || '').localeCompare(b.scoutName || '');
    });
    callback(list);
  }

  const queries: Array<{ key: string; q: any }> = [
    {
      key: 'counselor',
      q: query(collection(db, 'counselorConnections'), where('counselorUid', '==', uid)),
    },
    {
      key: 'scout',
      q: query(collection(db, 'counselorConnections'), where('scoutUid', '==', uid)),
    },
    {
      key: 'coAdultUid',
      q: query(collection(db, 'counselorConnections'), where('coAdultUids', 'array-contains', uid)),
    },
  ];

  const cleanEmail = (email || '').trim().toLowerCase();
  if (cleanEmail) {
    queries.push({
      key: 'coAdultEmail',
      q: query(
        collection(db, 'counselorConnections'),
        where('coAdultEmails', 'array-contains', cleanEmail)
      ),
    });
  }

  const unsubs = queries.map(({ key, q }) =>
    onSnapshot(
      q,
      (snap: any) => {
        const map = new Map<string, CounselorConnection>();
        snap.forEach((docSnap: any) => {
          map.set(docSnap.id, {
            id: docSnap.id,
            ...(docSnap.data() as Omit<CounselorConnection, 'id'>),
          });
        });
        buckets.set(key, map);
        emit();
      },
      () => {
        buckets.set(key, new Map());
        emit();
      }
    )
  );

  return () => {
    for (const unsub of unsubs) unsub();
  };
}

export interface ScoutBadgeProgressSummary {
  badgeId: string;
  badgeTitle: string;
  status: string;
  completedCount: number;
  totalCount: number;
  percentComplete: number;
  responses: Array<{
    requirementId: string;
    label: string;
    answer: string;
    completed: boolean;
    updatedAt?: string;
  }>;
}

export async function fetchScoutProgressDetails(
  scoutUid: string
): Promise<{
  profile: Partial<ScoutProfile> | null;
  badges: ScoutBadgeProgressSummary[];
}> {
  let profileData: Partial<ScoutProfile> | null = null;
  try {
    const userSnap = await getDoc(doc(db, 'users', scoutUid));
    if (userSnap.exists()) {
      profileData = userSnap.data() as Partial<ScoutProfile>;
    }
  } catch {
    // Ignore
  }

  const enrollSnap = await getDocs(collection(db, 'users', scoutUid, 'enrollments'));
  const badges: ScoutBadgeProgressSummary[] = [];

  for (const eDoc of enrollSnap.docs) {
    const eData = eDoc.data() as any;
    const badgeId = eData.badgeId || eDoc.id;
    const badgeTitle = eData.badgeName || eData.title || resolveBadgeTitle(badgeId);

    const respSnap = await getDocs(
      collection(db, 'users', scoutUid, 'enrollments', eDoc.id, 'responses')
    );

    const responses: ScoutBadgeProgressSummary['responses'] = [];
    respSnap.forEach((rDoc) => {
      const r = rDoc.data() as any;
      const answerText =
        typeof r.answer === 'string'
          ? r.answer
          : typeof r.text === 'string'
          ? r.text
          : typeof r.response === 'string'
          ? r.response
          : '';
      responses.push({
        requirementId: r.requirementId || rDoc.id,
        label: r.requirementLabel || r.label || r.requirementId || rDoc.id,
        answer: answerText,
        completed: Boolean(r.completed || r.isCompleted || r.status === 'completed'),
      });
    });

    responses.sort((a, b) =>
      a.requirementId.localeCompare(b.requirementId, undefined, { numeric: true })
    );

    const completedFromResponses = responses.filter((r) => r.completed).length;
    const completedCount =
      typeof eData.completedCount === 'number' ? eData.completedCount : completedFromResponses;
    const totalCount =
      typeof eData.totalCount === 'number' && eData.totalCount > 0
        ? eData.totalCount
        : responses.length;
    const percentComplete =
      totalCount > 0
        ? Math.min(100, Math.round((completedCount / totalCount) * 100))
        : typeof eData.progress === 'number'
        ? Math.round(eData.progress)
        : 0;

    badges.push({
      badgeId,
      badgeTitle,
      status: eData.status || (percentComplete === 100 ? 'completed' : 'in_progress'),
      completedCount,
      totalCount,
      percentComplete,
      responses,
    });
  }

  badges.sort((a, b) => a.badgeTitle.localeCompare(b.badgeTitle));
  return { profile: profileData, badges };
}
