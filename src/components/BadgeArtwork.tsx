import { useState } from 'react';
import { Award } from 'lucide-react';

interface BadgeArtworkProps {
  src: string;
  alt: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<BadgeArtworkProps['size']>, string> = {
  sm: 'h-10 w-10',
  md: 'h-14 w-14',
  lg: 'h-20 w-20',
};

export function BadgeArtwork({ src, alt, size = 'md' }: BadgeArtworkProps) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = src.startsWith('/')
    ? `${import.meta.env.BASE_URL}${src.slice(1)}`
    : src;

  if (failed || !src) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} shrink-0 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center border border-emerald-200`}
        aria-label={alt}
      >
        <Award className="h-1/2 w-1/2" />
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      onError={() => setFailed(true)}
      className={`${SIZE_CLASSES[size]} shrink-0 rounded-full object-cover border border-slate-200 bg-white`}
    />
  );
}
