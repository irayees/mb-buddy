import {
  addDoc,
  collection,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { StructuredResponseValue, WorkbookRevisionEntry } from '../types/badge';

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

function truncate(text: string, max = 180): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1) + '…';
}

export function summarizeResponseValue(val?: StructuredResponseValue): string {
  if (!val) return '(empty)';
  const chunks: string[] = [];

  if (typeof val.text === 'string' && val.text.trim()) {
    chunks.push(truncate(val.text, 140));
  }
  if (val.numberValue !== null && val.numberValue !== undefined) {
    chunks.push(`Value: ${val.numberValue}`);
  }
  if (val.dateValue) {
    chunks.push(`Date: ${val.dateValue}`);
  }
  if (val.acknowledged) {
    chunks.push('Acknowledged / Completed');
  }
  if (Array.isArray(val.tableRows) && val.tableRows.length > 0) {
    const filledRows = val.tableRows.filter((r) =>
      Object.values(r.values || {}).some((v) => String(v ?? '').trim() !== '')
    ).length;
    chunks.push(`${filledRows} table row${filledRows === 1 ? '' : 's'}`);
  }
  if (Array.isArray(val.budgetEntries) && val.budgetEntries.length > 0) {
    chunks.push(`${val.budgetEntries.length} budget entr${val.budgetEntries.length === 1 ? 'y' : 'ies'}`);
  }
  if (Array.isArray(val.attachments) && val.attachments.length > 0) {
    chunks.push(`${val.attachments.length} attachment${val.attachments.length === 1 ? '' : 's'}`);
  }
  if (val.parts && typeof val.parts === 'object') {
    const partSummaries = Object.entries(val.parts)
      .map(([k, pv]) => {
        const s = summarizeResponseValue(pv);
        return s !== '(empty)' ? `${k}: ${truncate(s, 70)}` : '';
      })
      .filter(Boolean);
    if (partSummaries.length > 0) {
      chunks.push(truncate(partSummaries.join(' • '), 180));
    }
  }

  return chunks.length > 0 ? truncate(chunks.join(' | '), 200) : '(empty)';
}

export async function recordWorkbookRevision(params: {
  scoutUid: string;
  enrollmentId: string;
  requirementId: string;
  requirementNumber?: string;
  actorUid: string;
  actorName: string;
  actorRole: 'scout' | 'counselor';
  action: string;
  previousValue: string;
  newValue: string;
  previousResponseData?: StructuredResponseValue;
  newResponseData?: StructuredResponseValue;
}): Promise<void> {
  const colRef = collection(
    db,
    'users',
    params.scoutUid,
    'enrollments',
    params.enrollmentId,
    'revisions'
  );
  await addDoc(
    colRef,
    cleanFirestoreData({
      requirementId: params.requirementId,
      requirementNumber: params.requirementNumber || params.requirementId,
      actorUid: params.actorUid,
      actorName: params.actorName || (params.actorRole === 'counselor' ? 'Counselor' : 'Scout'),
      actorRole: params.actorRole,
      action: params.action,
      previousValue: params.previousValue || '(empty)',
      newValue: params.newValue || '(empty)',
      ...(params.previousResponseData ? { previousResponseData: params.previousResponseData } : {}),
      ...(params.newResponseData ? { newResponseData: params.newResponseData } : {}),
      createdAt: serverTimestamp(),
    })
  );
}

function toMillis(ts: any): number {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  if (typeof ts === 'string') return Date.parse(ts) || 0;
  return 0;
}

export function subscribeToWorkbookRevisions(
  scoutUid: string,
  enrollmentId: string,
  onData: (entries: WorkbookRevisionEntry[]) => void,
  onError?: (err: Error) => void
) {
  const colRef = collection(db, 'users', scoutUid, 'enrollments', enrollmentId, 'revisions');
  return onSnapshot(
    colRef,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<WorkbookRevisionEntry, 'id'>) }))
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}
