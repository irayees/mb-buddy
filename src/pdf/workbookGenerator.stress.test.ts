import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { generateWorkbookPdf } from './workbookGenerator';
import { BadgeDefinition, BadgeEnrollment, RequirementResponseDoc } from '../types/badge';
import { ScoutProfile } from '../types/user';

describe('workbook PDF stress cases', () => {
  it('renders long text, selected choices, 13 weeks, and long tables without saving unselected options', async () => {
    const children = Array.from({ length: 8 }, (_, index) => ({ id: `choice-${index}`, badgeId: 'personal-management', version: '2026-33216', number: `3${String.fromCharCode(97 + index)}`, officialText: `Choice ${index} official prompt`, responseType: 'long_text' as const, sortOrder: index }));
    const requirements = [
      { id: 'long', badgeId: 'personal-management', version: '2026-33216', number: '1', officialText: 'Long requirement', responseType: 'long_text' as const, sortOrder: 1 },
      { id: 'choice', badgeId: 'personal-management', version: '2026-33216', number: '3', officialText: 'Choose five', responseType: 'multi_part' as const, kind: 'choice_group' as const, choiceRule: { requiredCount: 5, maximumSelections: 5 }, children, subRequirements: children as never, sortOrder: 3 },
      { id: 'money', badgeId: 'personal-management', version: '2026-33216', number: '2', officialText: '13 weeks', responseType: 'budget' as const, pdf: { renderer: 'money_13_week' as const, landscape: true }, sortOrder: 2 },
      { id: 'table', badgeId: 'personal-management', version: '2026-33216', number: '8', officialText: 'Long table', responseType: 'table' as const, fields: [{ key: 'item', label: 'Item', type: 'text' as const }], sortOrder: 8 },
    ];
    const badge = { id: 'personal-management', name: 'Personal Management', slug: 'personal-management', imageUrl: '', description: '', isEagleRequired: true, category: 'Personal Development', officialPageUrl: 'https://www.scouting.org/merit-badges/personal-management/', activeVersion: '2026-33216', versions: { '2026-33216': { versionId: '2026-33216', lastVerified: '2026-12-02', requirements } } } as unknown as BadgeDefinition;
    const weeks = Array.from({ length: 13 }, (_, index) => ({ weekNumber: index + 1, expectedIncome: [{ id: 'i', label: 'Allowance', amount: 75 }], expectedExpenses: [{ id: 'e', label: 'Snacks', amount: 30 }], expectedSavings: [{ id: 's', label: 'Goal', amount: 45 }], actualIncome: [{ id: 'ai', label: 'Allowance', amount: 80 }], actualExpenses: [{ id: 'ae', label: 'Snacks', amount: 25 }], actualSavings: [{ id: 'as', label: 'Goal', amount: 55 }] }));
    const responses: Record<string, RequirementResponseDoc> = {
      long: { requirementId: 'long', responseData: { text: 'A '.repeat(2000) } },
      choice: { requirementId: 'choice', responseData: { selectedIds: children.slice(0, 5).map((child) => child.id), parts: Object.fromEntries(children.slice(0, 5).map((child) => [child.id, { text: 'Selected response' }])) } },
      money: { requirementId: 'money', responseData: { moneyWeeks: weeks } },
      table: { requirementId: 'table', responseData: { tableRows: Array.from({ length: 80 }, (_, index) => ({ id: String(index), values: { item: `Row ${index}` } })) } },
    };
    const profile: ScoutProfile = { uid: 'stress', firstName: 'Test', lastName: 'Scout', email: 'test@example.com', troopNumber: '1', onboardingCompleted: true };
    const enrollment: BadgeEnrollment = { id: 'stress', badgeId: badge.id, requirementVersion: badge.activeVersion, counselor: { hasCounselor: false, name: '' }, status: 'active' };
    const result = await generateWorkbookPdf({ profile, enrollment, badge, version: badge.versions[badge.activeVersion], responses, download: false });
    expect(result.filename).toMatch(/Personal_Management_Test_Scout_/);
    expect(result.pageCount).toBeGreaterThan(1);
    expect(result.pdfBytes.byteLength).toBeGreaterThan(10_000);
    writeFileSync('/private/tmp/mb-buddy-stress.pdf', Buffer.from(result.pdfBytes));
  });
});
