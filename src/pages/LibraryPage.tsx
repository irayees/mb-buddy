import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Award, CheckCircle2, ExternalLink } from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { BADGE_LIST } from '../data/badges';
import { BadgeArtwork } from '../components/BadgeArtwork';
import { db } from '../firebase/config';
import { useAuth } from '../hooks/useAuth';
import { normalizeBadgeId } from '../utils/badgeMatching';

export function LibraryPage() {
  const { user } = useAuth();
  const [startedBadgeIds, setStartedBadgeIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!user?.uid) {
      setStartedBadgeIds(new Set());
      return;
    }
    const unsub = onSnapshot(
      collection(db, 'users', user.uid, 'enrollments'),
      (snap) => {
        const next = new Set<string>();
        snap.docs.forEach((d) => {
          const raw = d.data() as { badgeId?: string };
          const norm = normalizeBadgeId(raw.badgeId || d.id);
          if (norm) next.add(norm);
        });
        setStartedBadgeIds(next);
      },
      () => {}
    );
    return () => unsub();
  }, [user?.uid]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Merit Badge Library</h1>
        <p className="text-sm text-slate-600 mt-1">
          Official free downloadable merit badge pamphlets, digital resource guides, and direct workbook access.
        </p>
      </header>

      <div className="space-y-4">
        {BADGE_LIST.map((badge) => {
          const isStarted = startedBadgeIds.has(normalizeBadgeId(badge.id));
          return (
            <section
              key={badge.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
            >
              <div className="flex items-center gap-3.5">
                <BadgeArtwork
                  src={badge.imageUrl}
                  alt={badge.name}
                  size="md"
                  isEagleRequired={badge.isEagleRequired}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">{badge.name}</h2>
                    {badge.isEagleRequired && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        <Award className="h-2.5 w-2.5" /> Eagle Required
                      </span>
                    )}
                    {isStarted && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        <CheckCircle2 className="h-2.5 w-2.5" /> Started
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{badge.description}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1 text-xs">
                {isStarted ? (
                  <Link
                    to={`/badges/${badge.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 font-semibold text-white hover:bg-emerald-800"
                  >
                    <span>Continue Workbook</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                ) : (
                  <Link
                    to={`/badges/start?badge=${badge.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 font-semibold text-white hover:bg-emerald-800"
                  >
                    <span>Start Workbook</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
                {badge.pamphletPdfUrl && (
                  <a
                    href={badge.pamphletPdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    Download Free Pamphlet (PDF) <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                {badge.digitalResourceGuideUrl && (
                  <a
                    href={badge.digitalResourceGuideUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    Digital Resource Guide <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
