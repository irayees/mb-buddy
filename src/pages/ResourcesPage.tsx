import { useMemo, useState } from 'react';
import { Award, ChevronDown, ChevronUp, ExternalLink, Search, ShieldCheck } from 'lucide-react';
import { BADGE_CATEGORIES, BADGE_LIST } from '../data/badges';
import { GLOBAL_SCOUTING_RESOURCES, LEARNING_RESOURCES } from '../data/resources';
import { BadgeArtwork } from '../components/BadgeArtwork';

export function ResourcesPage() {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [expandedBadgeId, setExpandedBadgeId] = useState<string | null>('personal-management');

  const filteredBadges = useMemo(() => {
    const q = search.trim().toLowerCase();
    return BADGE_LIST.filter((badge) => {
      if (selectedCategory === 'Eagle Required' && !badge.isEagleRequired) return false;
      if (
        selectedCategory !== 'All' &&
        selectedCategory !== 'Eagle Required' &&
        badge.category !== selectedCategory
      ) {
        return false;
      }
      if (!q) return true;
      return (
        badge.name.toLowerCase().includes(q) ||
        badge.description.toLowerCase().includes(q) ||
        (badge.category ?? '').toLowerCase().includes(q)
      );
    });
  }, [search, selectedCategory]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Official Scouting.org Resources</h1>
        <p className="text-sm text-slate-600 mt-1">
          Direct links to official Scouting America merit badge pages, requirement-specific references, and Guide to Advancement standards.
        </p>
      </header>

      {/* Official Scouting America Policy & Advancement Guides */}
      <section className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800">
          <ShieldCheck className="h-4 w-4" />
          Official Scouting America Policies & Advancement Hubs
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {GLOBAL_SCOUTING_RESOURCES.map((item) => (
            <a
              key={item.id}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-2xl border border-slate-200 bg-white p-4 hover:border-emerald-500 transition space-y-1.5 block"
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold text-sm text-slate-900">{item.title}</h2>
                <ExternalLink className="h-4 w-4 text-emerald-700 shrink-0" />
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>
            </a>
          ))}
        </div>
      </section>

      {/* Search & Category Filter */}
      <section className="space-y-3 pt-2">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search official Scouting.org links by merit badge name or topic..."
            className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {BADGE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                selectedCategory === cat
                  ? 'bg-emerald-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="text-xs font-medium text-slate-500">
          Showing {filteredBadges.length} of {BADGE_LIST.length} merit badges • Tap any badge to view requirement-by-requirement Scouting.org links
        </div>
      </section>

      {/* Per-Badge Official Requirement Resource Accordion */}
      <div className="space-y-2.5">
        {filteredBadges.map((badge) => {
          const isExpanded = expandedBadgeId === badge.id;
          const reqResources = LEARNING_RESOURCES.filter(
            (r) => r.badgeId === badge.id && r.category === 'resource' && r.requirementNumber
          );
          const officialHubUrl =
            badge.officialPageUrl ?? `https://www.scouting.org/merit-badges/${badge.slug}/`;

          return (
            <div
              key={badge.id}
              className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setExpandedBadgeId(isExpanded ? null : badge.id)}
                className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <BadgeArtwork
                    src={badge.imageUrl}
                    alt={badge.name}
                    size="sm"
                    isEagleRequired={badge.isEagleRequired}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{badge.name}</span>
                      {badge.isEagleRequired && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          <Award className="h-2.5 w-2.5" /> Eagle
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      {badge.category} • {reqResources.length} requirement references
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={officialHubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    Scouting.org <ExternalLink className="h-3 w-3" />
                  </a>
                  {isExpanded ? (
                    <ChevronUp className="h-4 w-4 text-slate-500" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-500" />
                  )}
                </div>
              </button>

              {isExpanded && (
                <div className="border-t border-slate-100 bg-slate-50/60 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-slate-600">{badge.description}</p>
                    <a
                      href={officialHubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      Open Official {badge.name} Page on Scouting.org{' '}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>

                  <div className="space-y-2">
                    {reqResources.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="space-y-0.5">
                          <div className="text-xs font-bold text-slate-900">{item.title}</div>
                          <p className="text-xs text-slate-600">{item.description}</p>
                        </div>
                        {item.url && (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline shrink-0"
                          >
                            Open Link <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
