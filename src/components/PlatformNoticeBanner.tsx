import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { AlertTriangle, Info, Megaphone, X } from 'lucide-react';
import { db } from '../firebase/config';

interface PlatformNotice {
  enabled?: boolean;
  level?: 'info' | 'warning' | 'announcement';
  title?: string;
  message?: string;
}

export function PlatformNoticeBanner() {
  const [notice, setNotice] = useState<PlatformNotice | null>(null);
  const [dismissedKey, setDismissedKey] = useState<string>('');

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'systemConfig', 'platform'),
      (snap) => {
        if (snap.exists()) {
          setNotice(snap.data() as PlatformNotice);
        } else {
          setNotice(null);
        }
      },
      () => {
        setNotice(null);
      }
    );
    return () => unsub();
  }, []);

  if (!notice?.enabled || !notice?.message) return null;
  const noticeKey = `${notice.level || 'info'}:${notice.title || ''}:${notice.message}`;
  if (dismissedKey === noticeKey) return null;

  const isWarning = notice.level === 'warning';
  const Icon = isWarning ? AlertTriangle : notice.level === 'announcement' ? Megaphone : Info;

  return (
    <div
      className={`border-b px-4 py-2.5 text-xs ${
        isWarning
          ? 'border-amber-200 bg-amber-50 text-amber-950'
          : 'border-emerald-200 bg-emerald-50 text-emerald-950'
      }`}
    >
      <div className="mx-auto max-w-6xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Icon
            className={`h-4 w-4 shrink-0 ${
              isWarning ? 'text-amber-700' : 'text-emerald-700'
            }`}
          />
          <p className="truncate sm:whitespace-normal">
            {notice.title && <span className="font-bold mr-1.5">{notice.title}:</span>}
            <span>{notice.message}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDismissedKey(noticeKey)}
          aria-label="Dismiss announcement"
          className="rounded-lg p-1 text-slate-500 hover:bg-black/5 hover:text-slate-800 shrink-0"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
