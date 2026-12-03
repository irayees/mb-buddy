import { useState } from 'react';
import { Edit3, Plus, Trash2 } from 'lucide-react';
import { FieldDefinition, TableRowEntry } from '../../types/badge';

interface TableResponseProps {
  fields: FieldDefinition[];
  rows: TableRowEntry[];
  onChange: (nextRows: TableRowEntry[]) => void;
}

export function TableResponse({ fields, rows, onChange }: TableResponseProps) {
  const [draftValues, setDraftValues] = useState<Record<string, string | number>>({});
  const [adding, setAdding] = useState(rows.length === 0);
  const [editingId, setEditingId] = useState<string | null>(null);

  const handleAdd = () => {
    const newRow: TableRowEntry = {
      id: crypto.randomUUID(),
      values: { ...draftValues },
    };
    onChange([...rows, newRow]);
    setDraftValues({});
    setAdding(false);
  };

  const handleRemove = (id: string) => {
    onChange(rows.filter((r) => r.id !== id));
  };

  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div
          key={row.id}
          className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-start justify-between gap-3"
        >
          <div className="space-y-1 text-sm flex-1">
            {fields.map((f) => (
              <div key={f.key}>
                <span className="font-medium text-slate-500">{f.label}: </span>
                <span className="text-slate-900">
                  {f.type === 'currency' && row.values[f.key] !== undefined
                    ? `$${Number(row.values[f.key]).toFixed(2)}`
                    : String(row.values[f.key] ?? '—')}
                </span>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1"><button type="button" onClick={() => { setEditingId(row.id); setDraftValues(row.values); }} aria-label="Edit row" className="p-2 text-emerald-700 hover:bg-emerald-50 rounded-lg"><Edit3 className="h-4 w-4" /></button><button type="button" onClick={() => handleRemove(row.id)} aria-label="Remove row" className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg"><Trash2 className="h-4 w-4" /></button></div>
        </div>
      ))}

      {adding || editingId ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
          {fields.map((f) => (
            <label key={f.key} className="block text-xs font-medium text-slate-700">
              {f.label}
              <input
                type={f.type === 'currency' ? 'number' : f.type}
                inputMode={f.type === 'currency' || f.type === 'number' ? 'decimal' : undefined}
                step={f.type === 'currency' ? '0.01' : undefined}
                placeholder={f.placeholder}
                value={draftValues[f.key] ?? ''}
                onChange={(e) =>
                  setDraftValues({
                    ...draftValues,
                    [f.key]:
                      f.type === 'currency' || f.type === 'number'
                        ? parseFloat(e.target.value) || 0
                        : e.target.value,
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </label>
          ))}
          <div className="flex justify-end gap-2">
            {rows.length > 0 && (
              <button
                type="button"
                onClick={() => { setAdding(false); setEditingId(null); setDraftValues({}); }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                Cancel
              </button>
            )}
            <button
              type="button"
            onClick={() => { if (editingId) { onChange(rows.map((row) => row.id === editingId ? { ...row, values: { ...draftValues } } : row)); setEditingId(null); } else handleAdd(); }}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white"
            >
              {editingId ? 'Save Changes' : 'Add Item'}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:border-emerald-600"
        >
          <Plus className="h-4 w-4" /> Add Row
        </button>
      )}
    </div>
  );
}
