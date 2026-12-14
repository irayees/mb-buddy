import { subscribeToCounselorBadgeScopes } from '../lib/connections';
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Circle,
  CircleDot,
  Download,
  ExternalLink,
  Lock,
} from 'lucide-react';
import { BADGE_CATALOG } from '../data/badges';
import {
  SharedWorkbookDoc,
  subscribeToSharedWorkbook,
} from '../services/shareService';
import {
  BadgeEnrollment,
  FieldDefinition,
  ResponseType,
  StructuredResponseValue,
} from '../types/badge';
import { ScoutProfile } from '../types/user';
import {
  calculateEnrollmentProgress,
  getRequirementState,
} from '../utils/progress';
import {
  buildEffectiveTableRows,
  formatWorkbookNumber,
  getNestingDepth,
  getSelectionCount,
  getTopLevelSelectableOptions,
  resolveSelectedIds,
} from '../utils/requirementLogic';
import { BadgeArtwork } from '../components/BadgeArtwork';
import { generateWorkbookPdf } from '../pdf/workbookGenerator';
import { sanitizeHttpsUrl } from '../utils/urlSanitizer';

function formatSyncTime(ts: unknown): string {
  if (!ts) return '';
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }
  return '';
}

function ReadOnlyLeafView({
  responseType,
  val,
  fields,
  defaultRows,
}: {
  responseType: Exclude<ResponseType, 'multi_part'>;
  val?: StructuredResponseValue;
  fields?: FieldDefinition[];
  defaultRows?: Record<string, string | number>[];
}) {
  if (responseType === 'table' || responseType === 'activity_log') {
    const columns: FieldDefinition[] =
      fields && fields.length > 0
        ? fields
        : [
            { key: 'item', label: 'Item', type: 'text' },
            { key: 'details', label: 'Details', type: 'text' },
          ];
    const rows = buildEffectiveTableRows(val?.tableRows, defaultRows);

    return (
      <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
        <table className="w-full border-collapse text-left text-xs sm:text-sm">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-300">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className="border-r border-slate-300 last:border-r-0 px-3 py-2 font-bold text-slate-800"
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-3 py-2.5 text-xs italic text-slate-400"
                >
                  No entries yet
                </td>
              </tr>
            ) : (
              rows.map((row, rIdx) => (
                <tr
                  key={row.id || `ro-row-${rIdx}`}
                  className="border-b border-slate-200 last:border-b-0 align-top"
                >
                  {columns.map((col) => {
                    const raw = row.values?.[col.key];
                    const display =
                      raw === undefined || raw === null || raw === ''
                        ? ''
                        : col.type === 'currency'
                        ? `$${raw}`
                        : String(raw);
                    return (
                      <td
                        key={col.key}
                        className="border-r border-slate-200 last:border-r-0 px-3 py-2 text-slate-900 whitespace-pre-wrap"
                      >
                        {display || <span className="text-slate-300">—</span>}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    );
  }

  if (responseType === 'budget') {
    const entries = val?.budgetEntries ?? [];
    const totalPlanned = entries.reduce((sum, e) => sum + (Number(e.plannedAmount) || 0), 0);
    const totalActual = entries.reduce((sum, e) => sum + (Number(e.actualAmount) || 0), 0);

    return (
      <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
        <table className="w-full border-collapse text-left text-xs sm:text-sm">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-300">
              <th className="border-r border-slate-300 px-3 py-2 font-bold text-slate-800">Date / Week</th>
              <th className="border-r border-slate-300 px-3 py-2 font-bold text-slate-800">Category</th>
              <th className="border-r border-slate-300 px-3 py-2 font-bold text-slate-800">Description</th>
              <th className="border-r border-slate-300 px-3 py-2 font-bold text-slate-800">Expected ($)</th>
              <th className="px-3 py-2 font-bold text-slate-800">Actual ($)</th>
            </tr>
          </thead>
          <tbody>
            {entries.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-2.5 text-xs italic text-slate-400">
                  No budget entries yet
                </td>
              </tr>
            ) : (
              entries.map((entry) => (
                <tr key={entry.id} className="border-b border-slate-200 align-top">
                  <td className="border-r border-slate-200 px-3 py-2 text-slate-900">
                    {entry.date || '—'}
                  </td>
                  <td className="border-r border-slate-200 px-3 py-2 text-slate-900">
                    {entry.category || '—'}
                  </td>
                  <td className="border-r border-slate-200 px-3 py-2 text-slate-900 whitespace-pre-wrap">
                    {entry.description || '—'}
                  </td>
                  <td className="border-r border-slate-200 px-3 py-2 text-slate-900">
                    ${Number(entry.plannedAmount || 0).toFixed(2)}
                  </td>
                  <td className="px-3 py-2 text-slate-900">
                    ${Number(entry.actualAmount || 0).toFixed(2)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {entries.length > 0 && (
            <tfoot>
              <tr className="bg-slate-50 border-t border-slate-300 font-semibold text-xs text-slate-800">
                <td colSpan={3} className="border-r border-slate-200 px-3 py-2 text-right">
                  Totals:
                </td>
                <td className="border-r border-slate-200 px-3 py-2">${totalPlanned.toFixed(2)}</td>
                <td className="px-3 py-2">${totalActual.toFixed(2)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    );
  }

  if (responseType === 'photo' || responseType === 'multi_photo' || responseType === 'file') {
    const attachments = val?.attachments ?? [];
    return (
      <div className="space-y-2">
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {attachments.map((att) => {
              const safeUrl = sanitizeHttpsUrl(att.downloadUrl);
              if (!safeUrl) {
                return (
                  <span
                    key={att.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500"
                  >
                    {att.filename} (blocked)
                  </span>
                );
              }
              return (
                <a
                  key={att.id}
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                >
                  <span>{att.filename}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              );
            })}
          </div>
        )}
        <div className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 whitespace-pre-wrap leading-relaxed border-l-2 border-l-slate-600">
          {val?.text?.trim() ? (
            val.text
          ) : attachments.length === 0 ? (
            <span className="text-xs italic text-slate-400">No response yet</span>
          ) : null}
        </div>
      </div>
    );
  }

  let displayText = '';
  if (responseType === 'number') {
    displayText =
      val?.numberValue !== null && val?.numberValue !== undefined ? String(val.numberValue) : '';
  } else if (responseType === 'date') {
    displayText = val?.dateValue ?? '';
  } else if (responseType === 'acknowledgement') {
    displayText = val?.acknowledged ? 'Completed' : '';
  } else {
    displayText = val?.text ?? '';
  }

  return (
    <div className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 whitespace-pre-wrap leading-relaxed border-l-2 border-l-slate-600">
      {displayText.trim() ? (
        displayText
      ) : (
        <span className="text-xs italic text-slate-400">No response yet</span>
      )}
    </div>
  );
}

export function SharedWorkbookPage() {
  const params = useParams<{ shareId: string }>();
  const shareId =
    params.shareId ||
    (typeof window !== 'undefined'
      ? window.location.pathname.split("/share/")[1]?.split("/")[0]
      : undefined);

  const [sharedDoc, setSharedDoc] = useState<SharedWorkbookDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);

  useEffect(() => {
    if (!shareId) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    const unsub = subscribeToSharedWorkbook(
      shareId,
      (docData) => {
        if (!docData) {
          setSharedDoc(null);
          setNotFound(true);
        } else {
          setSharedDoc(docData);
          setNotFound(false);
        }
        setLoading(false);
      },
      () => {
        setNotFound(true);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [shareId]);

  const badge = sharedDoc ? BADGE_CATALOG[sharedDoc.badgeId] : undefined;
  const version =
    badge && sharedDoc ? badge.versions[sharedDoc.requirementVersion] : undefined;
  const requirements = version?.requirements ?? [];
  const responses = sharedDoc?.responses ?? {};

  const progress = useMemo(
    () => calculateEnrollmentProgress(requirements, responses),
    [requirements, responses]
  );

  const handleDownloadPdf = async () => {
    if (!sharedDoc || !badge || !version) return;
    setGeneratingPdf(true);
    try {
      const pseudoProfile = {
        uid: sharedDoc.ownerUid,
        firstName: sharedDoc.scoutName,
        lastName: '',
        unit: sharedDoc.unitLabel,
      } as unknown as ScoutProfile;

      const pseudoEnrollment: BadgeEnrollment = {
        id: sharedDoc.enrollmentId,
        badgeId: sharedDoc.badgeId,
        requirementVersion: sharedDoc.requirementVersion,
        counselor: sharedDoc.counselor ?? { hasCounselor: false, name: '' },
        targetCompletionDate: sharedDoc.targetCompletionDate || undefined,
        status: 'active',
      };

      await generateWorkbookPdf({
        profile: pseudoProfile,
        enrollment: pseudoEnrollment,
        badge,
        version,
        responses,
      });
    } finally {
      setGeneratingPdf(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-500">Loading shared workbook...</div>
      </div>
    );
  }

  if (notFound || !sharedDoc || !badge || !version) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-2">
          <h1 className="text-lg font-bold text-slate-900">Workbook Unavailable</h1>
          <p className="text-xs sm:text-sm text-slate-600">
            This shared workbook link is invalid or sharing has been turned off by the owner.
          </p>
        </div>
      </div>
    );
  }

  const updatedStr = formatSyncTime(sharedDoc.updatedAt);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-3xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm text-slate-900">Merit Badge Buddy</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 animate-pulse" />
              Live
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              <Lock className="h-3 w-3" /> Read-Only
            </span>
          </div>

          <button
            type="button"
            disabled={generatingPdf}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {generatingPdf ? 'Generating...' : 'Download PDF'}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-4">
            <BadgeArtwork
              src={badge.imageUrl}
              alt={badge.name}
              size="lg"
              isEagleRequired={badge.isEagleRequired}
            />
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900">{badge.name}</h1>
                {badge.isEagleRequired && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                    <Award className="h-3 w-3" /> Eagle Required
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Version {sharedDoc.requirementVersion} • {progress.completed} of {progress.total}{' '}
                requirements complete ({progress.percentage}%)
                {updatedStr ? ` • Synced ${updatedStr}` : ''}
              </p>
              <div className="mt-2.5 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${progress.percentage}%` }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs">
            <div>
              <span className="font-semibold text-slate-500">Scout: </span>
              <span className="font-semibold text-slate-900">{sharedDoc.scoutName}</span>
              {sharedDoc.unitLabel ? (
                <span className="text-slate-600"> ({sharedDoc.unitLabel})</span>
              ) : null}
            </div>
            <div>
              <span className="font-semibold text-slate-500">Counselor: </span>
              <span className="font-semibold text-slate-900">
                {sharedDoc.counselor?.hasCounselor && sharedDoc.counselor.name
                  ? sharedDoc.counselor.name
                  : 'Not assigned'}
              </span>
            </div>
            {sharedDoc.targetCompletionDate && (
              <div>
                <span className="font-semibold text-slate-500">Goal Date: </span>
                <span className="text-slate-900">{sharedDoc.targetCompletionDate}</span>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          {requirements.map((req) => {
            const state = getRequirementState(req, responses[req.id]);
            const val = responses[req.id]?.responseData;

            if (
              req.responseType !== 'multi_part' ||
              !req.subRequirements ||
              req.subRequirements.length === 0
            ) {
              return (
                <section
                  key={req.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 shrink-0">
                        {state === 'completed' ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                        ) : state === 'in_progress' ? (
                          <CircleDot className="h-5 w-5 text-amber-500" />
                        ) : (
                          <Circle className="h-5 w-5 text-slate-300" />
                        )}
                      </div>
                      <div className="text-sm text-slate-900 leading-relaxed">
                        <span className="font-bold mr-2">{req.number}.</span>
                        <span className="font-semibold">{req.officialText}</span>
                      </div>
                    </div>
                  </div>

                  <div className="pl-7">
                    <ReadOnlyLeafView
                      responseType={req.responseType as Exclude<ResponseType, 'multi_part'>}
                      val={val}
                      fields={req.fields}
                      defaultRows={req.defaultRows}
                    />
                  </div>
                </section>
              );
            }

            const allSubs = req.subRequirements;
            const parts = val?.parts ?? {};
            const chooseCount = getSelectionCount(req);
            const topCandidates = getTopLevelSelectableOptions(allSubs);

            let activeSubs = topCandidates;
            if (chooseCount !== null) {
              const selectedIds = resolveSelectedIds(
                topCandidates,
                val?.selectedOptionIds,
                parts,
                allSubs
              );
              activeSubs = topCandidates.filter((s) => selectedIds.includes(s.id));
            }

            return (
              <section
                key={req.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 shrink-0">
                    {state === 'completed' ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : state === 'in_progress' ? (
                      <CircleDot className="h-5 w-5 text-amber-500" />
                    ) : (
                      <Circle className="h-5 w-5 text-slate-300" />
                    )}
                  </div>
                  <div className="text-sm text-slate-900 leading-relaxed">
                    <span className="font-bold mr-2">{req.number}.</span>
                    <span className="font-semibold">{req.officialText}</span>
                    {chooseCount !== null && (
                      <span className="ml-2 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        {activeSubs.length} of {chooseCount} selected
                      </span>
                    )}
                  </div>
                </div>

                {chooseCount !== null && activeSubs.length === 0 ? (
                  <div className="pl-7 text-xs italic text-slate-400">
                    No options selected yet.
                  </div>
                ) : (
                  <div className="pl-4 sm:pl-7 space-y-3.5">
                    {activeSubs.map((sub) => {
                      const depth = getNestingDepth(sub.number);
                      const numLabel = formatWorkbookNumber(req.number, sub.number);
                      const subVal = parts[sub.id];
                      const nestedChoose = getSelectionCount(sub);

                      if (nestedChoose && sub.childOptionIds && sub.childOptionIds.length > 0) {
                        const childOptions = allSubs.filter((s) =>
                          sub.childOptionIds!.includes(s.id)
                        );
                        const selectedChildIds = resolveSelectedIds(
                          childOptions,
                          subVal?.selectedOptionIds,
                          parts,
                          allSubs
                        );
                        const activeChildren = childOptions.filter((c) =>
                          selectedChildIds.includes(c.id)
                        );

                        return (
                          <div key={sub.id} className="space-y-2.5">
                            <div className="text-sm text-slate-900 leading-relaxed">
                              <span className="font-bold mr-2">{numLabel}.</span>
                              <span>{sub.officialText}</span>
                            </div>
                            <div className="pl-4 border-l-2 border-slate-200 space-y-3">
                              {activeChildren.length === 0 ? (
                                <p className="text-xs italic text-slate-400">
                                  No options selected yet.
                                </p>
                              ) : (
                                activeChildren.map((child) => (
                                  <div key={child.id} className="space-y-1.5">
                                    <div className="text-sm text-slate-900 leading-relaxed">
                                      <span className="font-bold mr-2">
                                        {formatWorkbookNumber(req.number, child.number)}.
                                      </span>
                                      <span>{child.officialText}</span>
                                    </div>
                                    <ReadOnlyLeafView
                                      responseType={child.responseType}
                                      val={parts[child.id]}
                                      fields={child.fields}
                                      defaultRows={child.defaultRows}
                                    />
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={sub.id}
                          style={{ marginLeft: depth >= 2 ? '1rem' : '0px' }}
                          className="space-y-1.5"
                        >
                          <div className="text-sm text-slate-900 leading-relaxed">
                            <span className="font-bold mr-2">{numLabel}.</span>
                            <span>{sub.officialText}</span>
                          </div>
                          <ReadOnlyLeafView
                            responseType={sub.responseType}
                            val={subVal}
                            fields={sub.fields}
                            defaultRows={sub.defaultRows}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
}
