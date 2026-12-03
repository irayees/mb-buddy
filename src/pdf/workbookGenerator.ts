import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AttachmentMetadata,
  BadgeDefinition,
  BadgeEnrollment,
  BadgeVersion,
  RequirementDefinition,
  RequirementResponseDoc,
  ResponseType,
  StructuredResponseValue,
} from '../types/badge';
import { ScoutProfile } from '../types/user';
import { calculateMoneyWeekTotals } from '../utils/progress';

interface GenerateWorkbookInput {
  profile: ScoutProfile;
  enrollment: BadgeEnrollment;
  badge: BadgeDefinition;
  version: BadgeVersion;
  responses: Record<string, RequirementResponseDoc>;
  download?: boolean;
}

async function fetchImageAsDataUrl(
  url: string
): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG'; width: number; height: number } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const format: 'PNG' | 'JPEG' = blob.type === 'image/png' ? 'PNG' : 'JPEG';

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('Failed to read image blob'));
      reader.readAsDataURL(blob);
    });

    const dims = await new Promise<{ width: number; height: number }>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth || 400, height: img.naturalHeight || 300 });
      img.onerror = () => resolve({ width: 400, height: 300 });
      img.src = dataUrl;
    });

    return { dataUrl, format, ...dims };
  } catch {
    return null;
  }
}

export function formatCurrency(val?: number): string {
  const num = Number(val ?? 0);
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(num);
}

export function buildWorkbookFilename(badgeName: string, profile: ScoutProfile): string {
  const safeBadge = badgeName.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  const safeName = `${profile.firstName}_${profile.lastName}`
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const dateStr = new Date().toISOString().slice(0, 10);
  return `${safeBadge}_${safeName || 'Scout'}_${dateStr}.pdf`;
}

