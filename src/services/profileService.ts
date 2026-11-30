import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { ScoutProfile } from '../types/user';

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
    ref,
    {
      ...data,
      ...(isNew ? { createdAt: serverTimestamp() } : {}),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}
