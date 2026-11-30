import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Plus, Sparkles } from 'lucide-react';
import { BADGE_CATALOG } from '../data/badges';
import { useAuth } from '../hooks/useAuth';
import {
  listUserEnrollments,
  seedDemoPersonalManagement,
} from '../services/enrollmentService';
import { BadgeEnrollment, RequirementResponseDoc } from '../types/badge';
import { ScoutProfile } from '../types/user';
import { calculateEnrollmentProgress, formatFirestoreTimestamp } from '../utils/progress';
import { BadgeArtwork } from '../components/BadgeArtwork';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase/config';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function HomePage({ profile }: { profile: ScoutProfile }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [enrollments, setEnrollments] = useState<BadgeEnrollment[]>([]);
  const [progressMap, setProgressMap] = useState<
    Record<string, { completed: number; total: number; percentage: number }>
  >({});
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    (async () => {
      setLoading(true);
      try {
        const list = await listUserEnrollments(user.uid);
        if (cancelled) return;
        setEnrollments(list);

        const nextProg: Record<string, { completed: number; total: number; percentage: number }> = {};
        for (const enr of list) {
          const badge = BADGE_CATALOG[enr.badgeId];
          const version = badge?.versions[enr.requirementVersion];
          if (!version) continue;

          const respSnap = await getDocs(
            collection(db, 'users', user.uid, 'enrollments', enr.id, 'responses')
          );
          const respMap: Record<string, RequirementResponseDoc> = {};
          respSnap.forEach((d) => {
            respMap[d.id] = d.data() as RequirementResponseDoc;
          });
          nextProg[enr.id] = calculateEnrollmentProgress(version.requirements, respMap);
        }
        if (!cancelled) setProgressMap(nextProg);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleLoadDemo = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      const id = await seedDemoPersonalManagement(user.uid);
      navigate(`/badges/${id}`);
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-medium text-slate-500">
          {profile.troopNumber ? `Troop ${profile.troopNumber}` : 'Scout Workbook'}
        </p>
        <h1 className="text-2xl font-bold text-slate-900">
          {getGreeting()}, {profile.firstName || 'Scout'}
        </h1>
      </header>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">My Merit Badges</h2>
          <Link
            to="/badges/start"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            <Plus className="h-4 w-4" /> Start Merit Badge
          </Link>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading badges…
          </div>
        ) : enrollments.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-4">
            <p className="text-base font-medium text-slate-800">
              You haven’t started a merit badge yet.
            </p>
            <p className="text-sm text-slate-500 max-w-sm mx-auto">
              Choose a merit badge to track requirements, save notes and photos, and generate a formatted PDF workbook.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-3 pt-1">
              <Link
                to="/badges/start"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                <Plus className="h-4 w-4" /> Start your first merit badge
              </Link>
              <button
                type="button"
                disabled={seeding}
                onClick={handleLoadDemo}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Sparkles className="h-4 w-4 text-emerald-700" />
                {seeding ? 'Creating sample…' : 'Load Sample Personal Management'}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {enrollments.map((enr) => {
              const badge = BADGE_CATALOG[enr.badgeId];
              if (!badge) return null;
              const prog = progressMap[enr.id] ?? { completed: 0, total: 0, percentage: 0 };
              const lastWorked = formatFirestoreTimestamp(enr.updatedAt);

              return (
                <Link
                  key={enr.id}
                  to={`/badges/${enr.id}`}
                  className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-emerald-500 transition"
                >
                  <div className="flex items-center gap-4">
                    <BadgeArtwork src={badge.imageUrl} alt={badge.name} size="md" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-semibold text-slate-900 truncate">{badge.name}</h3>
                        <span className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 shrink-0">
                          Continue <ArrowRight className="h-4 w-4" />
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        {prog.percentage}% complete • {prog.completed} of {prog.total} items
                        {lastWorked ? ` • Updated ${lastWorked}` : ''}
                      </div>
                      <div className="mt-2.5 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-600 transition-all"
                          style={{ width: `${prog.percentage}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
