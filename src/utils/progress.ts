import { RequirementDefinition, RequirementResponseDoc, ResponseType, StructuredResponseValue, MoneyWeek } from '../types/badge';

export type ItemCompletionState = 'not_started' | 'in_progress' | 'ready_for_review';
export interface NodeProgress { requiredUnits: number; readyUnits: number; state: ItemCompletionState; selectedUnits?: number; }

function textMeaningful(value?: string, minLength = 3) { return Boolean(value?.trim() && value.trim().length >= minLength); }

export function evaluateLeafCompletion(type: Exclude<ResponseType, 'multi_part'>, data?: StructuredResponseValue, manualReady = false): ItemCompletionState {
  if (!data) return 'not_started';
  let hasWork = false; let deterministic = false;
  switch (type) {
    case 'short_text': case 'long_text': hasWork = textMeaningful(data.text); deterministic = Boolean(data.readyForCounselor && hasWork); break;
    case 'number': hasWork = typeof data.numberValue === 'number'; deterministic = hasWork; break;
    case 'date': hasWork = Boolean(data.dateValue); deterministic = hasWork; break;
    case 'acknowledgement': hasWork = Boolean(data.acknowledged); deterministic = hasWork; break;
    case 'photo': case 'multi_photo': case 'file': hasWork = Boolean(data.attachments?.length); deterministic = hasWork; break;
    case 'table': case 'activity_log': hasWork = Boolean(data.tableRows?.length); deterministic = Boolean(data.tableRows?.length && data.tableRows.every((r) => Object.values(r.values).some((v) => String(v).trim()))); break;
    case 'budget': hasWork = Boolean(data.moneyWeeks?.length || data.budgetEntries?.length); deterministic = Boolean(data.moneyWeeks?.length === 13 || data.budgetEntries?.length); break;
    default: hasWork = Boolean(data.text?.trim());
  }
  if (deterministic || (manualReady && data.readyForCounselor && hasWork)) return 'ready_for_review';
  return hasWork ? 'in_progress' : 'not_started';
}

function childrenFor(node: RequirementDefinition): RequirementDefinition[] {
  return node.children ?? node.subRequirements?.map((sub) => ({ ...sub, badgeId: node.badgeId, version: node.version, kind: 'response' as const, sortOrder: node.sortOrder })) ?? [];
}

export function evaluateRequirementNode(node: RequirementDefinition, responses: Record<string, RequirementResponseDoc>): NodeProgress {
  const data = responses[node.id]?.responseData; const children = childrenFor(node);
  if (node.kind === 'informational') return { requiredUnits: 0, readyUnits: 0, state: 'not_started' };
  if (node.kind === 'choice_group' || node.choiceRule) {
    const selected = new Set(data?.selectedIds ?? []); const alternatives = children.filter((child) => selected.has(child.id));
    const required = node.choiceRule?.requiredCount ?? 1;
    const ready = Math.min(required, alternatives.reduce((sum, child) => sum + evaluateRequirementNode(child, responses[child.id] ? responses : { ...responses, [child.id]: { requirementId: child.id, responseData: data?.parts?.[child.id] ?? {} } }).readyUnits, 0));
    return { requiredUnits: required, readyUnits: ready, selectedUnits: alternatives.length, state: ready >= required ? 'ready_for_review' : alternatives.length ? 'in_progress' : 'not_started' };
  }
  if (children.length || node.kind === 'group') {
    const childProgress = children.map((child) => evaluateRequirementNode(child, responses[child.id] ? responses : { ...responses, [child.id]: { requirementId: child.id, responseData: data?.parts?.[child.id] ?? {} } }));
    const required = childProgress.reduce((sum, p) => sum + p.requiredUnits, 0); const ready = childProgress.reduce((sum, p) => sum + p.readyUnits, 0);
    return { requiredUnits: required, readyUnits: ready, state: ready === 0 ? 'not_started' : ready >= required ? 'ready_for_review' : 'in_progress' };
  }
  const state = node.responseType === 'multi_part'
    ? (children.length ? 'in_progress' : 'not_started')
    : evaluateLeafCompletion(node.responseType ?? 'long_text', data, node.validation?.manualReadyAllowed !== false);
  return { requiredUnits: 1, readyUnits: state === 'ready_for_review' ? 1 : 0, state };
}

export function calculateEnrollmentProgress(requirements: RequirementDefinition[], responses: Record<string, RequirementResponseDoc>) {
  const nodes = requirements.map((r) => evaluateRequirementNode(r, responses));
  const total = nodes.reduce((sum, p) => sum + p.requiredUnits, 0); const ready = nodes.reduce((sum, p) => sum + p.readyUnits, 0);
  return { total, completed: ready, ready, percentage: total ? Math.round((ready / total) * 100) : 0, state: ready === 0 ? 'not_started' : ready >= total ? 'ready_for_review' : 'in_progress' as ItemCompletionState };
}

export function calculateMoneyWeekTotals(week: MoneyWeek) {
  const sum = (items: { amount: number }[]) => items.reduce((total, item) => total + (Number(item.amount) || 0), 0);
  const expectedIncome = sum(week.expectedIncome), actualIncome = sum(week.actualIncome), expectedExpenses = sum(week.expectedExpenses), actualExpenses = sum(week.actualExpenses), expectedSavings = sum(week.expectedSavings), actualSavings = sum(week.actualSavings);
  return { expectedIncome, actualIncome, expectedExpenses, actualExpenses, expectedSavings, actualSavings, difference: actualIncome - actualExpenses - actualSavings };
}

export function toggleChoiceSelection(selectedIds: string[], id: string, maximumSelections?: number): string[] {
  if (selectedIds.includes(id)) return selectedIds.filter((selected) => selected !== id);
  if (maximumSelections !== undefined && selectedIds.length >= maximumSelections) return selectedIds;
  return [...selectedIds, id];
}

export function formatFirestoreTimestamp(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate?: () => Date }).toDate === 'function') return (value as { toDate: () => Date }).toDate().toLocaleDateString();
  return value instanceof Date ? value.toLocaleDateString() : String(value);
}

/** Legacy page helper retained while the workspace is incrementally refactored. */
export function getRequirementState(node: RequirementDefinition, response?: RequirementResponseDoc): 'not_started' | 'in_progress' | 'completed' {
  const result = evaluateRequirementNode(node, response ? { [node.id]: response } : {});
  return result.readyUnits >= result.requiredUnits && result.requiredUnits > 0 ? 'completed' : result.state === 'not_started' ? 'not_started' : 'in_progress';
}
