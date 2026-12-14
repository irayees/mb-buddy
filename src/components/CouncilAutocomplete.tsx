import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { BSA_COUNCILS } from '../data/councils';

interface CouncilAutocompleteProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function CouncilAutocomplete({
  id = 'council',
  value,
  onChange,
  placeholder = 'Type council name or state (e.g., Silicon Valley Monterey Bay)',
}: CouncilAutocompleteProps) {
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return BSA_COUNCILS;

    const startsWith: typeof BSA_COUNCILS = [];
    const containsName: typeof BSA_COUNCILS = [];
    const matchesState: typeof BSA_COUNCILS = [];

    for (const item of BSA_COUNCILS) {
      const nameLower = item.name.toLowerCase();
      const stateLower = item.state.toLowerCase();
      if (nameLower.startsWith(q)) {
        startsWith.push(item);
      } else if (nameLower.includes(q)) {
        containsName.push(item);
      } else if (stateLower === q || stateLower.startsWith(q)) {
        matchesState.push(item);
      }
    }

    return [...startsWith, ...containsName, ...matchesState];
  }, [value]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [value]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  function selectCouncil(name: string) {
    onChange(name);
    setOpen(false);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      return;
    }
    if (!open || filtered.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Enter') {
      const selected = filtered[highlightedIndex];
      if (selected) {
        e.preventDefault();
        selectCouncil(selected.name);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          autoComplete="off"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-3.5 pr-16 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
        />
        <div className="absolute right-2.5 flex items-center gap-1">
          {value && (
            <button
              type="button"
              aria-label="Clear council"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange('');
                setOpen(true);
              }}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            aria-label="Toggle council list"
            onMouseDown={(e) => {
              e.preventDefault();
              setOpen((prev) => !prev);
            }}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {open && (
        <ul
          role="listbox"
          className="absolute z-50 mt-1.5 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
        >
          {filtered.length > 0 ? (
            filtered.map((item, idx) => {
              const isSelected = value.trim().toLowerCase() === item.name.toLowerCase();
              const isHighlighted = idx === highlightedIndex;
              return (
                <li
                  key={`${item.name}-${item.state}`}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectCouncil(item.name);
                  }}
                  className={`flex cursor-pointer items-center justify-between px-3.5 py-2 text-sm ${
                    isHighlighted
                      ? 'bg-emerald-50 text-emerald-900'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="font-medium">{item.name}</span>
                  <span className="flex items-center gap-2 text-xs text-slate-400">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">
                      {item.state}
                    </span>
                    {isSelected && <Check className="h-3.5 w-3.5 text-emerald-600" />}
                  </span>
                </li>
              );
            })
          ) : (
            <li className="px-3.5 py-2.5 text-xs text-slate-500">
              No matching council found — your typed entry &ldquo;{value.trim()}&rdquo; will be saved.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
