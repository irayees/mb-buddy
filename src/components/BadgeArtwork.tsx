import React from 'react';

export interface BadgeArtworkProps {
  src?: string;
  alt: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  isEagleRequired?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BadgeArtworkProps['size']>, string> = {
  sm: 'h-10 w-10',
  md: 'h-12 w-12',
  lg: 'h-16 w-16',
  xl: 'h-20 w-20',
};

function resolveBadgeKey(src?: string, alt?: string): string {
  const raw = (src || '').replace(/^emblem:/i, '').trim().toLowerCase();
  if (raw.includes('nation') || (alt || '').toLowerCase().includes('nation')) {
    return 'citizenship-in-the-nation';
  }
  if (raw.includes('world') || (alt || '').toLowerCase().includes('world')) {
    return 'citizenship-in-the-world';
  }
  if (raw.includes('personal') || raw.includes('management') || (alt || '').toLowerCase().includes('personal')) {
    return 'personal-management';
  }
  return 'default';
}

function NationIcon() {
  return (
    <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="#EFF6FF" stroke="#1E3A8A" strokeWidth="3.5" />
      <circle cx="32" cy="32" r="25" fill="none" stroke="#93C5FD" strokeWidth="1" />
      {/* Three simple stars */}
      <circle cx="22" cy="15" r="1.6" fill="#DC2626" />
      <circle cx="32" cy="12" r="1.9" fill="#DC2626" />
      <circle cx="42" cy="15" r="1.6" fill="#DC2626" />
      {/* Classical dome & colonnade */}
      <rect x="30.8" y="16" width="2.4" height="4" rx="1" fill="#1E3A8A" />
      <path d="M21 29 C21 22, 43 22, 43 29 Z" fill="#2563EB" />
      <rect x="19" y="29" width="26" height="3" rx="1" fill="#1E3A8A" />
      <rect x="21" y="33" width="3" height="10" rx="0.8" fill="#1E40AF" />
      <rect x="27.3" y="33" width="3" height="10" rx="0.8" fill="#1E40AF" />
      <rect x="33.7" y="33" width="3" height="10" rx="0.8" fill="#1E40AF" />
      <rect x="40" y="33" width="3" height="10" rx="0.8" fill="#1E40AF" />
      {/* Base steps */}
      <rect x="17" y="43.5" width="30" height="2.8" rx="1" fill="#1E3A8A" />
      <rect x="15" y="47" width="34" height="3" rx="1.2" fill="#DC2626" />
    </svg>
  );
}

function WorldIcon() {
  return (
    <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="#F0FDFA" stroke="#0F766E" strokeWidth="3.5" />
      <circle cx="32" cy="32" r="25" fill="none" stroke="#99F6E4" strokeWidth="1" />
      {/* Globe */}
      <circle cx="32" cy="30" r="14" fill="#DBEAFE" stroke="#0369A1" strokeWidth="2.2" />
      <ellipse cx="32" cy="30" rx="6.5" ry="14" fill="none" stroke="#0369A1" strokeWidth="1.6" />
      <line x1="18" y1="30" x2="46" y2="30" stroke="#0369A1" strokeWidth="1.6" />
      <path d="M20.5 23.5 Q32 26 43.5 23.5" fill="none" stroke="#0369A1" strokeWidth="1.4" />
      <path d="M20.5 36.5 Q32 34 43.5 36.5" fill="none" stroke="#0369A1" strokeWidth="1.4" />
      {/* Simple laurel arc */}
      <path
        d="M16 41 C20 48, 26 51, 32 51 C38 51, 44 48, 48 41"
        fill="none"
        stroke="#0D9488"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="32" cy="51" r="2" fill="#D97706" />
    </svg>
  );
}

function PersonalManagementIcon() {
  return (
    <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="#ECFDF5" stroke="#047857" strokeWidth="3.5" />
      <circle cx="32" cy="32" r="25" fill="none" stroke="#A7F3D0" strokeWidth="1" />
      {/* Rising growth bars */}
      <rect x="17" y="35" width="6" height="12" rx="1.5" fill="#10B981" />
      <rect x="26" y="29" width="6" height="18" rx="1.5" fill="#059669" />
      <rect x="35" y="22" width="6" height="25" rx="1.5" fill="#047857" />
      {/* Base line */}
      <line x1="15" y1="48" x2="49" y2="48" stroke="#065F46" strokeWidth="2.2" strokeLinecap="round" />
      {/* Coin / clock badge */}
      <circle cx="44" cy="21" r="7.5" fill="#FEF3C7" stroke="#D97706" strokeWidth="2" />
      <path
        d="M44 17.5 V21.2 L46.5 22.8"
        fill="none"
        stroke="#B45309"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DefaultBadgeIcon() {
  return (
    <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="#F8FAFC" stroke="#334155" strokeWidth="3.5" />
      <polygon
        points="32,14 36.5,26.5 49.5,26.5 39,34.5 43,47 32,39.5 21,47 25,34.5 14.5,26.5 27.5,26.5"
        fill="#10B981"
        stroke="#047857"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BadgeArtwork({
  src,
  alt,
  size = 'md',
  className = '',
}: BadgeArtworkProps) {
  const key = resolveBadgeKey(src, alt);
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <div
      role="img"
      aria-label={alt}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full select-none ${sizeClass} ${className}`}
    >
      {key === 'citizenship-in-the-nation' && <NationIcon />}
      {key === 'citizenship-in-the-world' && <WorldIcon />}
      {key === 'personal-management' && <PersonalManagementIcon />}
      {key === 'default' && <DefaultBadgeIcon />}
    </div>
  );
}
