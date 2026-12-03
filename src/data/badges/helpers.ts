import {
  FieldDefinition,
  RequirementDefinition,
  ResourceReference,
  ResponseType,
  SheetPreset,
  SubRequirementDefinition,
} from '../../types/badge';

let resSeq = 0;

export function res(
  title: string,
  url: string,
  resourceType: 'video' | 'website' | 'pdf' = url.includes('youtu') || url.includes('vimeo')
    ? 'video'
    : url.toLowerCase().endsWith('.pdf') || url.toLowerCase().endsWith('.docx')
    ? 'pdf'
    : 'website'
): ResourceReference {
  resSeq += 1;
  return {
    resourceId: `res-${resSeq}`,
    title,
    url,
    resourceType,
  };
}

export function sub(
  id: string,
  number: string,
  officialText: string,
  responseType: Exclude<ResponseType, 'multi_part'>,
  opts?: {
    resources?: ResourceReference[];
    fields?: FieldDefinition[];
    helperPrompt?: string;
  }
): SubRequirementDefinition {
  return {
    id,
    number,
    officialText,
    responseType,
    resourceRefs: opts?.resources,
    fields: opts?.fields,
    helperPrompt: opts?.helperPrompt,
  };
}

export function req(
  badgeId: string,
  id: string,
  number: string,
  officialText: string,
  responseType: ResponseType,
  sortOrder: number,
  opts?: {
    subRequirements?: SubRequirementDefinition[];
    resources?: ResourceReference[];
    fields?: FieldDefinition[];
    sheetPresets?: SheetPreset[];
    helperPrompt?: string;
  }
): RequirementDefinition {
  return {
    id,
    badgeId,
    version: '2026',
    number,
    officialText,
    responseType,
    subRequirements: opts?.subRequirements,
    resourceRefs: opts?.resources,
    fields: opts?.fields,
    sheetPresets: opts?.sheetPresets,
    helperPrompt: opts?.helperPrompt,
    sortOrder,
  };
}
