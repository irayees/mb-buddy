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
import { UserCheck, CheckCircle2, X } from 'lucide-react';
import { auth, db } from '../firebase/config';

export interface BadgeCounselorPickerProps {
  badgeId: string;
  badgeName: string;
}

function getConnBadgeIds(c: any): string[] {
  const raw = [
    ...(Array.isArray(c?.assignedBadgeIds) ? c.assignedBadgeIds : []),
    ...(Array.isArray(c?.badgeIds) ? c.badgeIds : []),
  ];
  return Array.from(new Set(raw.filter(Boolean)));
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

        const alreadyAssigned = active.find((c) => getConnBadgeIds(c).includes(badgeId));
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

  const assignedConn = connections.find((c) => getConnBadgeIds(c).includes(badgeId));

  async function handleAssign() {
    const conn = connections.find((c) => c.id === selectedConnId);
    if (!uid || !conn) return;

    setSaving(true);
    setSavedBanner(null);
    try {
      const existingIds = getConnBadgeIds(conn);
      const updatedIds = Array.from(new Set([...existingIds, badgeId]));
      const existingNames: string[] = Array.isArray(conn.assignedBadgeNames)
        ? conn.assignedBadgeNames
        : Array.isArray(conn.badgeNames)
        ? conn.badgeNames
        : [];
      const updatedNames = Array.from(new Set([...existingNames, badgeName]));

      await setDoc(
        doc(db, 'counselorConnections', conn.id),
        {
          assignedBadgeIds: updatedIds,
          assignedBadgeNames: updatedNames,
          badgeIds: updatedIds,
          badgeNames: updatedNames,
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
        message:
          (conn.scoutName || 'A Scout') +
          ' added you as their Merit Badge Counselor for ' +
          badgeName +
          '.',
        read: false,
        createdAt: serverTimestamp(),
      });

      setSavedBanner('Assigned ' + (conn.counselorName || 'Counselor') + ' to ' + badgeName + '.');
    } finally {
      setSaving(false);
    }
  }

  async function handleUnassign(conn: any) {
    if (!uid || !conn) return;
    setSaving(true);
    setSavedBanner(null);
    try {
      const updatedIds = getConnBadgeIds(conn).filter((id) => id !== badgeId);
      const existingNames: string[] = Array.isArray(conn.assignedBadgeNames)
        ? conn.assignedBadgeNames
        : Array.isArray(conn.badgeNames)
        ? conn.badgeNames
        : [];
      const updatedNames = existingNames.filter((n) => n !== badgeName);

      await setDoc(
        doc(db, 'counselorConnections', conn.id),
        {
          assignedBadgeIds: updatedIds,
          assignedBadgeNames: updatedNames,
          badgeIds: updatedIds,
          badgeNames: updatedNames,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      setSelectedConnId('');
      setSavedBanner('Removed ' + (conn.counselorName || 'Counselor') + ' from ' + badgeName + '.');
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
                ? 'Assigned to ' + (assignedConn.counselorName || 'Merit Badge Counselor')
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
            {saving ? 'Saving...' : assignedConn ? 'Update Counselor' : 'Add Counselor'}
          </button>
          {assignedConn && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleUnassign(assignedConn)}
              title="Unassign Counselor from this badge"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" />
              <span>Unlink</span>
            </button>
          )}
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
