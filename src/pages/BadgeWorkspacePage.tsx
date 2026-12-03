import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  CircleDot,
  ChevronLeft,
  ChevronRight,
  Download,
  Info,
  ExternalLink,
  Trash2,
  RotateCcw,
  UserX,
  Play,
  ShieldAlert,
  Calendar,
} from 'lucide-react';
import { BADGE_CATALOG } from '../data/badges';
import { LEARNING_RESOURCES } from '../data/resources';
import { useAuth } from '../hooks/useAuth';
import {
  deleteEnrollment,
  getEnrollment,
  logWorkbookExport,
  resetEnrollmentProgress,
  updateEnrollmentCounselor,
  updateEnrollmentTargetDate,
} from '../services/enrollmentService';
import {
  saveRequirementResponse,
  subscribeToEnrollmentResponses,
} from '../services/responseService';
import {
  BadgeEnrollment,
  RequirementDefinition,
  RequirementResponseDoc,
  StructuredResponseValue,
} from '../types/badge';
import { ScoutProfile } from '../types/user';
import {
  calculateEnrollmentProgress,
  formatFirestoreTimestamp,
  getRequirementState,
} from '../utils/progress';
import { BadgeArtwork } from '../components/BadgeArtwork';
import { RequirementRenderer } from '../components/responses/RequirementRenderer';
import { generateWorkbookPdf } from '../pdf/workbookGenerator';

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';
type ReqFilter = 'all' | 'remaining' | 'completed';

