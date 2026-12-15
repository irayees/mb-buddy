export type ResponseType =
  | 'short_text'
  | 'long_text'
  | 'number'
  | 'date'
  | 'photo'
  | 'multi_photo'
  | 'file'
  | 'table'
  | 'budget'
  | 'activity_log'
  | 'multi_part'
  | 'acknowledgement';

export interface FieldDefinition {
  key: string;
  label: string;
  type: 'text' | 'number' | 'currency' | 'date' | 'select';
  placeholder?: string;
  options?: string[];
  required?: boolean;
}

export interface ResourceReference {
  resourceId: string;
  title?: string;
  resourceType?: 'video' | 'website' | 'pdf';
  section?: string;
  pageReference?: string;
  note?: string;
  url?: string;
}

export interface SubRequirementDefinition {
  id: string;
  number: string;
  title?: string;
  officialText: string;
  responseType: Exclude<ResponseType, 'multi_part'>;
  fields?: FieldDefinition[];
  defaultRows?: Record<string, string | number>[];
  resourceRefs?: ResourceReference[];
  helperPrompt?: string;
  selectionCount?: number;
  childOptionIds?: string[];
}

export interface RequirementDefinition {
  id: string;
  badgeId: string;
  version: string;
  number: string;
  title?: string;
  officialText: string;
  responseType: ResponseType;
  subRequirements?: SubRequirementDefinition[];
  fields?: FieldDefinition[];
  defaultRows?: Record<string, string | number>[];
  resourceRefs?: ResourceReference[];
  helperPrompt?: string;
  selectionCount?: number;
  sortOrder: number;
}

export interface BadgeVersion {
  versionId: string;
  effectiveDate?: string;
  sourceUrl?: string;
  sourceLabel?: string;
  lastVerified?: string;
  requirements: RequirementDefinition[];
}

export interface BadgeDefinition {
  id: string;
  name: string;
  slug: string;
  imageUrl: string;
  description: string;
  isEagleRequired?: boolean;
  eagleOptionGroup?: string;
  category?: string;
  safetyNotice?: string;
  officialPageUrl?: string;
  digitalResourceGuideUrl?: string;
  pamphletPdfUrl?: string;
  scoutShopUrl?: string;
  activeVersion: string;
  versions: Record<string, BadgeVersion>;
}

export interface CounselorInfo {
  hasCounselor: boolean;
  name: string;
  email?: string;
  phone?: string;
}

export interface BadgeEnrollment {
  id: string;
  badgeId: string;
  requirementVersion: string;
  counselor: CounselorInfo;
  targetCompletionDate?: string;
  startedAt?: unknown;
  updatedAt?: unknown;
  status: 'active' | 'workbook_complete';
  shareId?: string;
  shareEnabled?: boolean;
}

export interface AttachmentMetadata {
  id: string;
  storagePath: string;
  downloadUrl: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  caption?: string;
  width?: number;
  height?: number;
  uploadedAt: string;
}

export interface BudgetEntry {
  id: string;
  date: string;
  category: string;
  description?: string;
  plannedAmount: number;
  actualAmount: number;
}

export interface TableRowEntry {
  id: string;
  values: Record<string, string | number>;
}

export interface StructuredResponseValue {
  text?: string;
  numberValue?: number | null;
  dateValue?: string;
  acknowledged?: boolean;
  budgetEntries?: BudgetEntry[];
  tableRows?: TableRowEntry[];
  attachments?: AttachmentMetadata[];
  parts?: Record<string, StructuredResponseValue>;
  selectedOptionIds?: string[];
}

export type CounselorReviewStatus =
  | 'not_reviewed'
  | 'needs_revision'
  | 'resubmitted'
  | 'signed_off';

export interface CounselorRequirementReview {
  status: CounselorReviewStatus;
  notes?: string;
  updatedByUid?: string;
  updatedByName?: string;
  updatedAt?: unknown;
  resubmittedAt?: string;
}

export interface RequirementResponseDoc {
  requirementId: string;
  responseData: StructuredResponseValue;
  counselorReview?: CounselorRequirementReview;
  updatedAt?: unknown;
}

export interface WorkbookRevisionEntry {
  id: string;
  requirementId: string;
  requirementNumber?: string;
  actorUid: string;
  actorName: string;
  actorRole: 'scout' | 'counselor';
  action: string;
  previousValue: string;
  newValue: string;
  previousResponseData?: StructuredResponseValue;
  newResponseData?: StructuredResponseValue;
  createdAt?: unknown;
}

export interface LearningResource {
  id: string;
  badgeId: string;
  requirementNumber?: string;
  title: string;
  category: 'library' | 'resource';
  type: 'pamphlet_placeholder' | 'official_guide' | 'worksheet' | 'calculator' | 'article';
  resourceType?: 'video' | 'website' | 'pdf';
  description: string;
  url?: string;
  section?: string;
  pageReference?: string;
  source: string;
  lastVerified?: string;
}
