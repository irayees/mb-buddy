import { Award, BookOpen, ExternalLink } from 'lucide-react';
import { BADGE_LIST } from '../data/badges';
import { LEARNING_RESOURCES } from '../data/resources';
import { BadgeArtwork } from '../components/BadgeArtwork';

export function LibraryPage() {
  return <div className="space-y-6">
    <header><h1 className="text-2xl font-bold text-slate-900">Merit Badge Library</h1><p className="text-sm text-slate-600 mt-1">Official requirements and learning resources for the three supported MB Buddy workbooks.</p></header>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
      {BADGE_LIST.map((badge) => {
        const resources = LEARNING_RESOURCES.filter((r) => r.badgeId === badge.id && r.category === 'resource');
        return <section key={badge.id} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center gap-3"><BadgeArtwork src={badge.imageUrl} alt={badge.name} size="sm" /><div><h2 className="font-bold text-slate-900">{badge.name}</h2><div className="flex flex-wrap gap-1.5 mt-1"><span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800"><Award className="h-2.5 w-2.5" /> Eagle Required</span><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">{badge.category}</span></div></div></div>
          <p className="text-xs text-slate-600 leading-relaxed">{badge.description}</p>
          <div className="space-y-2">{resources.slice(0, 3).map((resource) => <a key={resource.id} href={resource.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs hover:border-emerald-500"><span className="inline-flex items-center gap-2 font-semibold text-slate-800"><BookOpen className="h-3.5 w-3.5 text-emerald-700" />{resource.title}</span><ExternalLink className="h-3.5 w-3.5 text-emerald-700" /></a>)}</div>
        </section>;
      })}
    </div>
  </div>;
}
