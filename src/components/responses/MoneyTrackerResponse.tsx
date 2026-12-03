import { useState } from 'react';
import { Edit3, Plus } from 'lucide-react';
import { MoneyWeek } from '../../types/badge';
import { calculateMoneyWeekTotals } from '../../utils/progress';

const blankWeek = (weekNumber: number): MoneyWeek => ({ weekNumber, expectedIncome: [], expectedExpenses: [], expectedSavings: [], actualIncome: [], actualExpenses: [], actualSavings: [] });
const money = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);

export function MoneyTrackerResponse({ weeks, onChange }: { weeks: MoneyWeek[]; onChange: (weeks: MoneyWeek[]) => void }) {
  const [active, setActive] = useState(Math.max(1, weeks.length));
  const [editing, setEditing] = useState(true);
  const current = weeks.find((week) => week.weekNumber === active) ?? blankWeek(active);
  const totals = calculateMoneyWeekTotals(current);
  const update = (key: keyof MoneyWeek, value: string) => {
    const next = { ...current, [key]: value ? [{ id: `${active}-${key}`, label: key, amount: Number(value) || 0 }] : [] } as MoneyWeek;
    onChange([...weeks.filter((week) => week.weekNumber !== active), next].sort((a, b) => a.weekNumber - b.weekNumber));
  };
  return <div className="space-y-4">
    <div className="flex items-center justify-between"><div><h3 className="font-bold text-slate-900">13-Week Money Tracker</h3><p className="text-xs text-slate-500">{weeks.length} of 13 weeks entered. Add each consecutive week.</p></div><span className="text-xs font-semibold text-emerald-700">{weeks.length} of 13 ready</span></div>
    <div className="flex gap-1.5 overflow-x-auto pb-1" aria-label="Week selector">{Array.from({ length: 13 }, (_, index) => index + 1).map((week) => { const filled = weeks.some((item) => item.weekNumber === week); return <button key={week} type="button" onClick={() => { setActive(week); setEditing(!filled); }} className={`min-w-10 rounded-lg border px-2 py-2 text-xs font-bold ${active === week ? 'border-emerald-700 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-white text-slate-600'}`}>{week}{filled ? ' ✓' : ''}</button>; })}</div>
    {!editing && weeks.some((week) => week.weekNumber === active) ? <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2"><div className="flex justify-between"><strong>Week {active}</strong><button type="button" className="text-xs font-semibold text-emerald-800" onClick={() => setEditing(true)}><Edit3 className="inline h-3.5 w-3.5" /> Edit</button></div><div className="grid grid-cols-2 gap-2 text-xs"><span>Expected income <b>{money(totals.expectedIncome)}</b></span><span>Actual income <b>{money(totals.actualIncome)}</b></span><span>Expected expenses <b>{money(totals.expectedExpenses)}</b></span><span>Actual expenses <b>{money(totals.actualExpenses)}</b></span><span>Expected savings <b>{money(totals.expectedSavings)}</b></span><span>Actual savings <b>{money(totals.actualSavings)}</b></span></div><div className="border-t border-emerald-200 pt-2 text-sm font-bold">Difference {money(totals.difference)}</div></div> : <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3"><h4 className="font-semibold">Week {active}</h4>{(['expectedIncome', 'actualIncome', 'expectedExpenses', 'actualExpenses', 'expectedSavings', 'actualSavings'] as const).map((key) => <label key={key} className="block text-xs font-semibold text-slate-700">{key.replace(/([A-Z])/g, ' $1')}<input type="number" step="0.01" inputMode="decimal" value={current[key][0]?.amount ?? ''} onChange={(e) => update(key, e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" /></label>)}<button type="button" onClick={() => setEditing(false)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white"><Plus className="h-3.5 w-3.5" /> Save week</button></div>}
  </div>;
}
