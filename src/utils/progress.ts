import {
  RequirementDefinition,
  RequirementResponseDoc,
  ResponseType,
  StructuredResponseValue,
} from '../types/badge';

export type ItemCompletionState = 'not_started' | 'in_progress' | 'completed';

export interface ProgressSummary {
  completed: number;
  total: number;
  percentage: number;
}

export function evaluateLeafCompletion(
  responseType: Exclude<ResponseType, 'multi_part'>,
  value?: StructuredResponseValue
): ItemCompletionState {
  if (!value) return 'not_started';

  switch (responseType) {
    case 'short_text':
    case 'long_text': {
      const trimmed = (value.text ?? '').trim();
      if (!trimmed) return 'not_started';
      return trimmed.length >= 2 ? 'completed' : 'in_progress';
    }
    case 'number':
      return typeof value.numberValue === 'number' && !Number.isNaN(value.numberValue)
        ? 'completed'
        : 'not_started';
    case 'date':
      return value.dateValue ? 'completed' : 'not_started';
    case 'acknowledgement':
      return value.acknowledged ? 'completed' : 'not_started';
    case 'photo':
    case 'multi_photo':
    case 'file':
      return (value.attachments?.length ?? 0) > 0 ? 'completed' : 'not_started';
    case 'budget':
      return (value.budgetEntries?.length ?? 0) > 0 ? 'completed' : 'not_started';
    case 'table':
    case 'activity_log':
      return (value.tableRows?.length ?? 0) > 0 ? 'completed' : 'not_started';
    default:
      return 'not_started';
  }
}

export function getRequirementState(
  req: RequirementDefinition,
  doc?: RequirementResponseDoc
): ItemCompletionState {
  const data = doc?.responseData;
  if (req.responseType !== 'multi_part') {
    return evaluateLeafCompletion(req.responseType, data);
  }

  const parts = req.subRequirements ?? [];
  if (parts.length === 0) return 'not_started';

  const states = parts.map((sub) =>
    evaluateLeafCompletion(sub.responseType, data?.parts?.[sub.id])
  );

  if (states.every((s) => s === 'completed')) return 'completed';
  if (states.some((s) => s !== 'not_started')) return 'in_progress';
  return 'not_started';
}

export function calculateEnrollmentProgress(
  requirements: RequirementDefinition[],
  responses: Record<string, RequirementResponseDoc>
): ProgressSummary {
  let completed = 0;
  let total = 0;

  for (const req of requirements) {
    const data = responses[req.id]?.responseData;
    if (req.responseType === 'multi_part' && req.subRequirements?.length) {
      for (const sub of req.subRequirements) {
        total += 1;
        if (evaluateLeafCompletion(sub.responseType, data?.parts?.[sub.id]) === 'completed') {
          completed += 1;
        }
      }
    } else if (req.responseType !== 'multi_part') {
      total += 1;
      if (evaluateLeafCompletion(req.responseType, data) === 'completed') {
        completed += 1;
      }
    }
  }

  const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);
  return { completed, total, percentage };
}

export function formatFirestoreTimestamp(ts: unknown): string | null {
  if (!ts || typeof ts !== 'object') return null;
  const maybeTimestamp = ts as { toDate?: () => Date };
  if (typeof maybeTimestamp.toDate === 'function') {
    return maybeTimestamp.toDate().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  return null;
}
