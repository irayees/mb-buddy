import { useMemo, useState } from 'react';
import { Award, BookOpen, ExternalLink, Search } from 'lucide-react';
import { BADGE_CATEGORIES, BADGE_LIST } from '../data/badges';
import { LEARNING_RESOURCES } from '../data/resources';
import { BadgeArtwork } from '../components/BadgeArtwork';

export function LibraryPage() {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const libraryItems = useMemo(
    () => LEARNING_RESOURCES.filter((r) => r.category === 'library'),
    []
  );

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
        badge.description.toLowerCase().includes(q)
      );
    });
  }, [search, selectedCategory]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Merit Badge Library</h1>
        <p className="text-sm text-slate-600 mt-1">
          Official Scouting.org pamphlet references and study guides for all {BADGE_LIST.length} merit badges.
        </p>
      </header>

      <div className="space-y-3">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search merit badge pamphlets & guides..."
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
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {filteredBadges.map((badge) => {
          const item = libraryItems.find((i) => i.badgeId === badge.id);
          const url = item?.url ?? badge.officialPageUrl;

          return (
            <div
              key={badge.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2.5">
                <div className="flex items-center gap-3">
                  <BadgeArtwork
                    src={badge.imageUrl}
                    alt={badge.name}
                    size="sm"
                    isEagleRequired={badge.isEagleRequired}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="text-sm font-bold text-slate-900 truncate">{badge.name}</h2>
                      {badge.isEagleRequired && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          <Award className="h-2.5 w-2.5" /> Eagle
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">{badge.category}</div>
                  </div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{badge.description}</p>
              </div>

              {url && (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline pt-1"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Open Official Guide on Scouting.org
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