export function BadgeWorkspacePage({ profile }: { profile: ScoutProfile }) {
  const { enrollmentId } = useParams<{ enrollmentId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [enrollment, setEnrollment] = useState<BadgeEnrollment | null>(null);
  const [responses, setResponses] = useState<Record<string, RequirementResponseDoc>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [showResourcePanel, setShowResourcePanel] = useState(false);
  const [reqFilter, setReqFilter] = useState<ReqFilter>('all');

  const [draftValue, setDraftValue] = useState<StructuredResponseValue>({});
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const debounceRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);
  const latestDraftRef = useRef<{ reqId: string; val: StructuredResponseValue } | null>(null);

  const [editingCounselor, setEditingCounselor] = useState(false);
  const [cName, setCName] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cPhone, setCPhone] = useState('');

  const [confirmAction, setConfirmAction] = useState<
    'remove_counselor' | 'reset_progress' | 'delete_badge' | null
  >(null);
  const [actionBusy, setActionBusy] = useState(false);

  const [generatingPdf, setGeneratingPdf] = useState(false);

  useEffect(() => {
    if (!user || !enrollmentId) return;
    let active = true;

    (async () => {
      setLoading(true);
      try {
        const enr = await getEnrollment(user.uid, enrollmentId);
        if (!active) return;
        if (!enr) {
          setError('Merit badge workbook not found.');
          setLoading(false);
          return;
        }
        setEnrollment(enr);
        const savedIndex = Number(localStorage.getItem(`mb-buddy:last-requirement:${enr.id}`));
        if (Number.isInteger(savedIndex) && savedIndex >= 0) setActiveIndex(savedIndex);
        setCName(enr.counselor?.name ?? '');
        setCEmail(enr.counselor?.email ?? '');
        setCPhone(enr.counselor?.phone ?? '');
      } catch {
        if (active) setError('Could not load merit badge.');
      } finally {
        if (active) setLoading(false);
      }
    })();

    const unsub = subscribeToEnrollmentResponses(
      user.uid,
      enrollmentId,
      (nextMap) => {
        setResponses(nextMap);
      },
      () => {
        setError('Unable to sync saved responses.');
      }
    );

    return () => {
      active = false;
      unsub();
    };
  }, [user, enrollmentId]);

  useEffect(() => {
    if (enrollment && activeIndex !== null) localStorage.setItem(`mb-buddy:last-requirement:${enrollment.id}`, String(activeIndex));
  }, [enrollment, activeIndex]);

  const badge = enrollment ? BADGE_CATALOG[enrollment.badgeId] : undefined;
  const version = badge && enrollment ? badge.versions[enrollment.requirementVersion] : undefined;
  const requirements: RequirementDefinition[] = version?.requirements ?? [];

  const progress = useMemo(
    () => calculateEnrollmentProgress(requirements, responses),
    [requirements, responses]
  );

  const nextIncompleteIdx = useMemo(() => {
    return requirements.findIndex((req) => getRequirementState(req, responses[req.id]) !== 'completed');
  }, [requirements, responses]);

  const pacingSummary = useMemo(() => {
    if (!enrollment?.targetCompletionDate) return null;
    const targetMs = new Date(`${enrollment.targetCompletionDate}T23:59:59`).getTime();
    if (Number.isNaN(targetMs)) return null;
    const daysLeft = Math.ceil((targetMs - Date.now()) / (1000 * 60 * 60 * 24));
    const remainingReqs = requirements.filter(
      (req) => getRequirementState(req, responses[req.id]) !== 'completed'
    ).length;

    if (remainingReqs === 0) return 'All workbook entries are ready for counselor review.';
    if (daysLeft < 0) return `Target date passed (${Math.abs(daysLeft)}d ago) • ${remainingReqs} requirements left`;
    if (daysLeft === 0) return `Target date is today • ${remainingReqs} requirements remaining`;
    if (daysLeft <= 14) {
      const perDay = Math.max(1, Math.ceil(remainingReqs / daysLeft));
      return `${daysLeft} days left • Aim for ~${perDay} requirement${perDay > 1 ? 's' : ''}/day`;
    }
    const weeksLeft = Math.max(1, Math.ceil(daysLeft / 7));
    const perWeek = Math.max(1, Math.ceil(remainingReqs / weeksLeft));
    return `${daysLeft} days left • Aim for ~${perWeek} requirement${perWeek > 1 ? 's' : ''}/week`;
  }, [enrollment?.targetCompletionDate, requirements, responses]);

  const activeRequirement =
    activeIndex !== null && requirements[activeIndex] ? requirements[activeIndex] : null;

  useEffect(() => {
    if (!activeRequirement) return;
    dirtyRef.current = false;
    latestDraftRef.current = null;
    setSaveStatus('idle');
    setShowResourcePanel(false);
    setDraftValue(responses[activeRequirement.id]?.responseData ?? {});
  }, [activeIndex, activeRequirement?.id]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        window.clearTimeout(debounceRef.current);
      }
      if (dirtyRef.current && latestDraftRef.current && user && enrollmentId) {
        saveRequirementResponse({
          uid: user.uid,
          enrollmentId,
          requirementId: latestDraftRef.current.reqId,
          responseData: latestDraftRef.current.val,
        });
      }
    };
  }, [user, enrollmentId]);

  const flushSave = async (reqId: string, valueToSave: StructuredResponseValue) => {
    if (!user || !enrollmentId) return;
    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    setSaveStatus('saving');
    try {
      await saveRequirementResponse({
        uid: user.uid,
        enrollmentId,
        requirementId: reqId,
        responseData: valueToSave,
      });
      dirtyRef.current = false;
      latestDraftRef.current = null;
      setSaveStatus('saved');
    } catch {
      setSaveStatus('error');
    }
  };

  const handleDraftChange = (nextVal: StructuredResponseValue) => {
    setDraftValue(nextVal);
    dirtyRef.current = true;
    setSaveStatus('saving');

    if (!activeRequirement) return;
    const reqId = activeRequirement.id;
    latestDraftRef.current = { reqId, val: nextVal };

    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      flushSave(reqId, nextVal);
    }, 700);
  };

  const navigateRequirement = async (nextIdx: number | null) => {
    if (activeRequirement && dirtyRef.current) {
      await flushSave(activeRequirement.id, draftValue);
    }
    setActiveIndex(nextIdx);
  };

  const handleSaveCounselor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !enrollmentId || !enrollment) return;
    const nextCounselor = {
      hasCounselor: Boolean(cName.trim()),
      name: cName.trim(),
      email: cEmail.trim() || undefined,
      phone: cPhone.trim() || undefined,
    };
    await updateEnrollmentCounselor(user.uid, enrollmentId, nextCounselor);
    setEnrollment({ ...enrollment, counselor: nextCounselor });
    setEditingCounselor(false);
  };

  const handleConfirmRemoveCounselor = async () => {
    if (!user || !enrollmentId || !enrollment) return;
    setActionBusy(true);
    try {
      const cleared = { hasCounselor: false, name: '' };
      await updateEnrollmentCounselor(user.uid, enrollmentId, cleared);
      setEnrollment({ ...enrollment, counselor: cleared });
      setCName('');
      setCEmail('');
      setCPhone('');
      setEditingCounselor(false);
      setConfirmAction(null);
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmResetProgress = async () => {
    if (!user || !enrollmentId) return;
    setActionBusy(true);
    try {
      await resetEnrollmentProgress(user.uid, enrollmentId);
      setResponses({});
      setDraftValue({});
      setConfirmAction(null);
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmDeleteBadge = async () => {
    if (!user || !enrollmentId) return;
    setActionBusy(true);
    try {
      await deleteEnrollment(user.uid, enrollmentId);
      navigate('/', { replace: true });
    } finally {
      setActionBusy(false);
    }
  };

  const handleTargetDateChange = async (nextDate: string) => {
    if (!user || !enrollmentId || !enrollment) return;
    await updateEnrollmentTargetDate(user.uid, enrollmentId, nextDate || null);
    setEnrollment({ ...enrollment, targetCompletionDate: nextDate || undefined });
  };

  const handleGeneratePdf = async () => {
    if (!user || !enrollment || !badge || !version) return;
    if (activeRequirement && dirtyRef.current) {
      await flushSave(activeRequirement.id, draftValue);
    }
    setGeneratingPdf(true);
    try {
      await generateWorkbookPdf({
        profile,
        enrollment,
        badge,
        version,
        responses,
      });
      await logWorkbookExport({
        uid: user.uid,
        enrollmentId: enrollment.id,
        badgeVersion: enrollment.requirementVersion,
      });
    } finally {
      setGeneratingPdf(false);
    }
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading workbook…</div>;
  }

  if (error || !enrollment || !badge || !version) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3">
        <p className="text-sm font-medium text-rose-700">{error ?? 'Badge not found.'}</p>
        <Link to="/" className="inline-block text-sm font-semibold text-emerald-700">
          Return Home
        </Link>
      </div>
    );
  }

  if (activeRequirement && activeIndex !== null) {
    const linkedResources = LEARNING_RESOURCES.filter(
      (r) =>
        r.badgeId === badge.id &&
        (r.requirementNumber === activeRequirement.number ||
          activeRequirement.resourceRefs?.some((ref) => ref.resourceId === r.id) ||
          r.id === `${badge.id}-official`)
    );

    const officialReqLink =
      activeRequirement.resourceRefs?.[0]?.url ??
      badge.officialPageUrl ??
      `https://www.scouting.org/merit-badges/${badge.slug}/`;

    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigateRequirement(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" /> All Requirements
          </button>

          <div className="text-xs font-medium">
            {saveStatus === 'saving' && <span className="text-slate-500">Saving…</span>}
            {saveStatus === 'saved' && <span className="text-emerald-700">Saved ✓</span>}
            {saveStatus === 'error' && (
              <button
                type="button"
                onClick={() => flushSave(activeRequirement.id, draftValue)}
                className="text-rose-600 underline"
              >
                Couldn’t save — Retry
              </button>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold text-emerald-800">{badge.name}</span>
            <span>
              Requirement {activeIndex + 1} of {requirements.length}
            </span>
          </div>

          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Requirement {activeRequirement.number}
              {activeRequirement.title ? `: ${activeRequirement.title}` : ''}
            </h1>
            <p className="mt-2 text-sm text-slate-700 leading-relaxed">
              {activeRequirement.officialText}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={officialReqLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Official Scouting.org Req {activeRequirement.number} Page
            </a>

            <button
              type="button"
              onClick={() => setShowResourcePanel((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              <Info className="h-3.5 w-3.5 text-emerald-700" />
              {showResourcePanel ? 'Hide Study Guide' : 'Requirement Study Resources'}
            </button>
          </div>

          {showResourcePanel && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-emerald-900">
                  Official Scouting.org Reference Materials
                </span>
                <button
                  type="button"
                  onClick={() => setShowResourcePanel(false)}
                  className="text-xs font-semibold text-emerald-800 underline"
                >
                  Close
                </button>
              </div>
              {linkedResources.map((res) => (
                <div key={res.id} className="rounded-lg bg-white p-3 border border-slate-200 text-xs">
                  <div className="font-semibold text-slate-900">{res.title}</div>
                  <p className="text-slate-600 mt-0.5">{res.description}</p>
                  {res.url && (
                    <a
                      href={res.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                    >
                      Open on {res.source} <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <RequirementRenderer
          uid={user!.uid}
          enrollmentId={enrollment.id}
          requirement={activeRequirement}
          value={draftValue}
          onChange={handleDraftChange}
        />

        <div className="flex items-center justify-between gap-3 pt-2">
          <button
            type="button"
            disabled={activeIndex === 0}
            onClick={() => navigateRequirement(activeIndex - 1)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" /> Previous
          </button>

          {activeIndex < requirements.length - 1 ? (
            <button
              type="button"
              onClick={() => navigateRequirement(activeIndex + 1)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigateRequirement(null)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Review Overview
            </button>
          )}
        </div>
      </div>
    );
  }

  const lastUpdatedStr = formatFirestoreTimestamp(enrollment.updatedAt);
  const hasAssignedCounselor = Boolean(enrollment.counselor?.hasCounselor && enrollment.counselor.name);

  const visibleRequirements = requirements
    .map((req, idx) => ({ req, idx, state: getRequirementState(req, responses[req.id]) }))
    .filter(({ state }) => {
      if (reqFilter === 'remaining') return state !== 'completed';
      if (reqFilter === 'completed') return state === 'completed';
      return true;
    });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>

        {badge.officialPageUrl && (
          <a
            href={badge.officialPageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
          >
            Official Scouting.org Page <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>

      {badge.safetyNotice && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-2.5 text-xs text-amber-900">
          <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Safety & Counselor Verification Notice: </span>
            {badge.safetyNotice}
          </div>
        </div>
      )}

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
                <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                  Eagle Required
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Version {enrollment.requirementVersion} • {progress.completed} of {progress.total}{' '}
              ready for counselor ({progress.percentage}%)
              {lastUpdatedStr ? ` • Updated ${lastUpdatedStr}` : ''}
            </p>
            <div className="mt-2.5 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{ width: `${progress.percentage}%` }}
              />
            </div>
          </div>
        </div>

        {/* Counselor bar with Edit & Remove Counselor */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
          <div className="text-slate-700">
            <span className="font-semibold">Counselor: </span>
            {hasAssignedCounselor ? enrollment.counselor.name : 'Not assigned yet'}
          </div>
          <div className="flex items-center gap-3">
            {hasAssignedCounselor && (
              <button
                type="button"
                onClick={() => setConfirmAction('remove_counselor')}
                className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:underline"
              >
                <UserX className="h-3.5 w-3.5" /> Remove
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditingCounselor((v) => !v)}
              className="font-semibold text-emerald-700 hover:underline"
            >
              {editingCounselor ? 'Close' : hasAssignedCounselor ? 'Edit' : 'Add Counselor'}
            </button>
          </div>
        </div>

        {editingCounselor && (
          <form onSubmit={handleSaveCounselor} className="space-y-3 border-t border-slate-100 pt-3">
            <input
              type="text"
              placeholder="Counselor name"
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="email"
                placeholder="Counselor email (optional)"
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="tel"
                placeholder="Counselor phone (optional)"
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white"
              >
                Save Counselor Info
              </button>
              {hasAssignedCounselor && (
                <button
                  type="button"
                  onClick={() => setConfirmAction('remove_counselor')}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  Remove Counselor
                </button>
              )}
            </div>
          </form>
        )}

        {/* Target Date & Pacing */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-slate-700">
            <Calendar className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
            <span className="font-semibold">Goal Date:</span>
            <input
              type="date"
              value={enrollment.targetCompletionDate ?? ''}
              onChange={(e) => handleTargetDateChange(e.target.value)}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
            />
          </div>
          {pacingSummary && <span className="font-medium text-emerald-800">{pacingSummary}</span>}
        </div>

        {/* Primary Scout Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {nextIncompleteIdx !== -1 && (
            <button
              type="button"
              onClick={() => setActiveIndex(nextIncompleteIdx)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              <Play className="h-4 w-4" />
              Continue Req {requirements[nextIncompleteIdx].number}
            </button>
          )}

          <button
            type="button"
            disabled={generatingPdf}
            onClick={handleGeneratePdf}
            className={`inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 ${
              nextIncompleteIdx === -1 ? 'sm:col-span-2' : ''
            }`}
          >
            <Download className="h-4 w-4" />
            {generatingPdf ? 'Generating workbook…' : 'Generate Workbook (PDF)'}
          </button>
        </div>
      </div>

      {/* Requirement Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {(
            [
              { id: 'all', label: `All (${requirements.length})` },
              {
                id: 'remaining',
                label: `Remaining (${
                  requirements.filter((r) => getRequirementState(r, responses[r.id]) !== 'completed').length
                })`,
              },
              {
                id: 'completed',
                label: `Ready (${requirements.filter((r) => getRequirementState(r, responses[r.id]) === 'completed').length})`,
              },
            ] as { id: ReqFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setReqFilter(tab.id)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                reqFilter === tab.id
                  ? 'bg-emerald-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <p className="text-xs text-slate-500 px-1">
        “Ready for counselor” means you have prepared your workbook entry. It does not mean the requirement is approved or officially completed.
      </p>

      <div className="space-y-2.5">
        {visibleRequirements.map(({ req, idx, state }) => (
          <button
            key={req.id}
            type="button"
            onClick={() => setActiveIndex(idx)}
            className="w-full text-left rounded-2xl border border-slate-200 bg-white p-4 hover:border-emerald-500 transition flex items-start gap-3.5"
          >
            <div className="mt-0.5 shrink-0">
              {state === 'completed' ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-label="Ready for counselor" />
              ) : state === 'in_progress' ? (
                <CircleDot className="h-5 w-5 text-amber-500" aria-label="In progress" />
              ) : (
                <Circle className="h-5 w-5 text-slate-300" aria-label="Not started" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900">
                  Requirement {req.number}
                  {req.title ? ` — ${req.title}` : ''}
                </span>
                <span className="text-[11px] font-medium text-slate-500 shrink-0">
                  {state === 'completed'
                    ? 'Ready for counselor'
                    : state === 'in_progress'
                    ? 'In progress'
                    : 'Not started'}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 line-clamp-2">{req.officialText}</p>
            </div>
          </button>
        ))}
      </div>

      {/* Workbook Management Controls (Reset Progress & Delete Merit Badge) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900">Workbook Management</h2>
        <p className="text-xs text-slate-500">
          Need to start fresh or remove this badge from your active list? All destructive actions require confirmation.
        </p>
        <div className="flex flex-wrap gap-2.5 pt-1">
          {hasAssignedCounselor && (
            <button
              type="button"
              onClick={() => setConfirmAction('remove_counselor')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <UserX className="h-3.5 w-3.5 text-slate-600" />
              Remove Counselor
            </button>
          )}
          <button
            type="button"
            onClick={() => setConfirmAction('reset_progress')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Progress
          </button>
          <button
            type="button"
            onClick={() => setConfirmAction('delete_badge')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Merit Badge
          </button>
        </div>
      </div>

      {/* Confirmation Dialog Modal */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              {confirmAction === 'remove_counselor' && 'Remove Merit Badge Counselor?'}
              {confirmAction === 'reset_progress' && `Reset All Progress for ${badge.name}?`}
              {confirmAction === 'delete_badge' && `Delete ${badge.name} Workbook?`}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {confirmAction === 'remove_counselor' &&
                `This will clear ${enrollment.counselor?.name || 'your counselor'}'s name and contact details from this workbook. Your saved requirement answers will not be affected.`}
              {confirmAction === 'reset_progress' &&
                `This will permanently clear all written answers, budget entries, activity logs, and uploaded attachments for ${badge.name}, resetting progress to 0%. Your enrollment and counselor details will stay intact.`}
              {confirmAction === 'delete_badge' &&
                `This will permanently delete your ${badge.name} workbook and all saved responses from your account. This action cannot be undone.`}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setConfirmAction(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => {
                  if (confirmAction === 'remove_counselor') handleConfirmRemoveCounselor();
                  if (confirmAction === 'reset_progress') handleConfirmResetProgress();
                  if (confirmAction === 'delete_badge') handleConfirmDeleteBadge();
                }}
                className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold text-white disabled:opacity-60 ${
                  confirmAction === 'reset_progress'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {actionBusy
                  ? 'Working…'
                  : confirmAction === 'remove_counselor'
                  ? 'Confirm Remove Counselor'
                  : confirmAction === 'reset_progress'
                  ? 'Confirm Reset Progress'
                  : 'Confirm Delete Merit Badge'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
