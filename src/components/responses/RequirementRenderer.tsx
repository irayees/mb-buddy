import { ExternalLink, FileText, Globe, Video } from "lucide-react";
import { parseResourceLink } from "../../utils/urlDisplay";
import {
  FieldDefinition,
  RequirementDefinition,
  ResponseType,
  StructuredResponseValue,
} from '../../types/badge';
import { BudgetResponse } from './BudgetResponse';
import { MediaUploadResponse } from './MediaUploadResponse';
import { TableResponse } from './TableResponse';

interface RequirementRendererProps {
  uid: string;
  enrollmentId: string;
  requirement: RequirementDefinition;
  value: StructuredResponseValue;
  onChange: (nextValue: StructuredResponseValue) => void;
}

function LeafInput(params: {
  uid: string;
  enrollmentId: string;
  requirementId: string;
  responseType: Exclude<ResponseType, 'multi_part'>;
  fields?: FieldDefinition[];
  helperPrompt?: string;
  value: StructuredResponseValue;
  onChange: (next: StructuredResponseValue) => void;
}) {
  const { uid, enrollmentId, requirementId, responseType, fields, helperPrompt, value, onChange } =
    params;

  switch (responseType) {
    case 'short_text':
      return (
        <input
          type="text"
          placeholder={helperPrompt ?? 'Enter your answer...'}
          value={value.text ?? ''}
          onChange={(e) => onChange({ ...value, text: e.target.value })}
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-slate-900 focus:border-emerald-600 focus:outline-none"
        />
      );

    case 'long_text':
      return (
        <textarea
          rows={6}
          placeholder={helperPrompt ?? 'Write your response here...'}
          value={value.text ?? ''}
          onChange={(e) => onChange({ ...value, text: e.target.value })}
          className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-base leading-relaxed text-slate-900 focus:border-emerald-600 focus:outline-none"
        />
      );

    case 'number':
      return (
        <input
          type="number"
          inputMode="decimal"
          value={value.numberValue ?? ''}
          onChange={(e) =>
            onChange({
              ...value,
              numberValue: e.target.value === '' ? null : Number(e.target.value),
            })
          }
          className="w-full sm:w-48 rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base"
        />
      );

    case 'date':
      return (
        <input
          type="date"
          value={value.dateValue ?? ''}
          onChange={(e) => onChange({ ...value, dateValue: e.target.value })}
          className="w-full sm:w-56 rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base"
        />
      );

    case 'acknowledgement':
      return (
        <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(value.acknowledged)}
            onChange={(e) => onChange({ ...value, acknowledged: e.target.checked })}
            className="h-5 w-5 rounded border-slate-300 text-emerald-700"
          />
          <span className="text-sm font-medium text-slate-800">
            I have completed this discussion/activity and am ready to review it with my counselor.
          </span>
        </label>
      );

    case 'budget':
      return (
        <BudgetResponse
          entries={value.budgetEntries ?? []}
          onChange={(budgetEntries) => onChange({ ...value, budgetEntries })}
        />
      );

    case 'table':
    case 'activity_log':
      return (
        <TableResponse
          fields={fields ?? []}
          rows={value.tableRows ?? []}
          onChange={(tableRows) => onChange({ ...value, tableRows })}
        />
      );

    case 'photo':
    case 'multi_photo':
    case 'file':
      return (
        <MediaUploadResponse
          uid={uid}
          enrollmentId={enrollmentId}
          requirementId={requirementId}
          mode={responseType}
          attachments={value.attachments ?? []}
          onChange={(attachments) => onChange({ ...value, attachments })}
        />
      );
  }
}

export function RequirementRenderer({
  uid,
  enrollmentId,
  requirement,
  value,
  onChange,
}: RequirementRendererProps) {
  if (requirement.responseType === 'multi_part' && requirement.subRequirements) {
    return (
      <div className="space-y-6">
        {requirement.subRequirements.map((sub) => {
          const partVal = value.parts?.[sub.id] ?? {};
          return (
            <div
              key={sub.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3"
            >
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Part {sub.number}
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">{sub.officialText}</p>
              {sub.resourceRefs && sub.resourceRefs.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {sub.resourceRefs.map((ref) => {
                    if (!ref.url) return null;
                    const parsed = parseResourceLink(ref.title, ref.url, ref.resourceType);
                    const Icon = parsed.kind === "video" ? Video : parsed.kind === "pdf" ? FileText : Globe;
                    return (
                      <a
                        key={ref.resourceId}
                        href={ref.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={parsed.actionLabel}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800 hover:border-emerald-500 hover:bg-emerald-50 transition"
                      >
                        <Icon className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                        <span className="font-semibold text-emerald-900">{parsed.cleanTitle}</span>
                        <span className="text-[11px] text-slate-500">({parsed.domain})</span>
                        <ExternalLink className="h-3 w-3 text-slate-400 shrink-0" />
                      </a>
                    );
                  })}
                </div>
              )}
              <LeafInput
                uid={uid}
                enrollmentId={enrollmentId}
                requirementId={`${requirement.id}_${sub.id}`}
                responseType={sub.responseType}
                fields={sub.fields}
                helperPrompt={sub.helperPrompt}
                value={partVal}
                onChange={(nextPartVal) =>
                  onChange({
                    ...value,
                    parts: {
                      ...(value.parts ?? {}),
                      [sub.id]: nextPartVal,
                    },
                  })
                }
              />
            </div>
          );
        })}
      </div>
    );
  }

  if (requirement.responseType === 'multi_part') return null;

  return (
    <LeafInput
      uid={uid}
      enrollmentId={enrollmentId}
      requirementId={requirement.id}
      responseType={requirement.responseType}
      fields={requirement.fields}
      helperPrompt={requirement.helperPrompt}
      value={value}
      onChange={onChange}
    />
  );
}
