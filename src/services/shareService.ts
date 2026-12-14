import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import {
  BadgeEnrollment,
  CounselorInfo,
  RequirementResponseDoc,
} from '../types/badge';
import { ScoutProfile } from '../types/user';


function cleanFirestoreData<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => cleanFirestoreData(item)) as unknown as T;
  }
  if (
    value !== null &&
    typeof value === 'object' &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
  ) {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        cleaned[k] = cleanFirestoreData(v);
      }
    }
    return cleaned as T;
  }
  return value;
}

export interface SharedWorkbookDoc {
  shareId: string;
  ownerUid: string;
  enrollmentId: string;
  badgeId: string;
  requirementVersion: string;
  scoutName: string;
  unitLabel: string;
  counselor: CounselorInfo;
  targetCompletionDate?: string;
  responses: Record<string, RequirementResponseDoc>;
  active: boolean;
  updatedAt?: unknown;
}

function generateShareToken(length = 24): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function stripUndefined<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (val !== null && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return val;
}

function extractScoutDetails(profile: ScoutProfile): { scoutName: string; unitLabel: string } {
  const p = profile as unknown as Record<string, unknown>;
  const fullName = [p.firstName, p.lastName].filter(Boolean).join(' ').trim();
  const scoutName = fullName || String(p.displayName || p.name || 'Scout');
  const unitLabel = String(
    p.unit ||
      p.troop ||
      [p.unitType, p.unitNumber].filter(Boolean).join(' ') ||
      ''
  );
  return { scoutName, unitLabel };
}

function getEnrollmentRef(uid: string, enrollmentId: string) {
  return doc(db, 'users', uid, 'enrollments', enrollmentId);
}

export async function enableWorkbookShare(params: {
  uid: string;
  enrollment: BadgeEnrollment;
  profile: ScoutProfile;
  responses: Record<string, RequirementResponseDoc>;
}): Promise<string> {
  const { uid, enrollment, profile, responses } = params;
  const shareId = enrollment.shareId || generateShareToken(24);
  const { scoutName, unitLabel } = extractScoutDetails(profile);

  const payload = stripUndefined({
    shareId,
    ownerUid: uid,
    enrollmentId: enrollment.id,
    badgeId: enrollment.badgeId,
    requirementVersion: enrollment.requirementVersion,
    scoutName,
    unitLabel,
    counselor: enrollment.counselor ?? { hasCounselor: false, name: '' },
    targetCompletionDate: enrollment.targetCompletionDate || '',
    responses,
    active: true,
    updatedAt: serverTimestamp(),
  });

  await setDoc(doc(db, 'sharedWorkbooks', shareId), cleanFirestoreData(payload));
  await updateDoc(getEnrollmentRef(uid, enrollment.id), cleanFirestoreData({
    shareId,
    shareEnabled: true,
  }));

  return shareId;
}

export async function syncSharedWorkbook(params: {
  shareId: string;
  uid: string;
  enrollment: BadgeEnrollment;
  profile: ScoutProfile;
  responses: Record<string, RequirementResponseDoc>;
}): Promise<void> {
  const { shareId, uid, enrollment, profile, responses } = params;
  const { scoutName, unitLabel } = extractScoutDetails(profile);

  const payload = stripUndefined({
    shareId,
    ownerUid: uid,
    enrollmentId: enrollment.id,
    badgeId: enrollment.badgeId,
    requirementVersion: enrollment.requirementVersion,
    scoutName,
    unitLabel,
    counselor: enrollment.counselor ?? { hasCounselor: false, name: '' },
    targetCompletionDate: enrollment.targetCompletionDate || '',
    responses,
    active: true,
    updatedAt: serverTimestamp(),
  });

  await setDoc(doc(db, 'sharedWorkbooks', shareId), cleanFirestoreData(payload), { merge: true });
}

export async function disableWorkbookShare(params: {
  uid: string;
  enrollmentId: string;
  shareId?: string;
}): Promise<void> {
  const { uid, enrollmentId, shareId } = params;
  if (shareId) {
    await setDoc(
      doc(db, 'sharedWorkbooks', shareId), cleanFirestoreData({ active: false, updatedAt: serverTimestamp() }),
      { merge: true }
    );
  }
  await updateDoc(getEnrollmentRef(uid, enrollmentId), cleanFirestoreData({
    shareEnabled: false,
  }));
}

export function subscribeToSharedWorkbook(
  shareId: string,
  onData: (data: SharedWorkbookDoc | null) => void,
  onError?: () => void
) {
  return onSnapshot(
    doc(db, 'sharedWorkbooks', shareId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as SharedWorkbookDoc;
      if (!data.active) {
        onData(null);
        return;
      }
      onData(data);
    },
    () => {
      if (onError) onError();
    }
  );
}
