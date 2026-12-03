import { LearningResource } from '../types/badge';
import { BADGE_LIST } from './badges';
import { parseResourceLink } from '../utils/urlDisplay';

export const GLOBAL_SCOUTING_RESOURCES: LearningResource[] = [];

export const LEARNING_RESOURCES: LearningResource[] = BADGE_LIST.flatMap((badge): LearningResource[] => {
  const items: LearningResource[] = [];

  if (badge.pamphletPdfUrl) {
    items.push({
      id: `${badge.id}-pamphlet`,
      badgeId: badge.id,
      title: `${badge.name} Official Merit Badge Pamphlet`,
      category: 'library',
      type: 'pamphlet_placeholder',
      resourceType: 'pdf',
      description: `Official downloadable Scouting America ${badge.name} Merit Badge Pamphlet PDF.`,
      url: badge.pamphletPdfUrl,
      source: 'scouting.org',
      lastVerified: '2026-12-01',
    });
  }

  if (badge.digitalResourceGuideUrl) {
    items.push({
      id: `${badge.id}-digital-guide`,
      badgeId: badge.id,
      title: `${badge.name} Digital Resource Guide`,
      category: 'library',
      type: 'official_guide',
      resourceType: 'website',
      description: `Interactive Digital Resource Guide on Scouting.org for ${badge.name}.`,
      url: badge.digitalResourceGuideUrl,
      source: 'scouting.org',
      lastVerified: '2026-12-01',
    });
  }

  const version = badge.versions[badge.activeVersion];
  for (const req of version?.requirements ?? []) {
    const seenUrls = new Set<string>();

    const addRef = (
      ref: { resourceId: string; title?: string; url?: string; resourceType?: 'video' | 'website' | 'pdf' },
      reqLabel: string,
      reqText: string
    ) => {
      if (!ref.url || seenUrls.has(ref.url)) return;
      seenUrls.add(ref.url);
      const parsed = parseResourceLink(ref.title, ref.url, ref.resourceType);
      items.push({
        id: ref.resourceId,
        badgeId: badge.id,
        requirementNumber: reqLabel,
        title: parsed.cleanTitle,
        category: 'resource',
        type: 'article',
        resourceType: parsed.kind,
        description: reqText,
        url: ref.url,
        section: reqLabel,
        source: parsed.domain,
        lastVerified: '2026-12-01',
      });
    };

    for (const ref of req.resourceRefs ?? []) {
      addRef(ref, `Requirement ${req.number}`, req.officialText);
    }
    for (const subReq of req.subRequirements ?? []) {
      for (const ref of subReq.resourceRefs ?? []) {
        addRef(ref, `Requirement ${req.number}${subReq.number}`, subReq.officialText);
      }
    }
  }

  return items;
});
