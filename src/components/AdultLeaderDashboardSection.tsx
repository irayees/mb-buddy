import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { ShieldCheck, Clock, BookOpen } from 'lucide-react';
import { db } from '../firebase/config';

export interface AdultLeaderDashboardSectionProps {
  leaderUid: string;
  leaderName: string;
  leaderEmail: string;
}

export const AdultLeaderDashboardSection: React.FC<AdultLeaderDashboardSectionProps> = ({
  leaderEmail,
}) => {
  const [sharedWorkbooks, setSharedWorkbooks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const normalizedEmail = (leaderEmail || '').trim().toLowerCase();
    if (!normalizedEmail) {
      setSharedWorkbooks([]);
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, 'counselorConnections'),
      where('coAdultEmails', 'array-contains', normalizedEmail)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        setSharedWorkbooks(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return () => unsub();
  }, [leaderEmail]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900">Two-Deep Leadership Workbooks</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Workbooks where a Scout or Merit Badge Counselor has copied you as a Two-Deep adult participant.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Loading shared workbooks...
        </div>
      ) : sharedWorkbooks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 p-8 text-center">
          <BookOpen className="mx-auto h-9 w-9 text-slate-400" />
          <h3 className="mt-2.5 text-sm font-bold text-slate-900">
            No workbooks shared with you yet
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
            Wait to be added to a workbook by a Scout or Merit Badge Counselor. Once your email
            {leaderEmail ? ` (${leaderEmail})` : ''} is copied onto a merit badge thread for Two-Deep Leadership, it will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {sharedWorkbooks.map((conn) => {
            const isActive = conn.status === 'active' || conn.status === 'connected';
            return (
              <div
                key={conn.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {isActive ? conn.scoutName || 'Scout' : 'Pending Scout'}{' '}
                    {conn.badgeName ? `— ${conn.badgeName}` : ''}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Counselor: <span className="font-medium text-slate-700">{conn.counselorName || 'Merit Badge Counselor'}</span>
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
                        <ShieldCheck className="h-3.5 w-3.5" /> Two-Deep Copied
                      </>
                    ) : (
                      <>
                        <Clock className="h-3.5 w-3.5" /> Pending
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
