import { useMemo, useState } from 'react';
import { Award, ExternalLink, FileText, Globe, Video } from 'lucide-react';
import { BADGE_LIST } from '../data/badges';
import { LEARNING_RESOURCES } from '../data/resources';
import { BadgeArtwork } from '../components/BadgeArtwork';

export function ResourcesPage() {
  const [selectedSlug, setSelectedSlug] = useState<string>(BADGE_LIST[0].slug);

  const activeBadge = useMemo(
    () => BADGE_LIST.find((b) => b.slug === selectedSlug) ?? BADGE_LIST[0],
    [selectedSlug]
  );

  const badgeResources = useMemo(
    () =>
      LEARNING_RESOURCES.filter(
        (r) => r.badgeId === activeBadge.id && r.category === 'resource'
      ),
    [activeBadge.id]
  );

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Requirement Resources</h1>
        <p className="text-sm text-slate-600 mt-1">
          Videos, websites, and official links organized by requirement for each active merit badge.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {BADGE_LIST.map((b) => (
          <button
            key={b.slug}
            type="button"
            onClick={() => setSelectedSlug(b.slug)}
            className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition ${
              activeBadge.slug === b.slug
                ? 'bg-emerald-700 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {b.name}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-3.5">
          <BadgeArtwork
            src={activeBadge.imageUrl}
            alt={activeBadge.name}
            size="md"
            isEagleRequired={activeBadge.isEagleRequired}
          />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">{activeBadge.name}</h2>
              {activeBadge.isEagleRequired && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                  <Award className="h-3 w-3" /> Eagle Required
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap gap-3 text-xs">
              {activeBadge.digitalResourceGuideUrl && (
                <a
                  href={activeBadge.digitalResourceGuideUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                >
                  Digital Resource Guide <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {activeBadge.pamphletPdfUrl && (
                <a
                  href={activeBadge.pamphletPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                >
                  Free Merit Badge Pamphlet (PDF) <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          {badgeResources.map((res) => {
            const Icon =
              res.resourceType === 'video'
                ? Video
                : res.resourceType === 'pdf'
                ? FileText
                : Globe;
            return (
              <div
                key={res.id}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-emerald-700 shrink-0" />
                    <h3 className="font-semibold text-xs sm:text-sm text-slate-900">{res.title}</h3>
                  </div>
                  <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600 shrink-0">
                    {res.requirementNumber}
                  </span>
                </div>
                <p className="text-xs text-slate-600 line-clamp-2">{res.description}</p>
                {res.url && (
                  <a
                    href={res.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Open {res.source} <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
