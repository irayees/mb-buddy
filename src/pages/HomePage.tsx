import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ChevronRight, Sparkles, Trash2 } from 'lucide-react';
import { collection, getDocs } from 'firebase/firestore';
import { BADGE_CATALOG } from '../data/badges';
import { useAuth } from '../hooks/useAuth';
import {
  deleteEnrollment,
  listUserEnrollments,
  seedDemoPersonalManagement,
} from '../services/enrollmentService';
import { BadgeEnrollment, RequirementResponseDoc } from '../types/badge';
import { ScoutProfile } from '../types/user';
import { calculateEnrollmentProgress, formatFirestoreTimestamp } from '../utils/progress';
import { BadgeArtwork } from '../components/BadgeArtwork';
import { db } from '../firebase/config';

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 18) return 'Good afternoon';
  return 'Good evening';
}

export function HomePage({ profile }: { profile: ScoutProfile }) {
  const { user } = useAuth();
  const [enrollments, setEnrollments] = useState<BadgeEnrollment[]>([]);
  const [responsesByEnrollment, setResponsesByEnrollment] = useState<
    Record<string, Record<string, RequirementResponseDoc>>
  >({});
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const list = await listUserEnrollments(user.uid);
      setEnrollments(list);

      const map: Record<string, Record<string, RequirementResponseDoc>> = {};
      await Promise.all(
        list.map(async (enr) => {
          const respSnap = await getDocs(
            collection(db, 'users', user.uid, 'enrollments', enr.id, 'responses')
          );
          const inner: Record<string, RequirementResponseDoc> = {};
          respSnap.forEach((d) => {
            inner[d.id] = d.data() as RequirementResponseDoc;
          });
          map[enr.id] = inner;
        })
      );
      setResponsesByEnrollment(map);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  const handleSeedDemo = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      await seedDemoPersonalManagement(user.uid);
      await loadData();
    } finally {
      setSeeding(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!user || !deleteTarget) return;
    setDeleting(true);
    try {
      await deleteEnrollment(user.uid, deleteTarget.id);
      setEnrollments((prev) => prev.filter((e) => e.id !== deleteTarget.id));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {getGreeting()}, {profile.firstName}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {profile.troopNumber ? `Troop ${profile.troopNumber}` : 'Active Merit Badge Workbooks'}
            {profile.council ? ` • ${profile.council}` : ''}
          </p>
        </div>

        <Link
          to="/badges/start"
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-800 shrink-0"
        >
          <Plus className="h-4 w-4" />
          Start Badge
        </Link>
      </header>

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading your merit badges…</div>
      ) : enrollments.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <Sparkles className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900">No merit badges started yet</h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Choose from available merit badges to organize notes, logs, budgets, and export a clean PDF workbook for your counselor.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            <Link
              to="/badges/start"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              <Plus className="h-4 w-4" /> Browse available merit badges
            </Link>
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedDemo}
              className="w-full sm:w-auto rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {seeding ? 'Loading Sample…' : 'Load Sample Personal Management Workbook'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {enrollments.map((enr) => {
            const badge = BADGE_CATALOG[enr.badgeId];
            if (!badge) return null;
            const version = badge.versions[enr.requirementVersion];
            const progress = calculateEnrollmentProgress(
              version?.requirements ?? [],
              responsesByEnrollment[enr.id] ?? {}
            );
            const updatedStr = formatFirestoreTimestamp(enr.updatedAt);

            return (
              <div
                key={enr.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-emerald-500 transition flex items-center gap-3"
              >
                <div className="flex items-center gap-4 flex-1 min-w-0">
                  <Link to={`/badges/${enr.badgeId}`} className="shrink-0">
                    <BadgeArtwork
                      src={badge.imageUrl}
                      alt={badge.name}
                      size="md"
                      isEagleRequired={badge.isEagleRequired}
                    />
                  </Link>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={`/badges/${enr.badgeId}`}
                        className="font-semibold text-slate-900 hover:text-emerald-700 truncate transition"
                      >
                        {badge.name}
                      </Link>
                      <Link
                        to={`/badges/${enr.badgeId}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 shrink-0"
                      >
                        <span>Continue Workbook ({progress.percentage}%)</span>
                        <ChevronRight className="h-4 w-4" />
                      </Link>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mt-0.5">
                      <span>
                        {progress.completed} of {progress.total} filled
                      </span>
                      {enr.counselor?.hasCounselor && enr.counselor.name && (
                        <Link
                          to="/counselor"
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 transition"
                        >
                          Counselor: {enr.counselor.name}
                        </Link>
                      )}
                      {enr.targetCompletionDate && <span>• Goal: {enr.targetCompletionDate}</span>}
                      {updatedStr && <span>• {updatedStr}</span>}
                    </div>
                    <Link to={`/badges/${enr.badgeId}`} className="block mt-2">
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-600 transition-all"
                          style={{ width: `${progress.percentage}%` }}
                        />
                      </div>
                    </Link>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setDeleteTarget({ id: enr.id, name: badge.name })}
                  aria-label={`Delete ${badge.name}`}
                  title={`Delete ${badge.name}`}
                  className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Delete {deleteTarget.name} Workbook?
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              This permanently removes your {deleteTarget.name} enrollment and all saved responses from your account. This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting ? 'Deleting…' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
