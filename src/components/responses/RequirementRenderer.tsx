import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ExternalLink,
  FileText,
  Globe,
  Paperclip,
  Plus,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  AttachmentMetadata,
  BudgetEntry,
  FieldDefinition,
  RequirementDefinition,
  ResourceReference,
  ResponseType,
  StructuredResponseValue,
  SubRequirementDefinition,
  TableRowEntry,
} from '../../types/badge';
import { parseResourceLink } from '../../utils/urlDisplay';
import {
  buildEffectiveTableRows,
  formatWorkbookNumber,
  getNestingDepth,
  getSelectionCount,
  getTopLevelSelectableOptions,
  isSubRequirementComplete,
  resolveSelectedIds,
} from '../../utils/requirementLogic';
import { uploadRequirementAttachment } from '../../services/storageService';
import { sanitizeHttpsUrl } from '../../utils/urlSanitizer';

function AutoResizeTextarea({
  value,
  onChange,
  placeholder,
  minHeight = 40,
  className = '',
  ariaLabel,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  minHeight?: number;
  className?: string;
  ariaLabel?: string;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  const resize = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(minHeight, el.scrollHeight)}px`;
  };

  useLayoutEffect(() => {
    resize();
  }, [value, minHeight]);

  useEffect(() => {
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onChange={(e) => {
        onChange(e.target.value);
      }}
      onInput={resize}
      style={{ minHeight: `${minHeight}px` }}
      className={`w-full resize-none overflow-hidden bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none leading-relaxed ${className}`}
    />
  );
}

function InlineResourceLinks({ refs }: { refs?: ResourceReference[] }) {
  if (!refs || refs.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5 pt-1.5">
      {refs.map((ref) => {
        if (!ref.url) return null;
        const parsed = parseResourceLink(ref.title, ref.url, ref.resourceType);
        const Icon =
          parsed.kind === 'video' ? Video : parsed.kind === 'pdf' ? FileText : Globe;
        return (
          <a
            key={ref.resourceId}
            href={ref.url}
            target="_blank"
            rel="noopener noreferrer"
            title={parsed.actionLabel}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800 hover:border-emerald-600 hover:bg-emerald-50/70 transition"
          >
            <Icon className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
            <span className="font-semibold text-emerald-900">{parsed.cleanTitle}</span>
            <span className="text-[11px] text-slate-500">({parsed.domain})</span>
            <ExternalLink className="h-3 w-3 text-slate-400 shrink-0" />
          </a>
        );
      })}
    </div>
  );
}

function EditableTableEditor({
  fields,
  value,
  defaultRows,
  onChange,
}: {
  fields?: FieldDefinition[];
  value: StructuredResponseValue;
  defaultRows?: Record<string, string | number>[];
  onChange: (next: StructuredResponseValue) => void;
}) {
  const columns: FieldDefinition[] =
    fields && fields.length > 0
      ? fields
      : [
          { key: 'item', label: 'Item', type: 'text', placeholder: 'Enter item' },
          { key: 'details', label: 'Details', type: 'text', placeholder: 'Enter details' },
        ];

  const rows: TableRowEntry[] = buildEffectiveTableRows(value.tableRows, defaultRows);

  const commitRows = (nextRows: TableRowEntry[]) => {
    onChange({
      ...value,
      tableRows: nextRows,
    });
  };

  const handleCellChange = (rowIndex: number, key: string, rawVal: string, colType: FieldDefinition['type']) => {
    const base = rows.length > 0 ? rows : [{ id: `row-${Date.now()}`, values: {} }];
    const nextRows = base.map((r, idx) => {
      if (idx !== rowIndex) return r;
      let parsedVal: string | number = rawVal;
      if (colType === 'number' || colType === 'currency') {
        parsedVal = rawVal === '' ? '' : rawVal;
      }
      return {
        ...r,
        values: {
          ...(r.values || {}),
          [key]: parsedVal,
        },
      };
    });
    commitRows(nextRows);
  };

  const handleAddRow = () => {
    const blank: Record<string, string | number> = {};
    for (const c of columns) blank[c.key] = '';
    commitRows([
      ...rows,
      {
        id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        values: blank,
      },
    ]);
  };

  const handleRemoveRow = (rowIndex: number) => {
    const nextRows = rows.filter((_, idx) => idx !== rowIndex);
    commitRows(nextRows);
  };

  const displayRows =
    rows.length > 0
      ? rows
      : [
          {
            id: 'initial-0',
            values: Object.fromEntries(columns.map((c) => [c.key, ''])),
          },
        ];

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
        <table className="w-full border-collapse text-left text-xs sm:text-sm">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-300">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className="border-r border-slate-300 last:border-r-0 px-3 py-2 font-bold text-slate-800"
                >
                  {col.label}
                </th>
              ))}
              <th className="w-9 px-1.5 py-2 text-center text-slate-400" aria-label="Row actions" />
            </tr>
          </thead>
          <tbody>
            {displayRows.map((row, rowIdx) => (
              <tr
                key={row.id || `row-${rowIdx}`}
                className="border-b border-slate-200 last:border-b-0 align-top hover:bg-slate-50/50"
              >
                {columns.map((col) => {
                  const cellVal = row.values?.[col.key];
                  const strVal = cellVal === undefined || cellVal === null ? '' : String(cellVal);

                  if (col.type === 'date') {
                    return (
                      <td
                        key={col.key}
                        className="border-r border-slate-200 last:border-r-0 p-1.5 align-top"
                      >
                        <input
                          type="date"
                          aria-label={col.label}
                          value={strVal}
                          onChange={(e) => handleCellChange(rowIdx, col.key, e.target.value, col.type)}
                          className="w-full rounded px-1.5 py-1 text-xs sm:text-sm text-slate-900 bg-transparent focus:bg-emerald-50/40 focus:outline-none"
                        />
                      </td>
                    );
                  }

                  if (col.type === 'select' && col.options && col.options.length > 0) {
                    return (
                      <td
                        key={col.key}
                        className="border-r border-slate-200 last:border-r-0 p-1.5 align-top"
                      >
                        <select
                          aria-label={col.label}
                          value={strVal}
                          onChange={(e) => handleCellChange(rowIdx, col.key, e.target.value, col.type)}
                          className="w-full rounded px-1.5 py-1 text-xs sm:text-sm text-slate-900 bg-transparent focus:bg-emerald-50/40 focus:outline-none"
                        >
                          <option value="">Select...</option>
                          {col.options.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </td>
                    );
                  }

                  if (col.type === 'currency' || col.type === 'number') {
                    return (
                      <td
                        key={col.key}
                        className="border-r border-slate-200 last:border-r-0 p-1.5 align-top"
                      >
                        <div className="flex items-center">
                          {col.type === 'currency' && (
                            <span className="text-slate-400 text-xs pl-1 select-none">$</span>
                          )}
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={col.label}
                            placeholder={col.placeholder ?? (col.type === 'currency' ? '0.00' : '0')}
                            value={strVal}
                            onChange={(e) => handleCellChange(rowIdx, col.key, e.target.value, col.type)}
                            className="w-full rounded px-1.5 py-1 text-xs sm:text-sm text-slate-900 bg-transparent focus:bg-emerald-50/40 focus:outline-none"
                          />
                        </div>
                      </td>
                    );
                  }

                  return (
                    <td
                      key={col.key}
                      className="border-r border-slate-200 last:border-r-0 p-1.5 align-top"
                    >
                      <AutoResizeTextarea
                        value={strVal}
                        ariaLabel={col.label}
                        placeholder={col.placeholder ?? 'Enter text...'}
                        minHeight={28}
                        onChange={(next) => handleCellChange(rowIdx, col.key, next, col.type)}
                        className="px-1.5 py-0.5 text-xs sm:text-sm focus:bg-emerald-50/40 rounded"
                      />
                    </td>
                  );
                })}
                <td className="p-1.5 text-center align-top">
                  <button
                    type="button"
                    onClick={() => handleRemoveRow(rowIdx)}
                    title="Remove row"
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <button
        type="button"
        onClick={handleAddRow}
        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
      >
        <Plus className="h-3.5 w-3.5" /> Add Row
      </button>
    </div>
  );
}

function EditableBudgetEditor({
  value,
  onChange,
}: {
  value: StructuredResponseValue;
  onChange: (next: StructuredResponseValue) => void;
}) {
  const entries: BudgetEntry[] =
    value.budgetEntries && value.budgetEntries.length > 0
      ? value.budgetEntries
      : [
          {
            id: 'budget-init-0',
            date: '',
            category: 'Income',
            description: '',
            plannedAmount: 0,
            actualAmount: 0,
          },
          {
            id: 'budget-init-1',
            date: '',
            category: 'Savings',
            description: '',
            plannedAmount: 0,
            actualAmount: 0,
          },
          {
            id: 'budget-init-2',
            date: '',
            category: 'Expenses',
            description: '',
            plannedAmount: 0,
            actualAmount: 0,
          },
        ];

  const updateEntry = (idx: number, patch: Partial<BudgetEntry>) => {
    const next = entries.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    onChange({ ...value, budgetEntries: next });
  };

  const addEntry = () => {
    onChange({
      ...value,
      budgetEntries: [
        ...entries,
        {
          id: `budget-${Date.now()}`,
          date: '',
          category: 'Expenses',
          description: '',
          plannedAmount: 0,
          actualAmount: 0,
        },
      ],
    });
  };

  const removeEntry = (idx: number) => {
    onChange({
      ...value,
      budgetEntries: entries.filter((_, i) => i !== idx),
    });
  };

  const totalPlanned = entries.reduce((sum, e) => sum + (Number(e.plannedAmount) || 0), 0);
  const totalActual = entries.reduce((sum, e) => sum + (Number(e.actualAmount) || 0), 0);

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
        <table className="w-full border-collapse text-left text-xs sm:text-sm">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-300">
              <th className="border-r border-slate-300 px-2.5 py-2 font-bold text-slate-800">Date / Week</th>
              <th className="border-r border-slate-300 px-2.5 py-2 font-bold text-slate-800">Category</th>
              <th className="border-r border-slate-300 px-2.5 py-2 font-bold text-slate-800">Description</th>
              <th className="border-r border-slate-300 px-2.5 py-2 font-bold text-slate-800">Expected ($)</th>
              <th className="border-r border-slate-300 px-2.5 py-2 font-bold text-slate-800">Actual ($)</th>
              <th className="w-9 px-1.5 py-2" />
            </tr>
          </thead>
          <tbody>
            {entries.map((entry, idx) => (
              <tr key={entry.id} className="border-b border-slate-200 align-top">
                <td className="border-r border-slate-200 p-1.5">
                  <input
                    type="text"
                    placeholder="Week 1 / Date"
                    value={entry.date}
                    onChange={(e) => updateEntry(idx, { date: e.target.value })}
                    className="w-full rounded px-1.5 py-1 text-xs sm:text-sm bg-transparent focus:bg-emerald-50/40 focus:outline-none"
                  />
                </td>
                <td className="border-r border-slate-200 p-1.5">
                  <select
                    value={entry.category}
                    onChange={(e) => updateEntry(idx, { category: e.target.value })}
                    className="w-full rounded px-1.5 py-1 text-xs sm:text-sm bg-transparent focus:bg-emerald-50/40 focus:outline-none"
                  >
                    <option value="Income">Income</option>
                    <option value="Savings">Savings</option>
                    <option value="Expenses">Expenses</option>
                    <option value="Giving">Charitable Giving</option>
                  </select>
                </td>
                <td className="border-r border-slate-200 p-1.5">
                  <AutoResizeTextarea
                    value={entry.description ?? ''}
                    placeholder="Allowance, wages, snacks, etc."
                    minHeight={28}
                    onChange={(next) => updateEntry(idx, { description: next })}
                    className="px-1.5 py-0.5 text-xs sm:text-sm focus:bg-emerald-50/40 rounded"
                  />
                </td>
                <td className="border-r border-slate-200 p-1.5">
                  <input
                    type="number"
                    step="0.01"
                    value={entry.plannedAmount || ''}
                    placeholder="0.00"
                    onChange={(e) =>
                      updateEntry(idx, { plannedAmount: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full rounded px-1.5 py-1 text-xs sm:text-sm bg-transparent focus:bg-emerald-50/40 focus:outline-none"
                  />
                </td>
                <td className="border-r border-slate-200 p-1.5">
                  <input
                    type="number"
                    step="0.01"
                    value={entry.actualAmount || ''}
                    placeholder="0.00"
                    onChange={(e) =>
                      updateEntry(idx, { actualAmount: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full rounded px-1.5 py-1 text-xs sm:text-sm bg-transparent focus:bg-emerald-50/40 focus:outline-none"
                  />
                </td>
                <td className="p-1.5 text-center">
                  <button
                    type="button"
                    onClick={() => removeEntry(idx)}
                    title="Remove entry"
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50 border-t border-slate-300 font-semibold text-xs text-slate-800">
              <td colSpan={3} className="border-r border-slate-200 px-2.5 py-2 text-right">
                Totals:
              </td>
              <td className="border-r border-slate-200 px-2.5 py-2">
                ${totalPlanned.toFixed(2)}
              </td>
              <td className="border-r border-slate-200 px-2.5 py-2">
                ${totalActual.toFixed(2)}
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      <button
        type="button"
        onClick={addEntry}
        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
      >
        <Plus className="h-3.5 w-3.5" /> Add Budget Line
      </button>
    </div>
  );
}

function AttachmentEditor({
  uid,
  enrollmentId,
  requirementId,
  value,
  onChange,
}: {
  uid: string;
  enrollmentId: string;
  requirementId: string;
  value: StructuredResponseValue;
  onChange: (next: StructuredResponseValue) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const attachments = value.attachments ?? [];

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const added: AttachmentMetadata[] = [];
      for (const file of Array.from(files)) {
        const meta = await uploadRequirementAttachment({ uid, enrollmentId, requirementId, file });
        added.push(meta);
      }
      onChange({
        ...value,
        attachments: [...attachments, ...added],
      });
    } finally {
      setUploading(false);
    }
  };

  const removeAttachment = (id: string) => {
    onChange({
      ...value,
      attachments: attachments.filter((a) => a.id !== id),
    });
  };

  return (
    <div className="space-y-2.5">
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition">
        <Paperclip className="h-3.5 w-3.5 text-emerald-700" />
        <span>{uploading ? 'Uploading...' : 'Attach Image or Document'}</span>
        <input
          type="file"
          multiple
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
      </label>

      {attachments.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
            >
              {sanitizeHttpsUrl(att.downloadUrl) ? (
                <a
                  href={sanitizeHttpsUrl(att.downloadUrl)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="truncate font-medium text-emerald-800 hover:underline"
                >
                  {att.filename}
                </a>
              ) : (
                <span className="truncate font-medium text-slate-500">
                  {att.filename} (blocked)
                </span>
              )}
              <button
                type="button"
                onClick={() => removeAttachment(att.id)}
                className="text-slate-400 hover:text-rose-600 shrink-0"
                title="Remove attachment"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-lg border border-slate-300 bg-white px-3 py-2 focus-within:border-emerald-700">
        <AutoResizeTextarea
          value={value.text ?? ''}
          placeholder="Optional notes or description for your counselor..."
          minHeight={36}
          onChange={(next) => onChange({ ...value, text: next })}
        />
      </div>
    </div>
  );
}

function LeafInputField({
  uid,
  enrollmentId,
  requirementId,
  responseType,
  fields,
  defaultRows,
  helperPrompt,
  value,
  onChange,
}: {
  uid: string;
  enrollmentId: string;
  requirementId: string;
  responseType: Exclude<ResponseType, 'multi_part'>;
  fields?: FieldDefinition[];
  defaultRows?: Record<string, string | number>[];
  helperPrompt?: string;
  value: StructuredResponseValue;
  onChange: (next: StructuredResponseValue) => void;
}) {
  if (responseType === 'table' || responseType === 'activity_log') {
    return (
      <EditableTableEditor
        fields={fields}
        value={value}
        defaultRows={defaultRows}
        onChange={onChange}
      />
    );
  }

  if (responseType === 'budget') {
    return <EditableBudgetEditor value={value} onChange={onChange} />;
  }

  if (responseType === 'photo' || responseType === 'multi_photo' || responseType === 'file') {
    return (
      <AttachmentEditor
        uid={uid}
        enrollmentId={enrollmentId}
        requirementId={requirementId}
        value={value}
        onChange={onChange}
      />
    );
  }

  if (responseType === 'number') {
    return (
      <div className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 focus-within:border-emerald-700 max-w-xs">
        <input
          type="number"
          step="any"
          value={value.numberValue ?? ''}
          placeholder={helperPrompt ?? 'Enter number...'}
          onChange={(e) =>
            onChange({
              ...value,
              numberValue: e.target.value === '' ? null : Number(e.target.value),
            })
          }
          className="w-full bg-transparent text-sm text-slate-900 focus:outline-none"
        />
      </div>
    );
  }

  if (responseType === 'date') {
    return (
      <div className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 focus-within:border-emerald-700 max-w-xs">
        <input
          type="date"
          value={value.dateValue ?? ''}
          onChange={(e) => onChange({ ...value, dateValue: e.target.value })}
          className="w-full bg-transparent text-sm text-slate-900 focus:outline-none"
        />
      </div>
    );
  }

  if (responseType === 'acknowledgement') {
    return (
      <label className="inline-flex items-center gap-2.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 cursor-pointer">
        <input
          type="checkbox"
          checked={Boolean(value.acknowledged)}
          onChange={(e) => onChange({ ...value, acknowledged: e.target.checked })}
          className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
        />
        <span>Completed / Discussed with Counselor</span>
      </label>
    );
  }

  // short_text and long_text both dynamically resize so a 1-line answer stays compact and long answers expand cleanly
  const minH = responseType === 'short_text' ? 38 : 54;
  return (
    <div className="rounded-lg border border-slate-300 bg-white px-3 py-2 focus-within:border-emerald-700 transition-colors">
      <AutoResizeTextarea
        value={value.text ?? ''}
        placeholder={helperPrompt ?? 'Write your answer here...'}
        minHeight={minH}
        onChange={(next) => onChange({ ...value, text: next })}
      />
    </div>
  );
}

function ChooseOptionsDropdown({
  parentNumber,
  requiredCount,
  options,
  selectedIds,
  onChangeSelected,
}: {
  parentNumber: string;
  requiredCount: number;
  options: SubRequirementDefinition[];
  selectedIds: string[];
  onChangeSelected: (nextIds: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleOption = (id: string) => {
    if (selectedIds.includes(id)) {
      onChangeSelected(selectedIds.filter((x) => x !== id));
    } else {
      onChangeSelected([...selectedIds, id]);
    }
  };

  const metMinimum = selectedIds.length >= requiredCount;

  return (
    <div
      ref={containerRef}
      className="rounded-xl border border-slate-300 bg-white p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold uppercase tracking-wide text-slate-700">
            Select {requiredCount} of {options.length} Options to Complete
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Choose the {requiredCount} options you intend to complete. Only your chosen options will appear below.
          </p>
        </div>

        <span
          className={`rounded-full px-2.5 py-1 text-xs font-bold ${
            metMinimum
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-amber-50 text-amber-800 border border-amber-200'
          }`}
        >
          {selectedIds.length} of {requiredCount} selected
        </span>
      </div>

      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="w-full flex items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-left text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-100 transition"
        >
          <span>
            {selectedIds.length === 0
              ? `Choose ${requiredCount} options from the list...`
              : `${selectedIds.length} option${selectedIds.length === 1 ? '' : 's'} selected (click to change)`}
          </span>
          <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>

        {open && (
          <div className="mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-slate-300 bg-white shadow-lg divide-y divide-slate-100">
            {options.map((opt) => {
              const checked = selectedIds.includes(opt.id);
              const labelNum = formatWorkbookNumber(parentNumber, opt.number);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => toggleOption(opt.id)}
                  className={`w-full flex items-start gap-3 px-3.5 py-2.5 text-left text-xs sm:text-sm transition ${
                    checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? 'border-emerald-700 bg-emerald-700 text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {checked && <Check className="h-3 w-3" />}
                  </span>
                  <div className="flex-1 min-w-0">
                    <span className="font-bold text-slate-900 mr-1.5">{labelNum}.</span>
                    <span className="text-slate-700">{opt.officialText}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {selectedIds.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {options
            .filter((o) => selectedIds.includes(o.id))
            .map((opt) => (
              <span
                key={opt.id}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-900"
              >
                <span>{formatWorkbookNumber(parentNumber, opt.number)}</span>
                <button
                  type="button"
                  onClick={() => toggleOption(opt.id)}
                  title="Remove selection"
                  className="text-emerald-700 hover:text-rose-600"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
        </div>
      )}
    </div>
  );
}

export function RequirementRenderer({
  uid,
  enrollmentId,
  requirement,
  value,
  onChange,
}: {
  uid: string;
  enrollmentId: string;
  requirement: RequirementDefinition;
  value: StructuredResponseValue;
  onChange: (next: StructuredResponseValue) => void;
}) {
  const latestValueRef = useRef<StructuredResponseValue>(value);
  latestValueRef.current = value;

  const updateRoot = (next: StructuredResponseValue) => {
    latestValueRef.current = next;
    onChange(next);
  };

  const updatePart = (partId: string, nextPartVal: StructuredResponseValue) => {
    const cur = latestValueRef.current;
    const nextParts = {
      ...(cur.parts ?? {}),
      [partId]: nextPartVal,
    };
    updateRoot({
      ...cur,
      parts: nextParts,
    });
  };

  // Single-part requirement (e.g., Req 1)
  if (
    requirement.responseType !== 'multi_part' ||
    !requirement.subRequirements ||
    requirement.subRequirements.length === 0
  ) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <LeafInputField
          uid={uid}
          enrollmentId={enrollmentId}
          requirementId={requirement.id}
          responseType={requirement.responseType as Exclude<ResponseType, 'multi_part'>}
          fields={requirement.fields}
          defaultRows={requirement.defaultRows}
          helperPrompt={requirement.helperPrompt}
          value={value}
          onChange={updateRoot}
        />
      </div>
    );
  }

  const allSubs = requirement.subRequirements;
  const parts = value.parts ?? {};
  const chooseCount = getSelectionCount(requirement);
  const topCandidates = getTopLevelSelectableOptions(allSubs);

  let visibleTopSubs = topCandidates;
  let selectedTopIds: string[] = [];

  if (chooseCount !== null) {
    selectedTopIds = resolveSelectedIds(
      topCandidates,
      value.selectedOptionIds,
      parts,
      allSubs
    );
    visibleTopSubs = topCandidates.filter((s) => selectedTopIds.includes(s.id));
  }

  return (
    <div className="space-y-4">
      {chooseCount !== null && (
        <ChooseOptionsDropdown
          parentNumber={requirement.number}
          requiredCount={chooseCount}
          options={topCandidates}
          selectedIds={selectedTopIds}
          onChangeSelected={(nextIds) =>
            updateRoot({
              ...latestValueRef.current,
              selectedOptionIds: nextIds,
            })
          }
        />
      )}

      {chooseCount !== null && visibleTopSubs.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-center text-xs sm:text-sm text-slate-500">
          Use the dropdown above to select {chooseCount} option{chooseCount === 1 ? '' : 's'} to begin.
        </div>
      )}

      <div className="space-y-3">
        {visibleTopSubs.map((sub) => {
          const displayNum = formatWorkbookNumber(requirement.number, sub.number);
          const depth = getNestingDepth(sub.number);
          const subVal = parts[sub.id] ?? {};
          const subDone = isSubRequirementComplete(sub, parts, allSubs);
          const nestedChooseCount = getSelectionCount(sub);

          // Check if this sub-requirement is itself a nested Choose-X group (e.g., Cit in the World 4c)
          if (nestedChooseCount && sub.childOptionIds && sub.childOptionIds.length > 0) {
            const childOptions = allSubs.filter((s) => sub.childOptionIds!.includes(s.id));
            const selectedChildIds = resolveSelectedIds(
              childOptions,
              subVal.selectedOptionIds,
              parts,
              allSubs
            );
            const visibleChildren = childOptions.filter((c) => selectedChildIds.includes(c.id));

            return (
              <div
                key={sub.id}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm text-slate-900 leading-relaxed">
                    <span className="font-bold mr-2">{displayNum}.</span>
                    <span>{sub.officialText}</span>
                  </div>
                  {subDone && (
                    <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-800 shrink-0">
                      Complete
                    </span>
                  )}
                </div>

                <InlineResourceLinks refs={sub.resourceRefs} />

                <ChooseOptionsDropdown
                  parentNumber={requirement.number}
                  requiredCount={nestedChooseCount}
                  options={childOptions}
                  selectedIds={selectedChildIds}
                  onChangeSelected={(nextIds) =>
                    updatePart(sub.id, {
                      ...subVal,
                      selectedOptionIds: nextIds,
                    })
                  }
                />

                <div className="space-y-3 pl-3 sm:pl-5 border-l-2 border-slate-200">
                  {visibleChildren.map((child) => {
                    const childNum = formatWorkbookNumber(requirement.number, child.number);
                    const childVal = parts[child.id] ?? {};
                    return (
                      <div key={child.id} className="space-y-2 pt-1">
                        <div className="text-sm text-slate-900 leading-relaxed">
                          <span className="font-bold mr-2">{childNum}.</span>
                          <span>{child.officialText}</span>
                        </div>
                        <InlineResourceLinks refs={child.resourceRefs} />
                        <LeafInputField
                          uid={uid}
                          enrollmentId={enrollmentId}
                          requirementId={child.id}
                          responseType={child.responseType}
                          fields={child.fields}
                          defaultRows={child.defaultRows}
                          helperPrompt={child.helperPrompt}
                          value={childVal}
                          onChange={(nextChildVal) => updatePart(child.id, nextChildVal)}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          }

          return (
            <div
              key={sub.id}
              style={{ marginLeft: depth >= 2 ? '1.25rem' : '0px' }}
              className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-sm text-slate-900 leading-relaxed">
                  <span className="font-bold mr-2">{displayNum}.</span>
                  <span>{sub.officialText}</span>
                </div>
                {subDone && (
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-800 shrink-0">
                    Filled
                  </span>
                )}
              </div>

              <InlineResourceLinks refs={sub.resourceRefs} />

              <LeafInputField
                uid={uid}
                enrollmentId={enrollmentId}
                requirementId={sub.id}
                responseType={sub.responseType}
                fields={sub.fields}
                defaultRows={sub.defaultRows}
                helperPrompt={sub.helperPrompt}
                value={subVal}
                onChange={(nextSubVal) => updatePart(sub.id, nextSubVal)}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
