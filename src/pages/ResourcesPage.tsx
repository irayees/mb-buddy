import { ExternalLink } from 'lucide-react';
import { BADGE_LIST } from '../data/badges';
import { LEARNING_RESOURCES } from '../data/resources';

export function ResourcesPage() {
  const resourceItems = LEARNING_RESOURCES.filter((r) => r.category === 'resource');

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Resources</h1>
        <p className="text-sm text-slate-600 mt-1">
          Official web guides, calculators, and approved reference tools.
        </p>
      </header>

      {BADGE_LIST.map((badge) => {
        const items = resourceItems.filter((i) => i.badgeId === badge.id);
        return (
          <section key={badge.id} className="space-y-3">
            <h2 className="text-base font-bold text-slate-900">{badge.name}</h2>
            {items.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-sm text-slate-900">{item.title}</h3>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 shrink-0">
                    {item.source}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{item.description}</p>
                {item.url && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Open external resource <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
