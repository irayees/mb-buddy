import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { RequirementResponseDoc, StructuredResponseValue } from '../types/badge';

export function subscribeToEnrollmentResponses(
  uid: string,
  enrollmentId: string,
  onData: (map: Record<string, RequirementResponseDoc>) => void,
  onError: (err: Error) => void
) {
  const colRef = collection(db, 'users', uid, 'enrollments', enrollmentId, 'responses');
  return onSnapshot(
    colRef,
    (snapshot) => {
      const next: Record<string, RequirementResponseDoc> = {};
      snapshot.forEach((docSnap) => {
        next[docSnap.id] = docSnap.data() as RequirementResponseDoc;
      });
      onData(next);
    },
    (error) => onError(error)
  );
}

export async function saveRequirementResponse(params: {
  uid: string;
  enrollmentId: string;
  requirementId: string;
  responseData: StructuredResponseValue;
}): Promise<void> {
  const respRef = doc(
    db,
    'users',
    params.uid,
    'enrollments',
    params.enrollmentId,
    'responses',
    params.requirementId
  );
  const enrollmentRef = doc(db, 'users', params.uid, 'enrollments', params.enrollmentId);

  await setDoc(
    respRef,
    {
      requirementId: params.requirementId,
      responseData: params.responseData,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  await updateDoc(enrollmentRef, {
    updatedAt: serverTimestamp(),
  });
}
