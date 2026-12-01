import { Plus, Trash2 } from 'lucide-react';
import { BudgetEntry } from '../../types/badge';

interface BudgetResponseProps {
  entries: BudgetEntry[];
  onChange: (nextEntries: BudgetEntry[]) => void;
}

export function BudgetResponse({ entries, onChange }: BudgetResponseProps) {
  const addEntry = () => {
    const newEntry: BudgetEntry = {
      id: crypto.randomUUID(),
      date: new Date().toISOString().slice(0, 10),
      category: 'Income',
      description: '',
      plannedAmount: 0,
      actualAmount: 0,
    };
    onChange([...entries, newEntry]);
  };

  const updateEntry = <K extends keyof BudgetEntry>(
    id: string,
    key: K,
    value: BudgetEntry[K]
  ) => {
    onChange(entries.map((entry) => (entry.id === id ? { ...entry, [key]: value } : entry)));
  };

  const removeEntry = (id: string) => {
    onChange(entries.filter((entry) => entry.id !== id));
  };

  const totalPlanned = entries.reduce((sum, e) => sum + (Number(e.plannedAmount) || 0), 0);
  const totalActual = entries.reduce((sum, e) => sum + (Number(e.actualAmount) || 0), 0);

  return (
    <div className="space-y-3">
      {entries.length > 0 && (
        <div className="space-y-3">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
            >
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  type="date"
                  value={entry.date}
                  onChange={(e) => updateEntry(entry.id, 'date', e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
                <select
                  value={entry.category}
                  onChange={(e) => updateEntry(entry.id, 'category', e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value="Income">Income</option>
                  <option value="Savings">Savings</option>
                  <option value="Food">Food</option>
                  <option value="Clothing">Clothing</option>
                  <option value="Entertainment">Entertainment</option>
                  <option value="Giving">Giving</option>
                  <option value="Other">Other</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  placeholder="Planned ($)"
                  value={entry.plannedAmount || ''}
                  onChange={(e) =>
                    updateEntry(
                      entry.id,
                      'plannedAmount',
                      e.target.value === '' ? 0 : Number(e.target.value)
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
                <input
                  type="number"
                  step="0.01"
                  placeholder="Actual ($)"
                  value={entry.actualAmount || ''}
                  onChange={(e) =>
                    updateEntry(
                      entry.id,
                      'actualAmount',
                      e.target.value === '' ? 0 : Number(e.target.value)
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Description (e.g., Allowance, Lawn mowing, Lunch)"
                  value={entry.description ?? ''}
                  onChange={(e) => updateEntry(entry.id, 'description', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => removeEntry(entry.id)}
                  aria-label="Remove budget entry"
                  className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 shrink-0"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={addEntry}
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-700 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
        >
          <Plus className="h-4 w-4" />
          Add Budget Entry
        </button>

        {entries.length > 0 && (
          <div className="text-xs font-medium text-slate-600">
            Planned: <span className="font-semibold text-slate-900">${totalPlanned.toFixed(2)}</span>{' '}
            • Actual: <span className="font-semibold text-slate-900">${totalActual.toFixed(2)}</span>
          </div>
        )}
      </div>
    </div>
  );
}