export async function generateWorkbookPdf(input: GenerateWorkbookInput): Promise<{ pageCount: number; filename: string; pdfBytes: ArrayBuffer }> {
  const { profile, enrollment, badge, version, responses } = input;

  const needsLandscape = version.requirements.some((req) => req.pdf?.landscape || req.children?.some((child) => child.pdf?.landscape));
  const doc = new jsPDF({ orientation: needsLandscape ? 'landscape' : 'portrait', unit: 'pt', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 54;

  let cursorY = margin;

  const ensureSpace = (neededPt: number) => {
    if (cursorY + neededPt > bottomLimit) {
      doc.addPage();
      cursorY = margin;
    }
  };

  const writeWrappedText = (
    text: string,
    opts: { fontSize?: number; bold?: boolean; color?: [number, number, number]; lineHeight?: number; indent?: number } = {}
  ) => {
    const fontSize = opts.fontSize ?? 10.5;
    const lineHeight = opts.lineHeight ?? fontSize * 1.42;
    const indent = opts.indent ?? 0;
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    const [r, g, b] = opts.color ?? [30, 41, 59];
    doc.setTextColor(r, g, b);

    const lines = doc.splitTextToSize(text, contentWidth - indent) as string[];
    for (const line of lines) {
      ensureSpace(lineHeight);
      doc.text(line, margin + indent, cursorY);
      cursorY += lineHeight;
    }
  };

  const badgePng = await fetchImageAsDataUrl(badge.imageUrl);
  let headerTextX = margin;
  if (badgePng) {
    const logoSize = 54;
    const ratio = badgePng.width / badgePng.height;
    const drawW = ratio >= 1 ? logoSize : logoSize * ratio;
    const drawH = ratio >= 1 ? logoSize / ratio : logoSize;
    doc.addImage(badgePng.dataUrl, badgePng.format, margin, cursorY, drawW, drawH);
    headerTextX = margin + logoSize + 14;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text(`${badge.name} Merit Badge Workbook`, headerTextX, cursorY + 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const generatedAtStr = new Date().toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const versionLine = [
    `Requirement Version: ${enrollment.requirementVersion}`,
    version.lastVerified ? `Source Verified: ${version.lastVerified}` : null,
    `Generated: ${generatedAtStr}`,
  ]
    .filter(Boolean)
    .join('  •  ');
  doc.text(versionLine, headerTextX, cursorY + 35);

  cursorY += 66;

  const counselorSummary = enrollment.counselor?.hasCounselor
    ? [
        enrollment.counselor.name || 'Assigned',
        enrollment.counselor.email,
        enrollment.counselor.phone,
      ]
        .filter(Boolean)
        .join(' | ')
    : 'Not assigned yet';

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 9.5, cellPadding: 6, textColor: [30, 41, 59], lineColor: [203, 213, 225] },
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    body: [
      [
        `Scout: ${profile.firstName} ${profile.lastName}`,
        `Troop: ${profile.troopNumber || '—'}${profile.council ? ` (${profile.council})` : ''}`,
      ],
      [
        `Member ID: ${profile.memberId || 'Not provided'}`,
        `Counselor: ${counselorSummary}`,
      ],
    ],
  });

  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  const disclaimerText =
    'This workbook reflects information entered by the Scout and does not itself constitute counselor approval or official advancement completion.';
  const discLines = doc.splitTextToSize(disclaimerText, contentWidth - 16) as string[];
  const boxH = discLines.length * 13 + 12;
  doc.roundedRect(margin, cursorY, contentWidth, boxH, 4, 4, 'FD');
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(discLines, margin + 8, cursorY + 14);
  cursorY += boxH + 18;

  const renderAttachments = async (attachments?: AttachmentMetadata[]) => {
    if (!attachments || attachments.length === 0) return;

    const imageAtts = attachments.filter((a) => a.mimeType.startsWith('image/'));
    const fileAtts = attachments.filter((a) => !a.mimeType.startsWith('image/'));

    if (imageAtts.length > 0) {
      ensureSpace(24);
      writeWrappedText('EVIDENCE / PHOTOGRAPHS', {
        fontSize: 8.5,
        bold: true,
        color: [100, 116, 139],
      });

      const loadedImages = await Promise.all(
        imageAtts.map(async (att) => ({
          att,
          img: await fetchImageAsDataUrl(att.downloadUrl),
        }))
      );

      let idx = 0;
      while (idx < loadedImages.length) {
        const remaining = loadedImages.length - idx;
        const perRow = remaining >= 2 ? 2 : 1;
        const gap = 14;
        const slotMaxW = perRow === 2 ? (contentWidth - gap) / 2 : Math.min(contentWidth, 340);
        const slotMaxH = perRow === 2 ? 190 : 240;

        let rowMaxHeight = 0;
        const rowItems = loadedImages.slice(idx, idx + perRow).map((entry) => {
          const natW = entry.img?.width ?? entry.att.width ?? 400;
          const natH = entry.img?.height ?? entry.att.height ?? 300;
          const scale = Math.min(slotMaxW / natW, slotMaxH / natH, 1);
          const drawW = natW * scale;
          const drawH = natH * scale;
          rowMaxHeight = Math.max(rowMaxHeight, drawH);
          return { ...entry, drawW, drawH };
        });

        ensureSpace(rowMaxHeight + 30);

        rowItems.forEach((item, colIdx) => {
          const x = margin + colIdx * (slotMaxW + gap);
          if (item.img) {
            doc.addImage(item.img.dataUrl, item.img.format, x, cursorY, item.drawW, item.drawH);
          } else {
            doc.setDrawColor(203, 213, 225);
            doc.rect(x, cursorY, slotMaxW, 60);
            doc.setFontSize(8.5);
            doc.text(`[Image: ${item.att.filename}]`, x + 8, cursorY + 32);
          }
          const caption = item.att.caption ? `${item.att.caption} (${item.att.filename})` : item.att.filename;
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.5);
          doc.setTextColor(71, 85, 105);
          const capLines = doc.splitTextToSize(caption, slotMaxW) as string[];
          doc.text(capLines, x, cursorY + item.drawH + 11);
        });

        cursorY += rowMaxHeight + 26;
        idx += perRow;
      }
    }

    for (const f of fileAtts) {
      ensureSpace(16);
      writeWrappedText(`Attached File: ${f.filename} (${Math.round(f.sizeBytes / 1024)} KB)`, {
        fontSize: 9.5,
        color: [51, 65, 85],
      });
    }
  };

  const renderLeafBlock = async (params: {
    label: string;
    officialText: string;
    responseType: Exclude<ResponseType, 'multi_part'>;
    value?: StructuredResponseValue;
    fields?: RequirementDefinition['fields'];
  }) => {
    ensureSpace(54);

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, cursorY, pageWidth - margin, cursorY);
    cursorY += 14;

    writeWrappedText(params.label.toUpperCase(), {
      fontSize: 10.5,
      bold: true,
      color: [15, 23, 42],
      lineHeight: 14,
    });

    writeWrappedText(params.officialText, {
      fontSize: 9.5,
      color: [71, 85, 105],
      lineHeight: 13.5,
    });
    cursorY += 4;

    writeWrappedText('SCOUT RESPONSE', {
      fontSize: 8.5,
      bold: true,
      color: [100, 116, 139],
      lineHeight: 12,
    });

    const val = params.value;

    if (params.responseType === 'budget') {
      const weeks = val?.moneyWeeks ?? [];
      if (weeks.length > 0) {
        const totals = weeks.reduce((acc, week) => {
          const next = calculateMoneyWeekTotals(week);
          return {
            expectedIncome: acc.expectedIncome + next.expectedIncome,
            actualIncome: acc.actualIncome + next.actualIncome,
            expectedExpenses: acc.expectedExpenses + next.expectedExpenses,
            actualExpenses: acc.actualExpenses + next.actualExpenses,
            expectedSavings: acc.expectedSavings + next.expectedSavings,
            actualSavings: acc.actualSavings + next.actualSavings,
            difference: acc.difference + next.difference,
          };
        }, { expectedIncome: 0, actualIncome: 0, expectedExpenses: 0, actualExpenses: 0, expectedSavings: 0, actualSavings: 0, difference: 0 });
        writeWrappedText(`13-WEEK SUMMARY  •  ${weeks.length} of 13 weeks entered`, { fontSize: 10, bold: true, color: [15, 118, 110] });
        autoTable(doc, {
          startY: cursorY,
          margin: { left: margin, right: margin },
          theme: 'striped',
          headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8.5 },
          bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
          head: [['Week', 'Expected income', 'Actual income', 'Expected expenses', 'Actual expenses', 'Expected savings', 'Actual savings', 'Difference']],
          body: weeks.map((week) => { const t = calculateMoneyWeekTotals(week); return [String(week.weekNumber), formatCurrency(t.expectedIncome), formatCurrency(t.actualIncome), formatCurrency(t.expectedExpenses), formatCurrency(t.actualExpenses), formatCurrency(t.expectedSavings), formatCurrency(t.actualSavings), `${t.difference >= 0 ? '+' : ''}${formatCurrency(t.difference)}`]; }),
          foot: [['TOTAL', formatCurrency(totals.expectedIncome), formatCurrency(totals.actualIncome), formatCurrency(totals.expectedExpenses), formatCurrency(totals.actualExpenses), formatCurrency(totals.expectedSavings), formatCurrency(totals.actualSavings), `${totals.difference >= 0 ? '+' : ''}${formatCurrency(totals.difference)}`]],
          didDrawPage: () => { cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) + 12; },
        });
        cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 12;
        return;
      }
      const entries = val?.budgetEntries ?? [];
      if (entries.length === 0) {
        writeWrappedText('Response not provided.', { fontSize: 10, color: [100, 116, 139] });
      } else {
        const plannedTotal = entries.reduce((s, e) => s + (Number(e.plannedAmount) || 0), 0);
        const actualTotal = entries.reduce((s, e) => s + (Number(e.actualAmount) || 0), 0);
        const diff = plannedTotal - actualTotal;

        ensureSpace(60);
        autoTable(doc, {
          startY: cursorY,
          margin: { left: margin, right: margin },
          theme: 'striped',
          headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 9 },
          bodyStyles: { fontSize: 9, textColor: [30, 41, 59] },
          footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 9 },
          columnStyles: {
            3: { halign: 'right' },
            4: { halign: 'right' },
          },
          head: [['Date', 'Category', 'Description', 'Planned', 'Actual']],
          body: entries.map((e) => [
            e.date || '—',
            e.category || '—',
            e.description || '—',
            formatCurrency(e.plannedAmount),
            formatCurrency(e.actualAmount),
          ]),
          foot: [
            [
              'TOTAL',
              '',
              `Difference: ${diff >= 0 ? '+' : ''}${formatCurrency(diff)}`,
              formatCurrency(plannedTotal),
              formatCurrency(actualTotal),
            ],
          ],
        });
        cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 12;
      }
      return;
    }

    if (params.responseType === 'table' || params.responseType === 'activity_log') {
      const rows = val?.tableRows ?? [];
      const cols = params.fields ?? [];
      if (rows.length === 0 || cols.length === 0) {
        writeWrappedText('Response not provided.', { fontSize: 10, color: [100, 116, 139] });
      } else {
        ensureSpace(50);
        autoTable(doc, {
          startY: cursorY,
          margin: { left: margin, right: margin },
          theme: 'striped',
          headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 9 },
          bodyStyles: { fontSize: 9, textColor: [30, 41, 59] },
          head: [cols.map((c) => c.label)],
          body: rows.map((r) =>
            cols.map((c) => {
              const raw = r.values[c.key];
              if (raw === undefined || raw === '') return '—';
              return c.type === 'currency' ? formatCurrency(Number(raw)) : String(raw);
            })
          ),
        });
        cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 12;
      }
      return;
    }

    if (
      params.responseType === 'photo' ||
      params.responseType === 'multi_photo' ||
      params.responseType === 'file'
    ) {
      if (!val?.attachments || val.attachments.length === 0) {
        writeWrappedText('Response not provided.', { fontSize: 10, color: [100, 116, 139] });
      } else {
        await renderAttachments(val.attachments);
      }
      return;
    }

    let scalarText = '';
    if (params.responseType === 'number' && typeof val?.numberValue === 'number') {
      scalarText = String(val.numberValue);
    } else if (params.responseType === 'date' && val?.dateValue) {
      scalarText = val.dateValue;
    } else if (params.responseType === 'acknowledgement' && val?.acknowledged) {
      scalarText = 'Acknowledged by Scout.';
    } else if (val?.text?.trim()) {
      scalarText = val.text.trim();
    }

    if (scalarText) {
      writeWrappedText(scalarText, { fontSize: 10.5, color: [15, 23, 42] });
    } else {
      writeWrappedText('Response not provided.', { fontSize: 10, color: [100, 116, 139] });
    }

    if (val?.attachments?.length) {
      await renderAttachments(val.attachments);
    }

    cursorY += 8;
  };

  for (const req of version.requirements) {
    const docResp = responses[req.id]?.responseData;

    if (req.responseType === 'multi_part' && req.subRequirements?.length) {
      ensureSpace(46);
      doc.setDrawColor(148, 163, 184);
      doc.line(margin, cursorY, pageWidth - margin, cursorY);
      cursorY += 15;
      writeWrappedText(
        `REQUIREMENT ${req.number}${req.title ? ` — ${req.title}` : ''}`.toUpperCase(),
        { fontSize: 11, bold: true, color: [15, 23, 42] }
      );
      writeWrappedText(req.officialText, { fontSize: 9.5, color: [71, 85, 105] });
      cursorY += 4;

      const selectedIds = new Set(docResp?.selectedIds ?? []);
      const renderableSubs = req.kind === 'choice_group' || req.choiceRule
        ? req.subRequirements.filter((sub) => selectedIds.has(sub.id))
        : req.subRequirements;
      if ((req.kind === 'choice_group' || req.choiceRule) && req.choiceRule) {
        writeWrappedText(`Selected: ${selectedIds.size} of ${req.choiceRule.requiredCount}`, { fontSize: 9.5, bold: true, color: [15, 118, 110] });
      }
      for (const sub of renderableSubs) {
        const nestedGroup = sub as unknown as RequirementDefinition;
        if (nestedGroup.responseType === 'multi_part' && nestedGroup.subRequirements?.length) {
          writeWrappedText(`Requirement ${sub.number} — ${sub.officialText}`, { fontSize: 9.5, bold: true, color: [51, 65, 85] });
          for (const nested of nestedGroup.subRequirements) {
            await renderLeafBlock({
              label: `Requirement ${nested.number}${nested.title ? ` — ${nested.title}` : ''}`,
              officialText: nested.officialText,
              responseType: nested.responseType,
              value: docResp?.parts?.[sub.id]?.parts?.[nested.id] ?? docResp?.parts?.[nested.id],
              fields: nested.fields,
            });
          }
          continue;
        }
        await renderLeafBlock({
          label: `Requirement ${sub.number}${sub.title ? ` — ${sub.title}` : ''}`,
          officialText: sub.officialText,
          responseType: sub.responseType,
          value: docResp?.parts?.[sub.id],
          fields: sub.fields,
        });
      }
    } else if (req.responseType !== 'multi_part') {
      await renderLeafBlock({
        label: `Requirement ${req.number}${req.title ? ` — ${req.title}` : ''}`,
        officialText: req.officialText,
        responseType: req.responseType,
        value: docResp,
        fields: req.fields,
      });
    }
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${badge.name} Workbook  •  ${profile.firstName} ${profile.lastName}`,
      margin,
      pageHeight - 26
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 26, {
      align: 'right',
    });
  }

  const filename = buildWorkbookFilename(badge.name, profile);
  if (input.download !== false) doc.save(filename);
  return { pageCount: doc.getNumberOfPages(), filename, pdfBytes: doc.output('arraybuffer') as ArrayBuffer };
}
