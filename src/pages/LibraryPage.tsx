import { BookOpen } from 'lucide-react';
import { BADGE_LIST } from '../data/badges';
import { LEARNING_RESOURCES } from '../data/resources';
import { BadgeArtwork } from '../components/BadgeArtwork';

export function LibraryPage() {
  const libraryItems = LEARNING_RESOURCES.filter((r) => r.category === 'library');

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Library</h1>
        <p className="text-sm text-slate-600 mt-1">
          Merit badge pamphlets and substantive reference materials organized by badge.
        </p>
      </header>

      {BADGE_LIST.map((badge) => {
        const items = libraryItems.filter((i) => i.badgeId === badge.id);
        return (
          <section key={badge.id} className="space-y-3">
            <div className="flex items-center gap-3">
              <BadgeArtwork src={badge.imageUrl} alt={badge.name} size="sm" />
              <h2 className="text-base font-bold text-slate-900">{badge.name}</h2>
            </div>

            {items.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 flex items-start gap-3.5"
              >
                <div className="rounded-xl bg-slate-100 p-2.5 text-slate-600 shrink-0">
                  <BookOpen className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm text-slate-900">{item.title}</div>
                  <p className="text-xs text-slate-600 mt-1">{item.description}</p>
                  <div className="mt-2 text-[11px] text-slate-400">Source: {item.source}</div>
                </div>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
