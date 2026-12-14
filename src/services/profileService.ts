import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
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

export async function getScoutProfile(uid: string): Promise<ScoutProfile | null> {
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return { uid, ...(snap.data() as Omit<ScoutProfile, 'uid'>) };
}

export async function saveScoutProfile(
  uid: string,
  data: Partial<Omit<ScoutProfile, 'uid' | 'createdAt' | 'updatedAt'>>,
  isNew = false
): Promise<void> {
  const ref = doc(db, 'users', uid);
  await setDoc(
    ref, cleanFirestoreData({
      ...data,
      ...(isNew ? { createdAt: serverTimestamp() } : {}),
      updatedAt: serverTimestamp(),
    }),
    { merge: true }
  );
}
