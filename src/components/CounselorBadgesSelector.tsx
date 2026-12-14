import React, { useEffect, useMemo, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';

export interface BadgeOption {
  id: string;
  name: string;
  eagleRequired?: boolean;
}

interface CounselorBadgesSelectorProps {
  uid: string;
  initialSelectedBadges?: string[];
  badgeOptions: BadgeOption[];
}

export const CounselorBadgesSelector: React.FC<CounselorBadgesSelectorProps> = ({
  uid,
  initialSelectedBadges = [],
  badgeOptions,
}) => {
  const [selected, setSelected] = useState<string[]>(initialSelectedBadges);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setSelected(initialSelectedBadges || []);
  }, [JSON.stringify(initialSelectedBadges || [])]);

  const filteredBadges = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return badgeOptions;
    return badgeOptions.filter((b) => b.name.toLowerCase().includes(q) || b.id.toLowerCase().includes(q));
  }, [badgeOptions, search]);

  const toggleBadge = (badgeId: string) => {
    setStatusMsg(null);
    setSelected((prev) =>
      prev.includes(badgeId) ? prev.filter((id) => id !== badgeId) : [...prev, badgeId]
    );
  };

  const handleSave = async () => {
    if (!uid) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      await updateDoc(doc(db, 'users', uid), {
        taughtBadges: selected,
      });
      setStatusMsg({ type: 'ok', text: `Saved ${selected.length} merit badge${selected.length === 1 ? '' : 's'} you teach.` });
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err?.message || 'Failed to save merit badges.' });
    } finally {
      setSaving(false);
    }
  };

  const hasChanges = useMemo(() => {
    const a = [...(initialSelectedBadges || [])].sort();
    const b = [...selected].sort();
    return JSON.stringify(a) !== JSON.stringify(b);
  }, [initialSelectedBadges, selected]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Merit Badges I Teach</h2>
          <p className="mt-1 text-sm text-slate-600">
            Select the Scouting America merit badges you are approved to counsel. Scouts can link you inside those specific badge workbooks.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !hasChanges}
          className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Merit Badges'}
        </button>
      </div>

      {selected.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {selected.map((id) => {
            const found = badgeOptions.find((b) => b.id === id);
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800"
              >
                {found?.name || id}
                <button
                  type="button"
                  onClick={() => toggleBadge(id)}
                  aria-label={`Remove ${found?.name || id}`}
                  className="ml-0.5 text-emerald-700 hover:text-emerald-950"
                >
                  ×
                </button>
              </span>
            );
          })}
        </div>
      )}

      <div className="mt-4">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search merit badges to add or remove..."
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
        />
      </div>

      <div className="mt-3 max-h-56 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
        {filteredBadges.length === 0 ? (
          <div className="p-4 text-center text-sm text-slate-500">No merit badges match "{search}".</div>
        ) : (
          filteredBadges.map((badge) => {
            const checked = selected.includes(badge.id);
            return (
              <label
                key={badge.id}
                className="flex cursor-pointer items-center justify-between px-3.5 py-2.5 text-sm hover:bg-slate-50"
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleBadge(badge.id)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span className="font-medium text-slate-800">{badge.name}</span>
                  {badge.eagleRequired && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                      Eagle
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-400">{checked ? 'Selected' : 'Select'}</span>
              </label>
            );
          })
        )}
      </div>

      {statusMsg && (
        <p
          className={`mt-3 text-sm font-medium ${
            statusMsg.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
          }`}
        >
          {statusMsg.text}
        </p>
      )}
    </div>
  );
};
