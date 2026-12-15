import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { BadgeEnrollment, CounselorInfo } from '../types/badge';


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

export async function listUserEnrollments(uid: string): Promise<BadgeEnrollment[]> {
  const colRef = collection(db, 'users', uid, 'enrollments');
  const q = query(colRef, orderBy('updatedAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BadgeEnrollment, 'id'>) }));
}

export async function getEnrollment(
  uid: string,
  enrollmentId: string
): Promise<BadgeEnrollment | null> {
  const ref = doc(db, 'users', uid, 'enrollments', enrollmentId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<BadgeEnrollment, 'id'>) };
}

export async function createEnrollment(params: {
  uid: string;
  badgeId: string;
  requirementVersion: string;
  counselor: CounselorInfo;
  targetCompletionDate?: string;
}): Promise<string> {
  const colRef = collection(db, 'users', params.uid, 'enrollments');
  // Prevent duplicate workbooks for the same merit badge
  try {
    const existingSnap = await getDocs(colRef);
    const existingDoc = existingSnap.docs.find(
      (d) => String(d.data()?.badgeId || '').trim().toLowerCase() === params.badgeId.trim().toLowerCase()
    );
    if (existingDoc) {
      return existingDoc.id;
    }
  } catch {
    // Proceed if list check is unavailable
  }

  const created = await addDoc(colRef, {
    badgeId: params.badgeId,
    requirementVersion: params.requirementVersion,
    counselor: params.counselor,
    ...(params.targetCompletionDate ? { targetCompletionDate: params.targetCompletionDate } : {}),
    status: 'active',
    startedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return created.id;
}

export async function updateEnrollmentCounselor(
  uid: string,
  enrollmentId: string,
  counselor: CounselorInfo
): Promise<void> {
  const ref = doc(db, 'users', uid, 'enrollments', enrollmentId);
  await updateDoc(ref, cleanFirestoreData({
    counselor,
    updatedAt: serverTimestamp(),
  }));
}

export async function updateEnrollmentTargetDate(
  uid: string,
  enrollmentId: string,
  targetCompletionDate: string | null
): Promise<void> {
  const ref = doc(db, 'users', uid, 'enrollments', enrollmentId);
  await updateDoc(ref, cleanFirestoreData({
    targetCompletionDate: targetCompletionDate || null,
    updatedAt: serverTimestamp(),
  }));
}

export async function resetEnrollmentProgress(
  uid: string,
  enrollmentId: string
): Promise<void> {
  const responsesCol = collection(db, 'users', uid, 'enrollments', enrollmentId, 'responses');
  const snap = await getDocs(responsesCol);
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));

  const enrollmentRef = doc(db, 'users', uid, 'enrollments', enrollmentId);
  await updateDoc(enrollmentRef, cleanFirestoreData({
    status: 'active',
    updatedAt: serverTimestamp(),
  }));
}

export async function deleteEnrollment(uid: string, enrollmentId: string): Promise<void> {
  const responsesCol = collection(db, 'users', uid, 'enrollments', enrollmentId, 'responses');
  const exportsCol = collection(db, 'users', uid, 'enrollments', enrollmentId, 'exports');

  const [respSnap, expSnap] = await Promise.all([getDocs(responsesCol), getDocs(exportsCol)]);
  await Promise.all([
    ...respSnap.docs.map((d) => deleteDoc(d.ref)),
    ...expSnap.docs.map((d) => deleteDoc(d.ref)),
  ]);

  const enrollmentRef = doc(db, 'users', uid, 'enrollments', enrollmentId);
  await deleteDoc(enrollmentRef);
}

export async function logWorkbookExport(params: {
  uid: string;
  enrollmentId: string;
  badgeVersion: string;
}): Promise<void> {
  const exportsCol = collection(
    db,
    'users',
    params.uid,
    'enrollments',
    params.enrollmentId,
    'exports'
  );
  await addDoc(exportsCol, {
    type: 'pdf',
    badgeVersion: params.badgeVersion,
    generatedAt: serverTimestamp(),
  });
}

export async function seedDemoPersonalManagement(uid: string): Promise<string> {
  const enrollmentId = await createEnrollment({
    uid,
    badgeId: 'personal-management',
    requirementVersion: '2026',
    counselor: {
      hasCounselor: true,
      name: 'Jordan Taylor',
      email: 'counselor.example@example.com',
      phone: '(555) 234-5678',
    },
  });

  const sampleResponses: Record<string, unknown> = {
    'pm-1': {
      parts: {
        'pm-1a': {
          text: '3-Season Backpacking Tent — Discussed capacity, weight, and budget limits with my parents.',
        },
        'pm-1b': {
          tableRows: [
            {
              id: 'r1',
              values: {
                option: 'TrailLite 2P (REI)',
                price: 249.0,
                warranty: '1-year satisfaction guarantee, 3.4 lbs',
              },
            },
            {
              id: 'r2',
              values: {
                option: 'SummitPro 2 (GearCo)',
                price: 215.0,
                warranty: 'Lifetime defect warranty, 3.8 lbs',
              },
            },
            {
              id: 'r3',
              values: {
                option: 'CampBasic 2 (BigBox)',
                price: 129.0,
                warranty: '90-day limited, 5.1 lbs, fiberglass poles',
              },
            },
          ],
        },
        'pm-1c': {
          text: 'SummitPro 2 offers the best long-term value because its aluminum poles and lifetime warranty outlast the budget model while costing $34 less than TrailLite 2P.',
        },
      },
    },
    'pm-2': {
      parts: {
        'pm-2a': {
          budgetEntries: [
            {
              id: 'b1',
              date: '2026-11-01',
              category: 'Income - Lawn Care',
              description: 'Neighbor yard cleanup',
              plannedAmount: 60,
              actualAmount: 65,
            },
            {
              id: 'b2',
              date: '2026-11-04',
              category: 'Savings',
              description: 'Transfer to Troop camp fund',
              plannedAmount: 30,
              actualAmount: 30,
            },
            {
              id: 'b3',
              date: '2026-11-09',
              category: 'Food & Snacks',
              description: 'After-school lunch',
              plannedAmount: 15,
              actualAmount: 12.4,
            },
            {
              id: 'b4',
              date: '2026-11-15',
              category: 'School Supplies',
              description: 'Graphing notebook & pens',
              plannedAmount: 12,
              actualAmount: 14.25,
            },
          ],
        },
        'pm-2b': {
          text: 'Tracking every purchase showed how small snacks add up. I earned $5 more than planned from yard work and stayed $2.60 under budget on food.',
        },
      },
    },
    'pm-4': {
      text: 'Saving sets money aside in low-risk accounts (like a bank savings account) for short-term goals and emergencies. Investing puts money into assets such as stocks, bonds, or index funds to grow wealth over longer periods while accepting market fluctuation risk.',
    },
  };

  for (const [reqId, responseData] of Object.entries(sampleResponses)) {
    const respRef = doc(db, 'users', uid, 'enrollments', enrollmentId, 'responses', reqId);
    await setDoc(respRef, cleanFirestoreData({
      requirementId: reqId,
      responseData,
      updatedAt: serverTimestamp(),
    }));
  }

  return enrollmentId;
}
