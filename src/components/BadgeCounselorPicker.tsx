import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { UserCheck, CheckCircle2 } from 'lucide-react';
import { auth, db } from '../firebase/config';

export interface BadgeCounselorPickerProps {
  badgeId: string;
  badgeName: string;
}

export const BadgeCounselorPicker: React.FC<BadgeCounselorPickerProps> = ({
  badgeId,
  badgeName,
}) => {
  const uid = auth.currentUser?.uid;
  const [connections, setConnections] = useState<any[]>([]);
  const [selectedConnId, setSelectedConnId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!uid || !badgeId) return;
    const unsub = onSnapshot(
      query(collection(db, 'counselorConnections'), where('scoutUid', '==', uid)),
      (snap) => {
        const active = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) }))
          .filter((c) => c.status === 'active' && c.counselorUid);
        setConnections(active);

        const alreadyAssigned = active.find(
          (c) => Array.isArray(c.assignedBadgeIds) && c.assignedBadgeIds.includes(badgeId)
        );
        if (alreadyAssigned && !selectedConnId) {
          setSelectedConnId(alreadyAssigned.id);
        }
      },
      () => {}
    );
    return () => unsub();
  }, [uid, badgeId]);

  if (!uid || connections.length === 0) {
    return null;
  }

  const assignedConn = connections.find(
    (c) => Array.isArray(c.assignedBadgeIds) && c.assignedBadgeIds.includes(badgeId)
  );

  async function handleAssign() {
    const conn = connections.find((c) => c.id === selectedConnId);
    if (!uid || !conn) return;

    setSaving(true);
    setSavedBanner(null);
    try {
      const existing: string[] = Array.isArray(conn.assignedBadgeIds)
        ? conn.assignedBadgeIds
        : [];
      const updated = Array.from(new Set([...existing, badgeId]));

      await setDoc(
        doc(db, 'counselorConnections', conn.id),
        {
          assignedBadgeIds: updated,
          badgeId,
          badgeName,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      await setDoc(
        doc(db, 'users', uid, 'badges', badgeId),
        {
          badgeId,
          badgeName,
          counselorUid: conn.counselorUid,
          counselorName: conn.counselorName || 'Merit Badge Counselor',
          counselorConnectionId: conn.id,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});

      await addDoc(collection(db, 'notifications'), {
        recipientUid: conn.counselorUid,
        type: 'badge_assigned',
        title: 'Scout Assigned Merit Badge',
        message: (conn.scoutName || 'A Scout') + ' added you as their Merit Badge Counselor for ' + badgeName + '.',
        read: false,
        createdAt: serverTimestamp(),
      });

      setSavedBanner('Assigned ' + (conn.counselorName || 'Counselor') + ' to ' + badgeName + '.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <UserCheck className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">Merit Badge Counselor</div>
            <div className="text-xs text-slate-500">
              {assignedConn
                ? ('Assigned to ' + (assignedConn.counselorName || 'Merit Badge Counselor'))
                : 'Add one of your linked Counselors to review this merit badge'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedConnId}
            onChange={(e) => setSelectedConnId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
          >
            <option value="">Choose linked Counselor...</option>
            {connections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.counselorName || c.counselorEmail || 'Counselor'}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={saving || !selectedConnId}
            onClick={() => void handleAssign()}
            className="rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {saving ? 'Adding...' : assignedConn ? 'Update Counselor' : 'Add Counselor'}
          </button>
        </div>
      </div>

      {savedBanner && (
        <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>{savedBanner}</span>
        </div>
      )}
    </div>
  );
};
