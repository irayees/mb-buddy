import { FieldDefinition, RequirementDefinition, ResponseType, StructuredResponseValue } from '../../types/badge';
import { BudgetResponse } from './BudgetResponse';
import { MediaUploadResponse } from './MediaUploadResponse';
import { TableResponse } from './TableResponse';
import { MoneyTrackerResponse } from './MoneyTrackerResponse';

interface Props { uid: string; enrollmentId: string; requirement: RequirementDefinition; value: StructuredResponseValue; onChange: (next: StructuredResponseValue) => void; }

function LeafInput({ uid, enrollmentId, requirementId, responseType, fields, helperPrompt, value, onChange }: { uid: string; enrollmentId: string; requirementId: string; responseType: Exclude<ResponseType, 'multi_part'>; fields?: FieldDefinition[]; helperPrompt?: string; value: StructuredResponseValue; onChange: (next: StructuredResponseValue) => void }) {
  switch (responseType) {
    case 'short_text': return <input aria-label="Response" type="text" placeholder={helperPrompt ?? 'Enter your answer…'} value={value.text ?? ''} onChange={(e) => onChange({ ...value, text: e.target.value })} className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base" />;
    case 'long_text': return <div className="space-y-2"><textarea aria-label="Response" rows={6} placeholder={helperPrompt ?? 'Write your response here…'} value={value.text ?? ''} onChange={(e) => onChange({ ...value, text: e.target.value })} className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-base leading-relaxed" /><label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={Boolean(value.readyForCounselor)} onChange={(e) => onChange({ ...value, readyForCounselor: e.target.checked })} /> Mark ready for counselor review</label></div>;
    case 'number': return <input aria-label="Number" type="number" inputMode="decimal" value={value.numberValue ?? ''} onChange={(e) => onChange({ ...value, numberValue: e.target.value === '' ? null : Number(e.target.value) })} className="w-full sm:w-48 rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base" />;
    case 'date': return <input aria-label="Date" type="date" value={value.dateValue ?? ''} onChange={(e) => onChange({ ...value, dateValue: e.target.value })} className="w-full sm:w-56 rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base" />;
    case 'acknowledgement': return <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4"><input type="checkbox" checked={Boolean(value.acknowledged)} onChange={(e) => onChange({ ...value, acknowledged: e.target.checked })} className="h-5 w-5" /><span className="text-sm">I have completed this and am ready to review it with my counselor.</span></label>;
    case 'budget': return <MoneyTrackerResponse weeks={value.moneyWeeks ?? []} onChange={(moneyWeeks) => onChange({ ...value, moneyWeeks })} />;
    case 'table': case 'activity_log': return <TableResponse fields={fields ?? []} rows={value.tableRows ?? []} onChange={(tableRows) => onChange({ ...value, tableRows })} />;
    case 'photo': case 'multi_photo': case 'file': return <MediaUploadResponse uid={uid} enrollmentId={enrollmentId} requirementId={requirementId} mode={responseType} attachments={value.attachments ?? []} onChange={(attachments) => onChange({ ...value, attachments })} />;
  }
}

function Node({ uid, enrollmentId, node, value, onChange, nested = false }: Props & { node: RequirementDefinition; nested?: boolean }) {
  const children = node.children ?? node.subRequirements?.map((sub) => ({ ...sub, badgeId: node.badgeId, version: node.version, kind: 'response' as const, sortOrder: node.sortOrder })) ?? [];
  const isChoice = node.kind === 'choice_group' || Boolean(node.choiceRule);
  if (children.length) {
    const selected = new Set(value.selectedIds ?? []); const limit = node.choiceRule?.maximumSelections ?? node.choiceRule?.requiredCount;
    return <div className={`space-y-4 ${nested ? 'pl-3 border-l-2 border-slate-200' : ''}`}>
      {isChoice && <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900"><strong>Choose {node.choiceRule?.requiredCount}</strong> of these options. Selected: {selected.size} of {node.choiceRule?.requiredCount}{selected.size >= (node.choiceRule?.requiredCount ?? 0) && <span className="block mt-1 text-xs">You’ve selected the required options. Deselect one to choose another.</span>}</div>}
      {children.map((child) => {
        const checked = selected.has(child.id);
        const childValue = value.parts?.[child.id] ?? {};
        return <div key={child.id} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
          {isChoice && <label className="flex items-start gap-3"><input type="checkbox" checked={checked} disabled={!checked && limit !== undefined && selected.size >= limit} onChange={(e) => { const next = new Set(selected); e.target.checked ? next.add(child.id) : next.delete(child.id); onChange({ ...value, selectedIds: [...next] }); }} className="mt-1 h-5 w-5" /><span className="font-semibold text-slate-900">Option {child.number}</span></label>}
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">Requirement {child.number}</div><p className="text-sm text-slate-700 leading-relaxed">{child.officialText}</p>
          {(checked || !isChoice) && <Node uid={uid} enrollmentId={enrollmentId} requirement={child} node={child} value={childValue} nested onChange={(next) => onChange({ ...value, parts: { ...(value.parts ?? {}), [child.id]: next } })} />}
        </div>;
      })}
    </div>;
  }
  const responseType = node.responseType === 'multi_part' ? 'long_text' : node.responseType ?? 'long_text';
  return <LeafInput uid={uid} enrollmentId={enrollmentId} requirementId={node.id} responseType={responseType} fields={node.fields} helperPrompt={node.helperPrompt} value={value} onChange={onChange} />;
}

export function RequirementRenderer({ uid, enrollmentId, requirement, value, onChange }: Props) { return <Node uid={uid} enrollmentId={enrollmentId} requirement={requirement} node={requirement} value={value} onChange={onChange} />; }
