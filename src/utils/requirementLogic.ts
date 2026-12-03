import {
  FieldDefinition,
  RequirementDefinition,
  ResponseType,
  StructuredResponseValue,
  SubRequirementDefinition,
  TableRowEntry,
} from '../types/badge';

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

export function getSelectionCount(item: {
  selectionCount?: number;
  officialText: string;
}): number | null {
  if (typeof item.selectionCount === 'number' && item.selectionCount > 0) {
    return item.selectionCount;
  }
  const match = item.officialText.match(
    /\b(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+of\s+the\s+following\b/i
  );
  if (!match) return null;
  const raw = match[1].toLowerCase();
  if (WORD_NUMBERS[raw]) return WORD_NUMBERS[raw];
  const parsed = parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function formatWorkbookNumber(parentNumber: string, subNumber?: string): string {
  if (!subNumber) return parentNumber;
  const trimmed = subNumber.trim();
  if (trimmed.startsWith('(')) {
    const firstClose = trimmed.indexOf(')');
    if (firstClose > 1) {
      const firstToken = trimmed.slice(1, firstClose);
      const rest = trimmed.slice(firstClose + 1);
      return `${parentNumber}${firstToken}${rest}`;
    }
  }
  if (trimmed.startsWith(parentNumber)) return trimmed;
  return `${parentNumber} ${trimmed}`;
}

export function getNestingDepth(subNumber?: string): number {
  if (!subNumber) return 0;
  const trimmed = subNumber.trim();
  const parens = (trimmed.match(/\(/g) || []).length;
  if (parens >= 2) return 2;
  if (parens === 1) return 1;
  return 1;
}

export function buildEffectiveTableRows(
  tableRows: TableRowEntry[] | undefined,
  defaultRows: Record<string, string | number>[] | undefined
): TableRowEntry[] {
  if (tableRows && tableRows.length > 0) return tableRows;
  if (defaultRows && defaultRows.length > 0) {
    return defaultRows.map((vals, idx) => ({
      id: `default-${idx}`,
      values: { ...vals },
    }));
  }
  return [];
}

export function isTableMeaningfullyFilled(
  rows: TableRowEntry[],
  fields: FieldDefinition[] | undefined,
  defaultRows: Record<string, string | number>[] | undefined
): boolean {
  if (!rows || rows.length === 0) return false;
  if (!defaultRows || defaultRows.length === 0) {
    return rows.some((row) =>
      Object.values(row.values || {}).some((v) => String(v ?? '').trim() !== '' && v !== 0)
    );
  }
  // When starter rows are pre-populated (e.g., "Day 1", "Week 1", "Legislative Branch"),
  // check that the Scout actually filled in at least one non-starter cell or modified a starter value.
  const fieldKeys = (fields ?? []).map((f) => f.key);
  return rows.some((row, idx) => {
    const defRow = defaultRows[idx];
    const keysToCheck = fieldKeys.length > 0 ? fieldKeys : Object.keys(row.values || {});
    return keysToCheck.some((k) => {
      const cur = String(row.values?.[k] ?? '').trim();
      const defVal = defRow ? String(defRow[k] ?? '').trim() : '';
      if (cur === '' || cur === '0') return false;
      return cur !== defVal;
    });
  });
}

export function isLeafValueComplete(
  responseType: Exclude<ResponseType, 'multi_part'>,
  val: StructuredResponseValue | undefined,
  fields?: FieldDefinition[],
  defaultRows?: Record<string, string | number>[]
): boolean {
  if (!val) return false;
  switch (responseType) {
    case 'short_text':
    case 'long_text':
      return Boolean(val.text && val.text.trim().length > 0);
    case 'number':
      return val.numberValue !== null && val.numberValue !== undefined && !Number.isNaN(val.numberValue);
    case 'date':
      return Boolean(val.dateValue && val.dateValue.trim().length > 0);
    case 'acknowledgement':
      return Boolean(val.acknowledged);
    case 'table':
    case 'activity_log': {
      const rows = buildEffectiveTableRows(val.tableRows, defaultRows);
      return isTableMeaningfullyFilled(rows, fields, defaultRows);
    }
    case 'budget':
      return Boolean(
        val.budgetEntries &&
          val.budgetEntries.length > 0 &&
          val.budgetEntries.some(
            (b) =>
              (b.category && b.category.trim() !== '') ||
              (b.description && b.description.trim() !== '') ||
              Number(b.plannedAmount) > 0 ||
              Number(b.actualAmount) > 0
          )
      );
    case 'photo':
    case 'multi_photo':
    case 'file':
      return Boolean(val.attachments && val.attachments.length > 0);
    default:
      return false;
  }
}

export function isLeafValueStarted(
  responseType: Exclude<ResponseType, 'multi_part'>,
  val: StructuredResponseValue | undefined,
  fields?: FieldDefinition[],
  defaultRows?: Record<string, string | number>[]
): boolean {
  if (!val) return false;
  if (val.selectedOptionIds && val.selectedOptionIds.length > 0) return true;
  return isLeafValueComplete(responseType, val, fields, defaultRows);
}

export function getChildOptionIdsSet(subRequirements: SubRequirementDefinition[]): Set<string> {
  const set = new Set<string>();
  for (const s of subRequirements) {
    for (const cid of s.childOptionIds ?? []) {
      set.add(cid);
    }
  }
  return set;
}

export function getTopLevelSelectableOptions(
  subRequirements: SubRequirementDefinition[]
): SubRequirementDefinition[] {
  const nestedIds = getChildOptionIdsSet(subRequirements);
  return subRequirements.filter((s) => !nestedIds.has(s.id));
}

export function resolveSelectedIds(
  candidates: SubRequirementDefinition[],
  storedIds: string[] | undefined,
  parts: Record<string, StructuredResponseValue> | undefined,
  allSubs: SubRequirementDefinition[]
): string[] {
  const validSet = new Set(candidates.map((c) => c.id));
  if (Array.isArray(storedIds)) {
    return storedIds.filter((id) => validSet.has(id));
  }
  // Backwards compatibility: if a Scout previously answered options before multi-select existed,
  // auto-select the ones they already started.
  if (parts) {
    const inferred: string[] = [];
    for (const c of candidates) {
      if (isSubRequirementComplete(c, parts, allSubs) || isSubRequirementStarted(c, parts, allSubs)) {
        inferred.push(c.id);
      }
    }
    if (inferred.length > 0) return inferred;
  }
  return [];
}

export function isSubRequirementComplete(
  sub: SubRequirementDefinition,
  parts: Record<string, StructuredResponseValue> | undefined,
  allSubs: SubRequirementDefinition[]
): boolean {
  const subVal = parts?.[sub.id];
  const nestedCount = getSelectionCount(sub);
  if (nestedCount && sub.childOptionIds && sub.childOptionIds.length > 0) {
    const childSubs = allSubs.filter((s) => sub.childOptionIds!.includes(s.id));
    const chosenIds = resolveSelectedIds(childSubs, subVal?.selectedOptionIds, parts, allSubs);
    if (chosenIds.length < nestedCount) return false;
    const completedChosen = chosenIds.filter((cid) => {
      const cSub = childSubs.find((s) => s.id === cid);
      return cSub
        ? isLeafValueComplete(cSub.responseType, parts?.[cid], cSub.fields, cSub.defaultRows)
        : false;
    });
    return completedChosen.length >= nestedCount;
  }
  return isLeafValueComplete(sub.responseType, subVal, sub.fields, sub.defaultRows);
}

export function isSubRequirementStarted(
  sub: SubRequirementDefinition,
  parts: Record<string, StructuredResponseValue> | undefined,
  allSubs: SubRequirementDefinition[]
): boolean {
  const subVal = parts?.[sub.id];
  const nestedCount = getSelectionCount(sub);
  if (nestedCount && sub.childOptionIds && sub.childOptionIds.length > 0) {
    const childSubs = allSubs.filter((s) => sub.childOptionIds!.includes(s.id));
    const chosenIds = resolveSelectedIds(childSubs, subVal?.selectedOptionIds, parts, allSubs);
    if (chosenIds.length > 0) return true;
    return childSubs.some((c) => isLeafValueStarted(c.responseType, parts?.[c.id], c.fields, c.defaultRows));
  }
  return isLeafValueStarted(sub.responseType, subVal, sub.fields, sub.defaultRows);
}

export function getRequirementCompletionInfo(
  req: RequirementDefinition,
  val: StructuredResponseValue | undefined
): {
  state: 'not_started' | 'in_progress' | 'completed';
  isChooseX: boolean;
  requiredCount: number;
  selectedCount: number;
  completedCount: number;
} {
  if (req.responseType !== 'multi_part' || !req.subRequirements || req.subRequirements.length === 0) {
    const done = isLeafValueComplete(
      req.responseType as Exclude<ResponseType, 'multi_part'>,
      val,
      req.fields,
      req.defaultRows
    );
    return {
      state: done ? 'completed' : 'not_started',
      isChooseX: false,
      requiredCount: 1,
      selectedCount: 1,
      completedCount: done ? 1 : 0,
    };
  }

  const allSubs = req.subRequirements;
  const parts = val?.parts;
  const chooseCount = getSelectionCount(req);

  if (chooseCount !== null) {
    const topOptions = getTopLevelSelectableOptions(allSubs);
    const selectedIds = resolveSelectedIds(topOptions, val?.selectedOptionIds, parts, allSubs);
    const completedSelected = selectedIds.filter((id) => {
      const sub = topOptions.find((s) => s.id === id);
      return sub ? isSubRequirementComplete(sub, parts, allSubs) : false;
    });
    const anyStarted =
      selectedIds.length > 0 ||
      topOptions.some((s) => isSubRequirementStarted(s, parts, allSubs));

    const isDone =
      selectedIds.length >= chooseCount && completedSelected.length >= chooseCount;

    return {
      state: isDone ? 'completed' : anyStarted ? 'in_progress' : 'not_started',
      isChooseX: true,
      requiredCount: chooseCount,
      selectedCount: selectedIds.length,
      completedCount: completedSelected.length,
    };
  }

  // ALL REQUIRED mode
  const topSubs = getTopLevelSelectableOptions(allSubs);
  const completedSubs = topSubs.filter((s) => isSubRequirementComplete(s, parts, allSubs));
  const startedSubs = topSubs.filter((s) => isSubRequirementStarted(s, parts, allSubs));

  const isDone = topSubs.length > 0 && completedSubs.length === topSubs.length;
  return {
    state: isDone ? 'completed' : startedSubs.length > 0 ? 'in_progress' : 'not_started',
    isChooseX: false,
    requiredCount: topSubs.length,
    selectedCount: topSubs.length,
    completedCount: completedSubs.length,
  };
}
