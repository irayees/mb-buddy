import { BadgeDefinition } from '../../types/badge';
import { CITIZENSHIP_IN_THE_NATION } from './citizenship-in-the-nation';
import { CITIZENSHIP_IN_THE_WORLD } from './citizenship-in-the-world';
import { PERSONAL_MANAGEMENT } from './personal-management';

export const BADGE_CATEGORIES = ['All', 'Eagle Required'] as const;

// Add future merit badges to this array one at a time
export const BADGE_LIST: BadgeDefinition[] = [
  CITIZENSHIP_IN_THE_NATION,
  CITIZENSHIP_IN_THE_WORLD,
  PERSONAL_MANAGEMENT,
];

export const BADGE_CATALOG: Record<string, BadgeDefinition> = Object.fromEntries(
  BADGE_LIST.map((b) => [b.id, b])
);
