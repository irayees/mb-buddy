import { useMemo, useState } from 'react';
import { Award, ExternalLink, FileText, Globe, Search, Video } from 'lucide-react';
import { BADGE_LIST } from '../data/badges';
import { LEARNING_RESOURCES } from '../data/resources';
import { BadgeArtwork } from '../components/BadgeArtwork';
import { parseResourceLink } from '../utils/urlDisplay';

export function ResourcesPage() {
  const [selectedSlug, setSelectedSlug] = useState<string>(BADGE_LIST[0]?.slug ?? '');
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'video' | 'website' | 'pdf'>('all');

  const activeBadge = useMemo(
    () => BADGE_LIST.find((b) => b.slug === selectedSlug) ?? BADGE_LIST[0],
    [selectedSlug]
  );

  const badgeResources = useMemo(() => {
    const q = query.trim().toLowerCase();
    return LEARNING_RESOURCES.filter((r) => {
      if (r.badgeId !== activeBadge?.id || r.category !== 'resource') return false;
      if (typeFilter !== 'all' && r.resourceType !== typeFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.source.toLowerCase().includes(q) ||
        (r.requirementNumber ?? '').toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
      );
    });
  }, [activeBadge?.id, query, typeFilter]);

  if (!activeBadge) return null;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Requirement Resources</h1>
        <p className="text-sm text-slate-600 mt-1">
          Direct videos, websites, and documents organized by requirement — showing each page’s real title and site.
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
            <div className="mt-1.5 flex flex-wrap gap-3 text-xs">
              {activeBadge.pamphletPdfUrl && (
                <a
                  href={activeBadge.pamphletPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                >
                  {activeBadge.name} Pamphlet (PDF on scouting.org) <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {activeBadge.digitalResourceGuideUrl && (
                <a
                  href={activeBadge.digitalResourceGuideUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                >
                  Digital Resource Guide (scouting.org) <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by page title, site, or requirement..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs sm:text-sm focus:bg-white focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div className="flex gap-1.5">
            {(['all', 'video', 'website', 'pdf'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`rounded-xl px-3 py-2 text-xs font-semibold capitalize transition ${
                  typeFilter === t
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t === 'all' ? 'All' : t === 'pdf' ? 'Docs/PDF' : `${t}s`}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          {badgeResources.length === 0 && (
            <p className="text-xs text-slate-500 py-4 text-center">No matching resources found.</p>
          )}
          {badgeResources.map((res) => {
            if (!res.url) return null;
            const parsed = parseResourceLink(res.title, res.url, res.resourceType);
            const Icon =
              parsed.kind === 'video' ? Video : parsed.kind === 'pdf' ? FileText : Globe;

            return (
              <a
                key={res.id}
                href={res.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 hover:border-emerald-500 hover:bg-emerald-50/30 transition space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <h3 className="font-semibold text-xs sm:text-sm text-slate-900">
                        {parsed.cleanTitle}
                      </h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span className="font-medium text-emerald-800">{parsed.domain}</span>
                        <span>•</span>
                        <span className="capitalize">{parsed.kind}</span>
                      </div>
                    </div>
                  </div>
                  <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600 shrink-0">
                    {res.requirementNumber}
                  </span>
                </div>
                <p className="text-xs text-slate-600 line-clamp-2 pl-6">{res.description}</p>
                <div className="pl-6 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <span>{parsed.actionLabel}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </div>
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
}
