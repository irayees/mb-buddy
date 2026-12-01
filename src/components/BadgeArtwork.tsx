import { useState } from 'react';

interface BadgeArtworkProps {
  src?: string;
  alt: string;
  size?: 'sm' | 'md' | 'lg';
  isEagleRequired?: boolean;
}

const SIZE_MAP = {
  sm: 'h-10 w-10 text-xs',
  md: 'h-14 w-14 text-sm',
  lg: 'h-16 w-16 text-base',
};

const PALETTES: [string, string][] = [
  ['#065f46', '#10b981'],
  ['#1e3a8a', '#3b82f6'],
  ['#7c2d12', '#f97316'],
  ['#581c87', '#a855f7'],
  ['#115e59', '#14b8a6'],
  ['#881337', '#f43f5e'],
  ['#365314', '#84cc16'],
  ['#1e293b', '#64748b'],
];

function getInitials(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .split(/\s+/)
    .filter((w) => w && !['and', 'in', 'the', 'of'].includes(w.toLowerCase()));
  if (words.length === 0) return 'MB';
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return (words[0][0] + words[1][0] + (words[2]?.[0] ?? '')).toUpperCase();
}

function hashPalette(name: string): [string, string] {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) >>> 0;
  }
  return PALETTES[h % PALETTES.length];
}

export function BadgeArtwork({
  src,
  alt,
  size = 'md',
  isEagleRequired = false,
}: BadgeArtworkProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [bgDark, bgAccent] = hashPalette(alt);
  const initials = getInitials(alt);
  const ringClass = isEagleRequired
    ? 'ring-2 ring-slate-400 border-2 border-white shadow-xs'
    : 'ring-2 ring-emerald-700/80 border-2 border-white shadow-xs';

  if (src && !src.startsWith('emblem:') && !imgFailed) {
    return (
      <img
        src={src}
        alt={alt}
        onError={() => setImgFailed(true)}
        className={`${SIZE_MAP[size]} rounded-full object-cover shrink-0 bg-slate-100 ${ringClass}`}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={alt}
      style={{
        background: `radial-gradient(circle at 30% 25%, ${bgAccent}, ${bgDark})`,
      }}
      className={`${SIZE_MAP[size]} rounded-full shrink-0 flex flex-col items-center justify-center font-extrabold tracking-tight text-white select-none relative overflow-hidden ${ringClass}`}
    >
      <span className="leading-none drop-shadow-xs">{initials}</span>
      {isEagleRequired && (
        <span className="mt-0.5 rounded-full bg-white/20 px-1 text-[7px] font-bold uppercase tracking-wider leading-tight">
          Eagle
        </span>
      )}
    </div>
  );
}
