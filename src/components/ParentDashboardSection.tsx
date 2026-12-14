import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { Users, UserPlus, ShieldCheck, CheckCircle2, Clock } from 'lucide-react';
import { db } from '../firebase/config';

export interface ParentDashboardSectionProps {
  parentUid: string;
  parentName: string;
  parentEmail: string;
  parentMemberId?: string;
}

export const ParentDashboardSection: React.FC<ParentDashboardSectionProps> = ({
  parentUid,
  parentName,
  parentEmail,
}) => {
  const [linkedConnections, setLinkedConnections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [scoutMemberId, setScoutMemberId] = useState('');
  const [scoutFirstName, setScoutFirstName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    const normalizedEmail = (parentEmail || '').trim().toLowerCase();
    if (!normalizedEmail && !parentUid) {
      setLinkedConnections([]);
      setLoading(false);
      return;
    }

    const q = normalizedEmail
      ? query(
          collection(db, 'counselorConnections'),
          where('coAdultEmails', 'array-contains', normalizedEmail)
        )
      : query(
          collection(db, 'counselorConnections'),
          where('parentUid', '==', parentUid)
        );

    const unsub = onSnapshot(
      q,
      (snap) => {
        setLinkedConnections(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return () => unsub();
  }, [parentUid, parentEmail]);

  async function handleLinkChild(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const cleanId = scoutMemberId.trim();
    const cleanFirst = scoutFirstName.trim();
    if (!cleanId || !cleanFirst) {
      setError('Both your Scout’s Scouting America Member ID and First Name are required.');
      return;
    }

    setSubmitting(true);
    try {
      const usersSnap = await getDocs(
        query(collection(db, 'users'), where('memberId', '==', cleanId), limit(5))
      );

      const matchedDoc = usersSnap.docs.find((d) => {
        const data = d.data();
        const dbFirst = String(data.firstName || '').trim().toLowerCase();
        return dbFirst === cleanFirst.toLowerCase();
      });

      if (!matchedDoc) {
        setError(
          'No Scout account matched that Member ID and name. Please verify both with your Scout.'
        );
        setSubmitting(false);
        return;
      }

      const scoutDoc = matchedDoc;

      await addDoc(collection(db, 'connectionRequests'), {
        type: 'parent_link',
        fromUid: parentUid,
        fromName: parentName || parentEmail || 'Parent / Guardian',
        fromEmail: (parentEmail || '').trim().toLowerCase(),
        toUid: scoutDoc.id,
        scoutUid: scoutDoc.id,
        scoutName: '',
        scoutMemberId: cleanId,
        status: 'pending',
        createdAt: serverTimestamp(),
      });

      await addDoc(collection(db, 'notifications'), {
        recipientUid: scoutDoc.id,
        type: 'parent_link_request',
        title: 'Parent / Guardian Link Request',
        message: `${parentName || parentEmail || 'A Parent/Guardian'} requested to link as your parent/guardian.`,
        read: false,
        createdAt: serverTimestamp(),
      });

      setSuccess('Link request sent for Member ID #' + cleanId + '. Once approved in their Inbox, their merit badge threads will appear here.');
      setScoutMemberId('');
      setScoutFirstName('');
      setShowLinkForm(false);
    } catch (err: any) {
      setError(err?.message || 'Unable to send link request.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Linked Scouts &amp; Two-Deep Threads</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Monitor your child’s merit badge progress and Counselor conversations under Two-Deep Leadership.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowLinkForm((prev) => !prev);
            setError(null);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
        >
          <UserPlus className="h-4 w-4" />
          <span>Link a Scout</span>
        </button>
      </div>

      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {success}
        </div>
      )}

      {showLinkForm && (
        <form
          onSubmit={handleLinkChild}
          className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
        >
          <div className="text-xs font-semibold text-slate-800">Link Your Child’s Account</div>
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Scout’s Scouting America Member ID *
              </label>
              <input
                type="text"
                required
                value={scoutMemberId}
                onChange={(e) => setScoutMemberId(e.target.value)}
                placeholder="e.g., 137482910"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Scout First Name *
              </label>
              <input
                type="text"
                required
                value={scoutFirstName}
                onChange={(e) => setScoutFirstName(e.target.value)}
                placeholder="e.g., Alex"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowLinkForm(false)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {submitting ? 'Sending Request...' : 'Send Link Request'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Loading linked Scouts...
        </div>
      ) : linkedConnections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 p-8 text-center">
          <Users className="mx-auto h-9 w-9 text-slate-400" />
          <h3 className="mt-2.5 text-sm font-bold text-slate-900">No Scouts linked yet</h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
            Link your child using their Scouting America Member ID, or ask their Merit Badge Counselor to copy your email onto their badge workbook thread.
          </p>
          <button
            type="button"
            onClick={() => {
              setShowLinkForm(true);
              setError(null);
            }}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <UserPlus className="h-4 w-4" />
            <span>Link Child</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {linkedConnections.map((conn) => {
            const isActive = conn.status === 'active' || conn.status === 'connected';
            return (
              <div
                key={conn.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {isActive ? conn.scoutName || 'Connected Scout' : 'Pending Scout'}
                    </span>
                    {conn.scoutMemberId && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        ID #{conn.scoutMemberId}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Counselor: <span className="font-medium text-slate-700">{conn.counselorName || 'Assigned Counselor'}</span>
                    {conn.badgeName ? ` • Badge: ${conn.badgeName}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {isActive && conn.scoutUid && (
                    <a
                      href={`/counselor/scout/${conn.scoutUid}`}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                    >
                      View Workbook
                    </a>
                  )}
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                    {isActive ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Two-Deep Active
                      </>
                    ) : (
                      <>
                        <Clock className="h-3.5 w-3.5" /> Pending Approval
                      </>
                    )}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
