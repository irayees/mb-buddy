import { BadgeDefinition } from '../../types/badge';

const modules = import.meta.glob('./*.json', { eager: true }) as Record<
  string,
  { default: BadgeDefinition }
>;

const PREFERRED_ORDER = [
  'citizenship-in-the-nation',
  'citizenship-in-the-world',
  'personal-management',
];

export const BADGE_CATEGORIES = ['All', 'Eagle Required'] as const;

export const BADGE_LIST: BadgeDefinition[] = Object.values(modules)
  .map((m) => m.default)
  .sort((a, b) => {
    const ia = PREFERRED_ORDER.indexOf(a.id);
    const ib = PREFERRED_ORDER.indexOf(b.id);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.name.localeCompare(b.name);
  });

export const BADGE_CATALOG: Record<string, BadgeDefinition> = Object.fromEntries(
  BADGE_LIST.map((b) => [b.id, b])
);
