import {
  BadgeDefinition,
  BadgeEnrollment,
  BadgeVersion,
  FieldDefinition,
  RequirementDefinition,
  RequirementResponseDoc,
  ResponseType,
  StructuredResponseValue,
} from '../types/badge';
import { ScoutProfile } from '../types/user';
import {
  buildEffectiveTableRows,
  formatWorkbookNumber,
  getNestingDepth,
  getSelectionCount,
  getTopLevelSelectableOptions,
  resolveSelectedIds,
} from '../utils/requirementLogic';
import { calculateEnrollmentProgress } from '../utils/progress';

export interface GenerateWorkbookPdfParams {
  profile: ScoutProfile;
  enrollment: BadgeEnrollment;
  badge: BadgeDefinition;
  version: BadgeVersion;
  responses: Record<string, RequirementResponseDoc>;
}

function normalizePdfText(raw: string): string {
  return String(raw ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*');
}

function splitMultilineParagraphs(
  doc: import('jspdf').jsPDF,
  text: string,
  maxWidth: number
): string[] {
  const clean = normalizePdfText(text);
  if (!clean.trim()) return [];
  const rawLines = clean.split('\n');
  const out: string[] = [];
  for (const rawLine of rawLines) {
    if (rawLine.trim() === '') {
      out.push('');
    } else {
      const wrapped = doc.splitTextToSize(rawLine, maxWidth) as string[];
      out.push(...wrapped);
    }
  }
  return out;
}

export async function generateWorkbookPdf({
  profile,
  enrollment,
  badge,
  version,
  responses,
}: GenerateWorkbookPdfParams): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });

  const pageWidth = doc.internal.pageSize.getWidth(); // 612
  const pageHeight = doc.internal.pageSize.getHeight(); // 792
  const marginX = 44;
  const topMargin = 48;
  const bottomMargin = 46;
  const contentWidth = pageWidth - marginX * 2;
  const maxY = pageHeight - bottomMargin;

  let y = topMargin;

  const progress = calculateEnrollmentProgress(version.requirements, responses);
  const p = profile as unknown as Record<string, unknown>;
  const fullName = [p.firstName, p.lastName].filter(Boolean).join(" ").trim();
  const scoutName = normalizePdfText(
    fullName || String(p.displayName || p.name || "Scout")
  );
  const unitLabel = normalizePdfText(
    String(
      p.unit ||
        p.troop ||
        [p.unitType, p.unitNumber].filter(Boolean).join(" ") ||
        ""
    )
  );
  const counselorName = normalizePdfText(
    enrollment.counselor?.hasCounselor && enrollment.counselor.name
      ? enrollment.counselor.name
      : ''
  );
  const counselorContact = normalizePdfText(
    [enrollment.counselor?.email, enrollment.counselor?.phone].filter(Boolean).join(' | ')
  );

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > maxY) {
      doc.addPage();
      y = topMargin + 14;
    }
  };

  // --- PAGE 1 TRADITIONAL WORKBOOK HEADER ---
  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(1.4);
  doc.line(marginX, y, marginX + contentWidth, y);
  y += 16;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('SCOUTING AMERICA  |  MERIT BADGE WORKBOOK', marginX, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Requirements Version ${enrollment.requirementVersion}`, marginX + contentWidth, y, {
    align: 'right',
  });
  y += 18;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text(normalizePdfText(`${badge.name} Merit Badge`), marginX, y);
  y += 10;

  // Classic 2-column bordered Scout & Counselor metadata grid
  const metaRows: [string, string, string, string][] = [
    ["Scout's Name:", scoutName, 'Unit:', unitLabel],
    ["Counselor's Name:", counselorName, "Counselor's Contact:", counselorContact],
    [
      'Goal Date:',
      normalizePdfText(enrollment.targetCompletionDate || ''),
      'Progress:',
      `${progress.completed} of ${progress.total} requirements complete`,
    ],
  ];

  const col1W = contentWidth * 0.54;
  const col2W = contentWidth - col1W;
  const metaRowH = 20;

  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.75);

  for (const [l1, v1, l2, v2] of metaRows) {
    doc.rect(marginX, y, col1W, metaRowH);
    doc.rect(marginX + col1W, y, col2W, metaRowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(l1, marginX + 6, y + 13);
    const l1W = doc.getTextWidth(l1) + 10;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    const maxV1W = col1W - l1W - 6;
    const clippedV1 = doc.splitTextToSize(v1, maxV1W)[0] || '';
    doc.text(clippedV1, marginX + l1W, y + 13);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(51, 65, 85);
    doc.text(l2, marginX + col1W + 6, y + 13);
    const l2W = doc.getTextWidth(l2) + 10;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    const maxV2W = col2W - l2W - 6;
    const clippedV2 = doc.splitTextToSize(v2, maxV2W)[0] || '';
    doc.text(clippedV2, marginX + col1W + l2W, y + 13);

    y += metaRowH;
  }

  y += 14;

  // --- HELPER: DRAW QUESTION PROMPT ---
  const measureQuestionHeight = (
    numLabel: string,
    questionText: string,
    indentX: number,
    isTopLevel: boolean
  ): { height: number; lines: string[]; numColW: number } => {
    const numColW = isTopLevel ? 24 : 36;
    const textW = contentWidth - indentX - numColW;
    doc.setFont('helvetica', isTopLevel ? 'bold' : 'bold');
    doc.setFontSize(isTopLevel ? 10 : 9.5);
    const lines = splitMultilineParagraphs(doc, questionText, textW);
    const lineH = isTopLevel ? 13.5 : 13;
    return {
      height: Math.max(lineH, lines.length * lineH + 3),
      lines,
      numColW,
    };
  };

  const drawQuestionPrompt = (
    numLabel: string,
    lines: string[],
    indentX: number,
    numColW: number,
    isTopLevel: boolean
  ) => {
    const startX = marginX + indentX;
    const lineH = isTopLevel ? 13.5 : 13;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isTopLevel ? 10 : 9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`${numLabel}.`, startX, y + 10);

    for (let i = 0; i < lines.length; i++) {
      if (lines[i] !== '') {
        doc.text(lines[i], startX + numColW, y + 10 + i * lineH);
      }
    }
    y += Math.max(lineH, lines.length * lineH + 3);
  };

  // --- HELPER: DRAW DYNAMICALLY SIZED TEXT ANSWER BOX (NO "SCOUT RESPONSE" LABEL) ---
  const drawDynamicTextAnswer = (answerText: string, indentX: number, numColW: number) => {
    const boxX = marginX + indentX + numColW;
    const boxW = contentWidth - indentX - numColW;
    const padX = 8;
    const padY = 6;
    const lineH = 13;
    const innerW = boxW - padX * 2;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);

    const wrappedLines = splitMultilineParagraphs(doc, answerText, innerW);

    // Compact single-line blank writing space when unanswered (no huge blank boxes)
    if (wrappedLines.length === 0) {
      ensureSpace(24);
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.65);
      doc.rect(boxX, y, boxW, 20);
      y += 25;
      return;
    }

    // Dynamically expand to fit exact lines; split cleanly across pages if answer spans multiple pages
    let idx = 0;
    while (idx < wrappedLines.length) {
      const availH = maxY - y - 4;
      const maxLinesHere = Math.max(1, Math.floor((availH - padY * 2) / lineH));
      const chunk = wrappedLines.slice(idx, idx + maxLinesHere);
      const boxH = Math.max(22, chunk.length * lineH + padY * 2);

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.7);
      doc.rect(boxX, y, boxW, boxH);

      // Subtle left workbook accent rule to visually distinguish answer from question
      doc.setFillColor(71, 85, 105);
      doc.rect(boxX, y, 2, boxH, 'F');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);

      for (let i = 0; i < chunk.length; i++) {
        if (chunk[i] !== '') {
          doc.text(chunk[i], boxX + padX, y + padY + 9 + i * lineH);
        }
      }

      y += boxH + 5;
      idx += chunk.length;

      if (idx < wrappedLines.length) {
        doc.addPage();
        y = topMargin + 14;
      }
    }
  };

  // --- HELPER: DRAW STRUCTURED GRID TABLE ---
  const drawGridTable = (
    headers: string[],
    bodyRows: string[][],
    indentX: number,
    numColW: number
  ) => {
    const tableX = marginX + indentX + numColW;
    const tableW = contentWidth - indentX - numColW;
    const colCount = Math.max(1, headers.length);
    const colW = tableW / colCount;
    const padX = 5;
    const padY = 4.5;
    const lineH = 11.5;

    const drawHeaderRow = () => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      const headerWrapped = headers.map((h) => splitMultilineParagraphs(doc, h, colW - padX * 2));
      const maxHeaderLines = Math.max(1, ...headerWrapped.map((l) => l.length));
      const headerH = maxHeaderLines * lineH + padY * 2;

      ensureSpace(headerH + 18);

      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.7);
      doc.rect(tableX, y, tableW, headerH, 'FD');

      doc.setTextColor(15, 23, 42);
      for (let c = 0; c < colCount; c++) {
        const cx = tableX + c * colW;
        if (c > 0) doc.line(cx, y, cx, y + headerH);
        const lines = headerWrapped[c];
        for (let i = 0; i < lines.length; i++) {
          if (lines[i] !== '') {
            doc.text(lines[i], cx + padX, y + padY + 8 + i * lineH);
          }
        }
      }
      y += headerH;
    };

    drawHeaderRow();

    const rowsToRender = bodyRows.length > 0 ? bodyRows : [headers.map(() => '')];
    for (const rCells of rowsToRender) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      const cellWrapped = headers.map((_, c) =>
        splitMultilineParagraphs(doc, rCells[c] ?? '', colW - padX * 2)
      );
      const maxLines = Math.max(1, ...cellWrapped.map((l) => l.length));
      const rowH = maxLines * lineH + padY * 2;

      if (y + rowH > maxY) {
        doc.addPage();
        y = topMargin + 14;
        drawHeaderRow();
      }

      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.6);
      doc.rect(tableX, y, tableW, rowH);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);

      for (let c = 0; c < colCount; c++) {
        const cx = tableX + c * colW;
        if (c > 0) doc.line(cx, y, cx, y + rowH);
        const lines = cellWrapped[c];
        for (let i = 0; i < lines.length; i++) {
          if (lines[i] !== '') {
            doc.text(lines[i], cx + padX, y + padY + 8 + i * lineH);
          }
        }
      }
      y += rowH;
    }

    y += 6;
  };

  // --- HELPER: RENDER LEAF ANSWER ---
  const renderLeafAnswer = (
    responseType: Exclude<ResponseType, 'multi_part'>,
    val: StructuredResponseValue | undefined,
    fields: FieldDefinition[] | undefined,
    defaultRows: Record<string, string | number>[] | undefined,
    indentX: number,
    numColW: number
  ) => {
    if (responseType === 'table' || responseType === 'activity_log') {
      const cols =
        fields && fields.length > 0
          ? fields
          : [
              { key: 'item', label: 'Item', type: 'text' as const },
              { key: 'details', label: 'Details', type: 'text' as const },
            ];
      const rows = buildEffectiveTableRows(val?.tableRows, defaultRows);
      const headers = cols.map((c) => c.label);
      const body = rows.map((r) =>
        cols.map((c) => {
          const raw = r.values?.[c.key];
          if (raw === undefined || raw === null || raw === '') return '';
          if (c.type === 'currency') return `$${raw}`;
          return String(raw);
        })
      );
      drawGridTable(headers, body, indentX, numColW);
      return;
    }

    if (responseType === 'budget') {
      const entries = val?.budgetEntries ?? [];
      const headers = ['Date / Week', 'Category', 'Description', 'Expected ($)', 'Actual ($)'];
      const body = entries.map((e) => [
        e.date || '',
        e.category || '',
        e.description || '',
        e.plannedAmount ? `$${Number(e.plannedAmount).toFixed(2)}` : '$0.00',
        e.actualAmount ? `$${Number(e.actualAmount).toFixed(2)}` : '$0.00',
      ]);
      if (entries.length > 0) {
        const totP = entries.reduce((s, e) => s + (Number(e.plannedAmount) || 0), 0);
        const totA = entries.reduce((s, e) => s + (Number(e.actualAmount) || 0), 0);
        body.push(['', '', 'TOTAL', `$${totP.toFixed(2)}`, `$${totA.toFixed(2)}`]);
      }
      drawGridTable(headers, body, indentX, numColW);
      return;
    }

    if (responseType === 'photo' || responseType === 'multi_photo' || responseType === 'file') {
      const files = val?.attachments ?? [];
      const fileLines = files.map((f) => `[Attachment: ${f.filename}]`);
      const combined = [val?.text ?? '', ...fileLines].filter(Boolean).join('\n');
      drawDynamicTextAnswer(combined, indentX, numColW);
      return;
    }

    if (responseType === 'number') {
      const str =
        val?.numberValue !== null && val?.numberValue !== undefined ? String(val.numberValue) : '';
      drawDynamicTextAnswer(str, indentX, numColW);
      return;
    }

    if (responseType === 'date') {
      drawDynamicTextAnswer(val?.dateValue ?? '', indentX, numColW);
      return;
    }

    if (responseType === 'acknowledgement') {
      drawDynamicTextAnswer(val?.acknowledged ? '[X] Completed' : '[ ] Not yet completed', indentX, numColW);
      return;
    }

    drawDynamicTextAnswer(val?.text ?? '', indentX, numColW);
  };

  // --- ESTIMATE ANSWER HEIGHT SO QUESTION + ANSWER NEVER SPLIT UNNECESSARILY ---
  const estimateLeafHeight = (
    responseType: Exclude<ResponseType, 'multi_part'>,
    val: StructuredResponseValue | undefined,
    fields: FieldDefinition[] | undefined,
    defaultRows: Record<string, string | number>[] | undefined,
    indentX: number,
    numColW: number
  ): number => {
    const boxW = contentWidth - indentX - numColW;
    if (responseType === 'table' || responseType === 'activity_log') {
      const rows = buildEffectiveTableRows(val?.tableRows, defaultRows);
      return 24 + Math.max(1, rows.length) * 20;
    }
    if (responseType === 'budget') {
      const rows = val?.budgetEntries ?? [];
      return 24 + Math.max(1, rows.length + 1) * 20;
    }
    const text = val?.text ?? val?.dateValue ?? (val?.numberValue != null ? String(val.numberValue) : '');
    if (!text.trim()) return 25;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const lines = splitMultilineParagraphs(doc, text, boxW - 16);
    return Math.min(260, lines.length * 13 + 18);
  };

  // --- RENDER ALL REQUIREMENTS IN TRADITIONAL WORKBOOK FLOW ---
  for (let rIdx = 0; rIdx < version.requirements.length; rIdx++) {
    const req = version.requirements[rIdx];
    const respDoc = responses[req.id];
    const val = respDoc?.responseData;

    if (rIdx > 0) {
      y += 4;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.5);
      doc.line(marginX, y, marginX + contentWidth, y);
      y += 10;
    }

    // Single-part requirement
    if (
      req.responseType !== 'multi_part' ||
      !req.subRequirements ||
      req.subRequirements.length === 0
    ) {
      const qMeas = measureQuestionHeight(req.number, req.officialText, 0, true);
      const aEst = estimateLeafHeight(
        req.responseType as Exclude<ResponseType, 'multi_part'>,
        val,
        req.fields,
        req.defaultRows,
        0,
        qMeas.numColW
      );
      // Keep question and its answer together whenever they can fit on one page
      if (qMeas.height + aEst <= maxY - topMargin) {
        ensureSpace(qMeas.height + aEst);
      } else {
        ensureSpace(qMeas.height + 44);
      }

      drawQuestionPrompt(req.number, qMeas.lines, 0, qMeas.numColW, true);
      renderLeafAnswer(
        req.responseType as Exclude<ResponseType, 'multi_part'>,
        val,
        req.fields,
        req.defaultRows,
        0,
        qMeas.numColW
      );
      continue;
    }

    // Multi-part requirement (ALL REQUIRED or CHOOSE X)
    const allSubs = req.subRequirements;
    const parts = val?.parts ?? {};
    const chooseCount = getSelectionCount(req);
    const topCandidates = getTopLevelSelectableOptions(allSubs);

    let activeSubs = topCandidates;
    let headerSuffix = '';

    if (chooseCount !== null) {
      const selectedIds = resolveSelectedIds(topCandidates, val?.selectedOptionIds, parts, allSubs);
      activeSubs = topCandidates.filter((s) => selectedIds.includes(s.id));
      headerSuffix = ` [Selected ${activeSubs.length} of ${chooseCount} required options]`;
    }

    const parentMeas = measureQuestionHeight(
      req.number,
      `${req.officialText}${headerSuffix}`,
      0,
      true
    );

    // Measure first sub-requirement so parent question is never orphaned without its first sub-item
    let firstSubBlockH = 24;
    if (activeSubs.length > 0) {
      const firstSub = activeSubs[0];
      const fDepth = getNestingDepth(firstSub.number);
      const fIndent = fDepth >= 2 ? 26 : 14;
      const fNum = formatWorkbookNumber(req.number, firstSub.number);
      const fMeas = measureQuestionHeight(fNum, firstSub.officialText, fIndent, false);
      const fEst = estimateLeafHeight(
        firstSub.responseType,
        parts[firstSub.id],
        firstSub.fields,
        firstSub.defaultRows,
        fIndent,
        fMeas.numColW
      );
      firstSubBlockH = fMeas.height + fEst;
    }

    ensureSpace(Math.min(maxY - topMargin, parentMeas.height + firstSubBlockH));
    drawQuestionPrompt(req.number, parentMeas.lines, 0, parentMeas.numColW, true);

    if (chooseCount !== null && activeSubs.length === 0) {
      drawDynamicTextAnswer(`No options selected yet (select ${chooseCount} of ${topCandidates.length}).`, 14, 36);
      continue;
    }

    for (const sub of activeSubs) {
      const depth = getNestingDepth(sub.number);
      const indentX = depth >= 2 ? 26 : 14;
      const numLabel = formatWorkbookNumber(req.number, sub.number);
      const subVal = parts[sub.id];
      const nestedChoose = getSelectionCount(sub);

      if (nestedChoose && sub.childOptionIds && sub.childOptionIds.length > 0) {
        const childOptions = allSubs.filter((s) => sub.childOptionIds!.includes(s.id));
        const selectedChildIds = resolveSelectedIds(
          childOptions,
          subVal?.selectedOptionIds,
          parts,
          allSubs
        );
        const activeChildren = childOptions.filter((c) => selectedChildIds.includes(c.id));
        const subMeas = measureQuestionHeight(
          numLabel,
          `${sub.officialText} [Selected ${activeChildren.length} of ${nestedChoose}]`,
          indentX,
          false
        );
        ensureSpace(subMeas.height + 36);
        drawQuestionPrompt(numLabel, subMeas.lines, indentX, subMeas.numColW, false);

        if (activeChildren.length === 0) {
          drawDynamicTextAnswer(`No organizations selected yet (select ${nestedChoose}).`, 26, 36);
        } else {
          for (const child of activeChildren) {
            const cNum = formatWorkbookNumber(req.number, child.number);
            const cMeas = measureQuestionHeight(cNum, child.officialText, 26, false);
            const cEst = estimateLeafHeight(
              child.responseType,
              parts[child.id],
              child.fields,
              child.defaultRows,
              26,
              cMeas.numColW
            );
            if (cMeas.height + cEst <= maxY - topMargin) {
              ensureSpace(cMeas.height + cEst);
            } else {
              ensureSpace(cMeas.height + 40);
            }
            drawQuestionPrompt(cNum, cMeas.lines, 26, cMeas.numColW, false);
            renderLeafAnswer(
              child.responseType,
              parts[child.id],
              child.fields,
              child.defaultRows,
              26,
              cMeas.numColW
            );
          }
        }
        continue;
      }

      const subMeas = measureQuestionHeight(numLabel, sub.officialText, indentX, false);
      const subEst = estimateLeafHeight(
        sub.responseType,
        subVal,
        sub.fields,
        sub.defaultRows,
        indentX,
        subMeas.numColW
      );

      // Keep sub-question and its answer together on the same page
      if (subMeas.height + subEst <= maxY - topMargin) {
        ensureSpace(subMeas.height + subEst);
      } else {
        ensureSpace(subMeas.height + 40);
      }

      drawQuestionPrompt(numLabel, subMeas.lines, indentX, subMeas.numColW, false);
      renderLeafAnswer(
        sub.responseType,
        subVal,
        sub.fields,
        sub.defaultRows,
        indentX,
        subMeas.numColW
      );
    }
  }

  // --- CLEAN, CONSISTENT RUNNING HEADERS & FOOTERS ON ALL PAGES ---
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    if (p > 1) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(normalizePdfText(`${badge.name} Merit Badge Workbook`), marginX, 30);

      doc.setFont('helvetica', 'normal');
      doc.text(`Scout: ${scoutName}`, marginX + contentWidth, 30, { align: 'right' });

      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.5);
      doc.line(marginX, 35, marginX + contentWidth, 35);
    }

    const footerY = pageHeight - 24;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.5);
    doc.line(marginX, footerY - 10, marginX + contentWidth, footerY - 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      normalizePdfText(`Scouting America  |  ${badge.name} Merit Badge Workbook`),
      marginX,
      footerY
    );
    doc.text(`Page ${p} of ${totalPages}`, marginX + contentWidth, footerY, {
      align: 'right',
    });
  }

  const safeSlug = badge.slug || badge.id || 'merit-badge';
  doc.save(`${safeSlug}-workbook.pdf`);
}
