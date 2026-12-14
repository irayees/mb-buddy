import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import type {
  CoAdultParticipant,
  CounselorConnection,
  ScoutProfile,
} from '../types/user';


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

export async function findScoutByMemberId(memberId: string): Promise<MatchedScoutUser | null> {
  const cleanId = memberId.trim();
  if (!cleanId) return null;

  const q = query(
    collection(db, 'users'),
    where('isHiddenAdmin', '==', false), where('memberId', '==', cleanId));
  const snap = await getDocs(q);

  for (const docSnap of snap.docs) {
    const data = docSnap.data() as Partial<ScoutProfile> & { email?: string };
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
}): Promise<{ status: 'active' | 'pending'; scoutName: string; connectionId: string }> {
  const cleanMemberId = params.memberId.trim();
  if (!cleanMemberId) {
    throw new Error('Please enter the Scout’s Scouting America Member ID.');
  }

  const scout = await findScoutByMemberId(cleanMemberId);
  if (!scout) {
    throw new Error(
      'No Scout profile found with that Member ID. Ask the Scout to enter their Member ID on their Profile page first.'
    );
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
    const st = d.data().status;
    if (st === 'active') {
      throw new Error('You are already connected with this Scout.');
    }
    if (st === 'pending') {
      throw new Error('A connection request is already pending for this Scout.');
    }
  }

  const enteredFirst = (params.firstName || '').trim();
  const enteredLast = (params.lastName || '').trim();
  const scoutFullName = [scout.firstName, scout.lastName].filter(Boolean).join(' ').trim() || 'Scout';

  let isInstantMatch = false;

  if (enteredFirst || enteredLast) {
    if (!enteredFirst) {
      throw new Error('Please enter the Scout’s First Name along with Last Name, or leave both blank to send a request.');
    }

    const firstMatches = enteredFirst.toLowerCase() === scout.firstName.toLowerCase();
    const scoutHasLast = Boolean(scout.lastName && scout.lastName.trim());
    const lastMatches = scoutHasLast
      ? enteredLast.toLowerCase() === (scout.lastName || '').trim().toLowerCase()
      : enteredLast === '' || enteredLast.toLowerCase() === (scout.lastName || '').toLowerCase();

    if (!firstMatches || !lastMatches) {
      throw new Error(
        scoutHasLast
          ? 'Member ID matched a Scout, but the First & Last Name did not match their profile. Check spelling or leave the name fields blank to send a connection request.'
          : 'Member ID matched a Scout, but the First Name did not match their profile. Check spelling or leave the name fields blank to send a connection request.'
      );
    }

    isInstantMatch = true;
  }

  const status: 'active' | 'pending' = isInstantMatch ? 'active' : 'pending';
  const connectionMethod = isInstantMatch ? 'instant_name_match' : 'member_id_request';

  if (auth.currentUser?.uid) {
    const meSnap = await getDoc(doc(db, 'users', auth.currentUser.uid));
    const me = meSnap.exists() ? meSnap.data() : null;
    if (!me?.firstName?.trim() || !me?.lastName?.trim() || !me?.memberId?.trim()) {
      throw new Error('Counselor full name and Scouting America Member ID are required before sending a request to a Scout.');
    }
  }
  const docRef = await addDoc(collection(db, 'counselorConnections'), {
    scoutUid: scout.uid,
    scoutName: scoutFullName,
    scoutEmail: scout.email,
    scoutMemberId: cleanMemberId,
    counselorUid: params.counselorUid,
    counselorName: params.counselorName || 'Merit Badge Counselor',
    counselorEmail: params.counselorEmail || '',
    counselorMemberId: (params.counselorMemberId || '').trim(),
    status,
    connectionMethod,
    twoDeepVerified: false,
    coAdults: [],
    coAdultUids: [],
    coAdultEmails: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Notify the Scout in their Inbox
  try {
    await addDoc(collection(db, 'inboxNotifications'), {
      recipientUid: scout.uid,
      type: isInstantMatch ? 'connection_accepted' : 'connection_request',
      title: isInstantMatch
        ? 'Merit Badge Counselor Connected'
        : 'New Merit Badge Counselor Request',
      body: isInstantMatch
        ? `${params.counselorName} connected with you as your Merit Badge Counselor using your Member ID & name.`
        : `${params.counselorName} requested to connect with you as your Merit Badge Counselor (Member ID #${cleanMemberId}).`,
      connectionId: docRef.id,
      scoutUid: scout.uid,
      actorName: params.counselorName || 'Merit Badge Counselor',
      actorRoleLabel: 'Counselor',
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking notification
  }

  return {
    status,
    scoutName: scoutFullName,
    connectionId: docRef.id,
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

export async function removeConnection(connectionId: string) {
  await deleteDoc(doc(db, 'counselorConnections', connectionId));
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

  if (
    cleanEmail === (params.connection.counselorEmail || '').toLowerCase() ||
    cleanEmail === (params.connection.scoutEmail || '').toLowerCase()
  ) {
    throw new Error('The copied adult must be a separate adult from the Scout and Counselor.');
  }

  // Check if this adult already has an account in users collection so we can link their uid & send an inbox alert
  let matchedUid: string | undefined;
  try {
    const userQ = query(
    collection(db, 'users'),
    where('isHiddenAdmin', '==', false), where('email', '==', cleanEmail));
    const userSnap = await getDocs(userQ);
    if (!userSnap.empty) {
      matchedUid = userSnap.docs[0].id;
    }
  } catch {
    // Email-only CC still grants access via coAdultEmails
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
