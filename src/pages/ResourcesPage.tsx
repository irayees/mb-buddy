import { ExternalLink, ShieldCheck } from 'lucide-react';
import { BADGE_LIST } from '../data/badges';
import { GLOBAL_SCOUTING_RESOURCES, LEARNING_RESOURCES } from '../data/resources';

export function ResourcesPage() {
  const global = GLOBAL_SCOUTING_RESOURCES.filter((resource) => resource.id !== 'scouting-all-merit-badges');
  return <div className="space-y-6">
    <header><h1 className="text-2xl font-bold text-slate-900">Resources</h1><p className="text-sm text-slate-600 mt-1">Contextual official references for the supported badges. Links open in a new tab so your workbook stays open.</p></header>
    <section className="space-y-3"><div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800"><ShieldCheck className="h-4 w-4" /> Official Scouting America references</div><div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{global.map((item) => <a key={item.id} href={item.url} target="_blank" rel="noopener noreferrer" className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1.5 hover:border-emerald-500"><div className="flex items-center justify-between gap-2"><h2 className="font-semibold text-sm">{item.title}</h2><ExternalLink className="h-4 w-4 text-emerald-700" /></div><p className="text-xs text-slate-600">{item.description}</p></a>)}</div></section>
    <section className="space-y-3"><h2 className="text-sm font-bold text-slate-900">Badge resource links</h2>{BADGE_LIST.map((badge) => <div key={badge.id} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2"><h3 className="font-semibold text-sm">{badge.name}</h3>{LEARNING_RESOURCES.filter((r) => r.badgeId === badge.id && r.category === 'resource').slice(0, 5).map((item) => <a key={item.id} href={item.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 p-3 text-xs hover:border-emerald-500"><span>{item.title}</span><ExternalLink className="h-3.5 w-3.5 text-emerald-700" /></a>)}</div>)}</section>
  </div>;
}
