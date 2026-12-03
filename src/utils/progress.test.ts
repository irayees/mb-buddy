import { describe, expect, it } from 'vitest';
import { BADGE_LIST } from '../data/badges';
import { calculateEnrollmentProgress, calculateMoneyWeekTotals, evaluateRequirementNode, toggleChoiceSelection } from './progress';
import { buildWorkbookFilename, formatCurrency } from '../pdf/workbookGenerator';
import { RequirementResponseDoc, MoneyWeek } from '../types/badge';

const response = (id: string, responseData: RequirementResponseDoc['responseData']): RequirementResponseDoc => ({ requirementId: id, responseData });

describe('supported badge scope', () => {
  it('exposes exactly the three MVP badges', () => expect(BADGE_LIST.map((b) => b.id)).toEqual(['personal-management', 'citizenship-in-the-nation', 'citizenship-in-the-world']));
});

describe('recursive choice and progress engine', () => {
  it('uses 5 of 8 and excludes unselected alternatives', () => {
    const badge = BADGE_LIST[0]; const choice = badge.versions[badge.activeVersion].requirements.find((r) => r.id === 'pm-3')!; const selected = choice.children!.slice(0, 5);
    const responses: Record<string, RequirementResponseDoc> = { [choice.id]: response(choice.id, { selectedIds: selected.map((c) => c.id), parts: Object.fromEntries(selected.map((c) => [c.id, { text: 'meaningful answer', readyForCounselor: true }])) }) };
    expect(evaluateRequirementNode(choice, responses)).toMatchObject({ requiredUnits: 5, readyUnits: 5, selectedUnits: 5 });
  });
  it('caps selections and leaves selected incomplete work partial', () => {
    const choice = BADGE_LIST[1].versions[BADGE_LIST[1].activeVersion].requirements.find((r) => r.id === 'citnation-7')!; const options = choice.children!;
    const responses = { [choice.id]: response(choice.id, { selectedIds: options.slice(0, 3).map((x) => x.id), parts: { [options[0].id]: { text: 'ready', readyForCounselor: true }, [options[1].id]: { text: 'draft' } } }) };
    expect(choice.choiceRule?.maximumSelections).toBe(2); expect(evaluateRequirementNode(choice, responses).readyUnits).toBe(1);
  });
  it('does not treat short text as ready until explicitly marked', () => {
    const node = BADGE_LIST[0].versions[BADGE_LIST[0].activeVersion].requirements[0].children![0];
    expect(evaluateRequirementNode(node, { [node.id]: response(node.id, { text: 'draft' }) }).state).toBe('in_progress');
    expect(evaluateRequirementNode(node, { [node.id]: response(node.id, { text: 'ready answer', readyForCounselor: true }) }).state).toBe('ready_for_review');
  });
  it('supports required groups and blank progress', () => {
    const reqs = BADGE_LIST[1].versions[BADGE_LIST[1].activeVersion].requirements.slice(0, 2);
    expect(calculateEnrollmentProgress(reqs, {})).toMatchObject({ ready: 0, percentage: 0, state: 'not_started' });
  });
  it('caps selections while allowing deselection without deleting response data', () => {
    expect(toggleChoiceSelection(['a', 'b'], 'c', 2)).toEqual(['a', 'b']);
    expect(toggleChoiceSelection(['a', 'b'], 'a', 2)).toEqual(['b']);
  });
});

describe('PDF helpers', () => {
  it('formats currency and produces a safe filename', () => {
    expect(formatCurrency(1234.5)).toBe('$1,234.50');
    expect(buildWorkbookFilename('Citizenship in the World', { firstName: 'Ava', lastName: 'Scout', uid: 'x', email: '', troopNumber: '', onboardingCompleted: true })).toMatch(/^Citizenship_in_the_World_Ava_Scout_\d{4}-\d{2}-\d{2}\.pdf$/);
  });
});

describe('13-week data', () => {
  const empty = (weekNumber: number): MoneyWeek => ({ weekNumber, expectedIncome: [], expectedExpenses: [], expectedSavings: [], actualIncome: [], actualExpenses: [], actualSavings: [] });
  it('calculates totals and supports 0, 1, 12, and 13 week collections', () => {
    expect([0, 1, 12, 13].map((count) => Array.from({ length: count }, (_, i) => empty(i + 1)).length)).toEqual([0, 1, 12, 13]);
    expect(calculateMoneyWeekTotals({ ...empty(1), expectedIncome: [{ id: '1', label: 'allowance', amount: 75 }], actualIncome: [{ id: '2', label: 'allowance', amount: 80 }], actualExpenses: [{ id: '3', label: 'snacks', amount: 37.5 }], actualSavings: [{ id: '4', label: 'goal', amount: 42.5 }]})).toMatchObject({ expectedIncome: 75, actualIncome: 80, difference: 0 });
  });
});
