import { LearningResource } from '../types/badge';
import { BADGE_LIST } from './badges';

export const GLOBAL_SCOUTING_RESOURCES: LearningResource[] = [
  {
    id: 'scouting-all-merit-badges',
    badgeId: 'general',
    title: 'Scouting America — Complete A–Z Merit Badge Directory',
    category: 'resource',
    type: 'official_guide',
    description:
      'Official Scouting.org directory containing current requirements, downloadable pamphlet links, and requirement-by-requirement study resources for every merit badge.',
    url: 'https://www.scouting.org/skills/merit-badges/all/',
    source: 'Scouting.org',
    lastVerified: '2026-12-01',
  },
  {
    id: 'scouting-guide-to-advancement',
    badgeId: 'general',
    title: 'Guide to Advancement — Section 7.0.0.0 (The Merit Badge Program)',
    category: 'resource',
    type: 'official_guide',
    description:
      'Official Scouting America policies governing Merit Badge Counselors, Blue Cards, requirement versioning (Topic 7.0.4.3), and individual testing rules.',
    url: 'https://www.scouting.org/resources/guide-to-advancement/the-merit-badge-program/',
    source: 'Scouting.org',
    lastVerified: '2026-12-01',
  },
  {
    id: 'scouting-youth-protection',
    badgeId: 'general',
    title: 'Scouting America Youth Protection & Barriers to Abuse',
    category: 'resource',
    type: 'official_guide',
    description:
      'Mandatory two-adult communication guidelines and youth safety standards for all merit badge counseling sessions and electronic messages.',
    url: 'https://www.scouting.org/about/youth-protection/',
    source: 'Scouting.org',
    lastVerified: '2026-12-01',
  },
  {
    id: 'scouting-guide-to-safe-scouting',
    badgeId: 'general',
    title: 'Guide to Safe Scouting (Safe Swim Defense, Safety Afloat & Range Rules)',
    category: 'resource',
    type: 'official_guide',
    description:
      'Official safety supervision rules required for aquatics, climbing, shooting sports, hiking, cycling, and outdoor merit badges.',
    url: 'https://www.scouting.org/health-and-safety/gss/',
    source: 'Scouting.org',
    lastVerified: '2026-12-01',
  },
];

export const LEARNING_RESOURCES: LearningResource[] = [
  ...GLOBAL_SCOUTING_RESOURCES,
  ...BADGE_LIST.flatMap((badge): LearningResource[] => {
    const version = badge.versions[badge.activeVersion];
    const reqs = version?.requirements ?? [];
    const baseUrl = badge.officialPageUrl ?? `https://www.scouting.org/merit-badges/${badge.slug}/`;

    const mainHubEntry: LearningResource = {
      id: `${badge.id}-official`,
      badgeId: badge.id,
      title: `${badge.name} — Official Requirements & Merit Badge Resources`,
      category: 'resource',
      type: 'official_guide',
      description: `Official Scouting.org page for ${badge.name} featuring current 2026 requirements, digital pamphlet access, and requirement-specific reference links.`,
      url: baseUrl,
      source: 'Scouting.org',
      lastVerified: '2026-12-01',
    };

    const libraryPamphletEntry: LearningResource = {
      id: `${badge.id}-pamphlet`,
      badgeId: badge.id,
      title: `${badge.name} Merit Badge Pamphlet & Study Guide`,
      category: 'library',
      type: 'pamphlet_placeholder',
      description: `${badge.description} Access the official Scouting.org ${badge.name} guide and requirement reference links.`,
      url: baseUrl,
      source: 'Scouting.org',
      lastVerified: '2026-12-01',
    };

    const requirementResources: LearningResource[] = reqs.map((req) => ({
      id: `${badge.id}-req-${req.number}-resource`,
      badgeId: badge.id,
      requirementNumber: req.number,
      title: `Req ${req.number}: ${req.title ?? badge.name} — Official Scouting.org Reference`,
      category: 'resource',
      type: 'article',
      description:
        req.resourceRefs?.[0]?.note ??
        `Official Scouting.org reference links, safety notes, and study materials for ${badge.name} Requirement ${req.number}.`,
      url: req.resourceRefs?.[0]?.url ?? baseUrl,
      section: `Requirement ${req.number}`,
      source: 'Scouting.org',
      lastVerified: '2026-12-01',
    }));

    return [mainHubEntry, libraryPamphletEntry, ...requirementResources];
  }),
];
