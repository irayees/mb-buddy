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

export type RequirementKind = 'response' | 'group' | 'choice_group' | 'informational';

export interface ChoiceRule {
  requiredCount: number;
  maximumSelections?: number;
}

export interface ValidationDefinition {
  minLength?: number;
  minRows?: number;
  requiredFields?: string[];
  manualReadyAllowed?: boolean;
}

export interface PdfPresentationDefinition {
  renderer?: 'text' | 'structured_text' | 'choice_group' | 'comparison_table' | 'money_13_week' | 'weekly_schedule' | 'project_plan' | 'image_evidence' | 'generic_table';
  landscape?: boolean;
}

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
  resourceRefs?: ResourceReference[];
  helperPrompt?: string;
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
  resourceRefs?: ResourceReference[];
  helperPrompt?: string;
  sortOrder: number;
  kind?: RequirementKind;
  children?: RequirementDefinition[];
  choiceRule?: ChoiceRule;
  validation?: ValidationDefinition;
  pdf?: PdfPresentationDefinition;
  /** True once the Scout explicitly marks meaningful written work ready for a counselor. */
  readyForCounselor?: boolean;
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
  selectedIds?: string[];
  readyForCounselor?: boolean;
  moneyWeeks?: MoneyWeek[];
}

export interface MoneyLineItem {
  id: string;
  label: string;
  amount: number;
}

export interface MoneyWeek {
  weekNumber: number;
  startDate?: string;
  endDate?: string;
  expectedIncome: MoneyLineItem[];
  expectedExpenses: MoneyLineItem[];
  expectedSavings: MoneyLineItem[];
  actualIncome: MoneyLineItem[];
  actualExpenses: MoneyLineItem[];
  actualSavings: MoneyLineItem[];
  notes?: string;
}

export interface RequirementResponseDoc {
  requirementId: string;
  responseData: StructuredResponseValue;
  updatedAt?: unknown;
}

export interface LearningResource {
  id: string;
  badgeId: string;
  requirementNumber?: string;
  title: string;
  category: 'library' | 'resource';
  type: 'pamphlet_placeholder' | 'official_guide' | 'worksheet' | 'calculator' | 'article';
  description: string;
  url?: string;
  section?: string;
  pageReference?: string;
  source: string;
  lastVerified?: string;
}
