import React, { useMemo, useState } from 'react';
import { History, RotateCcw, ShieldCheck, User, X } from 'lucide-react';
import { StructuredResponseValue, WorkbookRevisionEntry } from '../types/badge';

function formatRevisionTime(ts: unknown): string {
  if (!ts) return 'Just now';
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toDate' in ts &&
    typeof (ts as { toDate: () => Date }).toDate === 'function'
  ) {
    return (ts as { toDate: () => Date }).toDate().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }
  if (typeof ts === 'string') {
    const d = new Date(ts);
    if (!Number.isNaN(d.getTime())) return d.toLocaleString();
  }
  return 'Just now';
}

export interface WorkbookRevisionHistoryProps {
  open: boolean;
  onClose: () => void;
  revisions: WorkbookRevisionEntry[];
  canRestore?: boolean;
  onRestore?: (entry: WorkbookRevisionEntry, snapshot: StructuredResponseValue) => Promise<void>;
}

export const WorkbookRevisionHistory: React.FC<WorkbookRevisionHistoryProps> = ({
  open,
  onClose,
  revisions,
  canRestore = false,
  onRestore,
}) => {
  const [reqFilter, setReqFilter] = useState<string>('all');
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const requirementOptions = useMemo(() => {
    const seen = new Map<string, string>();
    revisions.forEach((r) => {
      if (!seen.has(r.requirementId)) {
        seen.set(r.requirementId, r.requirementNumber || r.requirementId);
      }
    });
    return Array.from(seen.entries());
  }, [revisions]);

  const filtered = useMemo(() => {
    if (reqFilter === 'all') return revisions;
    return revisions.filter((r) => r.requirementId === reqFilter);
  }, [revisions, reqFilter]);

  if (!open) return null;

  async function handleRestoreClick(entry: WorkbookRevisionEntry) {
    if (!onRestore || !entry.previousResponseData) return;
    setRestoringId(entry.id);
    try {
      await onRestore(entry, entry.previousResponseData);
    } finally {
      setRestoringId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <History className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Revision History</h2>
              <p className="text-xs text-slate-500">
                {revisions.length} recorded {revisions.length === 1 ? 'change' : 'changes'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {requirementOptions.length > 1 && (
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">Filter:</span>
            <select
              value={reqFilter}
              onChange={(e) => setReqFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
            >
              <option value="all">All Requirements ({revisions.length})</option>
              {requirementOptions.map(([id, num]) => (
                <option key={id} value={id}>
                  Requirement {num}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 p-8 text-center">
              <History className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-700">No revisions recorded yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Edits by the Scout and sign-offs or review updates by the Counselor will appear here automatically.
              </p>
            </div>
          ) : (
            filtered.map((entry) => {
              const isCounselor = entry.actorRole === 'counselor';
              return (
                <div
                  key={entry.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 shadow-2xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          isCounselor
                            ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {isCounselor ? (
                          <ShieldCheck className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <User className="h-3 w-3 text-slate-500" />
                        )}
                        {entry.actorName} ({isCounselor ? 'Counselor' : 'Scout'})
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        Req {entry.requirementNumber || entry.requirementId}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {formatRevisionTime(entry.createdAt)}
                    </span>
                  </div>

                  <div className="text-xs font-semibold text-slate-900">{entry.action}</div>

                  <div className="space-y-1.5 rounded-lg bg-slate-50 p-2.5 text-[11px]">
                    <div>
                      <span className="font-semibold text-slate-500">Before: </span>
                      <span className="text-slate-600 break-words">{entry.previousValue || '(empty)'}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-emerald-700">After: </span>
                      <span className="text-slate-900 break-words">{entry.newValue || '(empty)'}</span>
                    </div>
                  </div>

                  {canRestore && !isCounselor && entry.previousResponseData && onRestore && (
                    <div className="flex justify-end pt-0.5">
                      <button
                        type="button"
                        disabled={restoringId === entry.id}
                        onClick={() => void handleRestoreClick(entry)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-emerald-500 hover:text-emerald-700 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>{restoringId === entry.id ? 'Restoring...' : 'Restore Previous Version'}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
