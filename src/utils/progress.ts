import {
  RequirementDefinition,
  RequirementResponseDoc,
} from '../types/badge';
import { getRequirementCompletionInfo } from './requirementLogic';

export type RequirementCompletionState = 'not_started' | 'in_progress' | 'completed';

export function getRequirementState(
  req: RequirementDefinition,
  responseDoc?: RequirementResponseDoc
): RequirementCompletionState {
  return getRequirementCompletionInfo(req, responseDoc?.responseData).state;
}

export function calculateEnrollmentProgress(
  requirements: RequirementDefinition[],
  responses: Record<string, RequirementResponseDoc>
): { completed: number; total: number; percentage: number } {
  const total = requirements.length;
  if (total === 0) return { completed: 0, total: 0, percentage: 0 };
  const completed = requirements.filter(
    (req) => getRequirementState(req, responses[req.id]) === 'completed'
  ).length;
  const percentage = Math.round((completed / total) * 100);
  return { completed, total, percentage };
}

export function formatFirestoreTimestamp(ts: unknown): string {
  if (!ts) return '';
  try {
    if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
      return (ts as { toDate: () => Date }).toDate().toLocaleDateString();
    }
    if (typeof ts === 'string' || typeof ts === 'number') {
      const d = new Date(ts);
      if (!Number.isNaN(d.getTime())) return d.toLocaleDateString();
    }
  } catch {
    return '';
  }
  return '';
}
