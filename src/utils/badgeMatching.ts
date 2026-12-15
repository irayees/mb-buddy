import { BADGE_CATALOG, BADGE_LIST } from '../data/badges';

export function slugifyBadgeKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const NAME_AND_SLUG_TO_CANONICAL_ID: Map<string, string> = (() => {
  const map = new Map<string, string>();
  for (const badge of BADGE_LIST) {
    map.set(badge.id.toLowerCase(), badge.id);
    map.set(slugifyBadgeKey(badge.id), badge.id);
    map.set(badge.name.toLowerCase(), badge.id);
    map.set(slugifyBadgeKey(badge.name), badge.id);
  }
  return map;
})();

/**
 * Normalizes any badge identifier (canonical slug, display name, or casing/punctuation variant)
 * to its canonical BADGE_CATALOG id when known, or a normalized slug otherwise.
 */
export function normalizeBadgeId(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (BADGE_CATALOG[trimmed]) return trimmed;
  const lower = trimmed.toLowerCase();
  const byLower = NAME_AND_SLUG_TO_CANONICAL_ID.get(lower);
  if (byLower) return byLower;
  const slug = slugifyBadgeKey(trimmed);
  return NAME_AND_SLUG_TO_CANONICAL_ID.get(slug) || slug;
}

/**
 * Scans notification text (title + message) for a merit badge name from BADGE_LIST.
 * Matches longest badge names first to avoid partial collisions (e.g. "Citizenship in the Nation" vs "Citizenship").
 */
const BADGES_SORTED_BY_NAME_LENGTH = [...BADGE_LIST].sort(
  (a, b) => b.name.length - a.name.length
);

export function findBadgeMentionedInText(text?: string | null): { id: string; name: string } | null {
  if (!text || typeof text !== 'string') return null;
  const lower = text.toLowerCase();
  for (const badge of BADGES_SORTED_BY_NAME_LENGTH) {
    if (lower.includes(badge.name.toLowerCase())) {
      return { id: badge.id, name: badge.name };
    }
  }
  return null;
}
