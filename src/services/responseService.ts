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
    respRef, cleanFirestoreData({
      requirementId: params.requirementId,
      responseData: params.responseData,
      updatedAt: serverTimestamp(),
    }),
    { merge: true }
  );

  await updateDoc(enrollmentRef, cleanFirestoreData({
    updatedAt: serverTimestamp(),
  }));
}

export async function resubmitRequirementForReview(params: {
  uid: string;
  enrollmentId: string;
  requirementId: string;
  responseData: StructuredResponseValue;
  existingReview?: RequirementResponseDoc['counselorReview'];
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
    cleanFirestoreData({
      requirementId: params.requirementId,
      responseData: params.responseData,
      counselorReview: {
        ...(params.existingReview || {}),
        status: 'resubmitted',
        resubmittedAt: new Date().toISOString(),
      },
      updatedAt: serverTimestamp(),
    }),
    { merge: true }
  );

  await updateDoc(
    enrollmentRef,
    cleanFirestoreData({
      updatedAt: serverTimestamp(),
    })
  );
}
