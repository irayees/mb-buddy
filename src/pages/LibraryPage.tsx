import { Award, ExternalLink } from 'lucide-react';
import { BADGE_LIST } from '../data/badges';
import { BadgeArtwork } from '../components/BadgeArtwork';

export function LibraryPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Merit Badge Library</h1>
        <p className="text-sm text-slate-600 mt-1">
          Official free downloadable merit badge pamphlets and digital resource guides.
        </p>
      </header>

      <div className="space-y-4">
        {BADGE_LIST.map((badge) => (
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
                </div>
                <p className="text-xs text-slate-600 mt-1">{badge.description}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1 text-xs">
              {badge.pamphletPdfUrl && (
                <a
                  href={badge.pamphletPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 font-semibold text-white hover:bg-emerald-800"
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
              {badge.scoutShopUrl && (
                <a
                  href={badge.scoutShopUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Scout Shop <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
