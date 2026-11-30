import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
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
} from 'lucide-react';
import { BADGE_CATALOG } from '../data/badges';
import { LEARNING_RESOURCES } from '../data/resources';
import { useAuth } from '../hooks/useAuth';
import {
  getEnrollment,
  logWorkbookExport,
  updateEnrollmentCounselor,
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

export function BadgeWorkspacePage({ profile }: { profile: ScoutProfile }) {
  const { enrollmentId } = useParams<{ enrollmentId: string }>();
  const { user } = useAuth();

  const [enrollment, setEnrollment] = useState<BadgeEnrollment | null>(null);
  const [responses, setResponses] = useState<Record<string, RequirementResponseDoc>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [showResourcePanel, setShowResourcePanel] = useState(false);

  const [draftValue, setDraftValue] = useState<StructuredResponseValue>({});
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const debounceRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);
  const latestDraftRef = useRef<{ reqId: string; val: StructuredResponseValue } | null>(null);

  const [editingCounselor, setEditingCounselor] = useState(false);
  const [cName, setCName] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cPhone, setCPhone] = useState('');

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

  const badge = enrollment ? BADGE_CATALOG[enrollment.badgeId] : undefined;
  const version = badge && enrollment ? badge.versions[enrollment.requirementVersion] : undefined;
  const requirements: RequirementDefinition[] = version?.requirements ?? [];

  const progress = useMemo(
    () => calculateEnrollmentProgress(requirements, responses),
    [requirements, responses]
  );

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
        (activeRequirement.resourceRefs?.some((ref) => ref.resourceId === r.id) ||
          r.category === 'library')
    );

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

          <button
            type="button"
            onClick={() => setShowResourcePanel((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
          >
            <Info className="h-3.5 w-3.5 text-emerald-700" />
            {showResourcePanel ? 'Hide Learning Resources' : 'Learn about this'}
          </button>

          {showResourcePanel && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-emerald-900">
                  Reference Materials
                </span>
                <button
                  type="button"
                  onClick={() => setShowResourcePanel(false)}
                  className="text-xs font-semibold text-emerald-800 underline"
                >
                  Back to Requirement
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
                      className="mt-1.5 inline-flex items-center gap-1 font-semibold text-emerald-700"
                    >
                      Open {res.source} <ExternalLink className="h-3 w-3" />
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

  return (
    <div className="space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" /> Home
      </Link>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-4">
          <BadgeArtwork src={badge.imageUrl} alt={badge.name} size="lg" />
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold text-slate-900">{badge.name}</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Version {enrollment.requirementVersion} • {progress.completed} of {progress.total}{' '}
              items filled ({progress.percentage}%)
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

        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
          <div className="text-slate-700">
            <span className="font-semibold">Counselor: </span>
            {enrollment.counselor?.hasCounselor && enrollment.counselor.name
              ? enrollment.counselor.name
              : 'Not assigned yet'}
          </div>
          <button
            type="button"
            onClick={() => setEditingCounselor((v) => !v)}
            className="font-semibold text-emerald-700 hover:underline"
          >
            {editingCounselor ? 'Close' : 'Edit'}
          </button>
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
            <button
              type="submit"
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white"
            >
              Save Counselor Info
            </button>
          </form>
        )}

        <button
          type="button"
          disabled={generatingPdf}
          onClick={handleGeneratePdf}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          <Download className="h-4 w-4" />
          {generatingPdf ? 'Generating workbook…' : 'Generate Workbook (PDF)'}
        </button>
      </div>

      <p className="text-xs text-slate-500 px-1">
        “Response complete” indicates you have entered your workbook responses. Official requirement completion is determined by your merit badge counselor.
      </p>

      <div className="space-y-2.5">
        {requirements.map((req, idx) => {
          const state = getRequirementState(req, responses[req.id]);
          return (
            <button
              key={req.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className="w-full text-left rounded-2xl border border-slate-200 bg-white p-4 hover:border-emerald-500 transition flex items-start gap-3.5"
            >
              <div className="mt-0.5 shrink-0">
                {state === 'completed' ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-label="Response complete" />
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
                      ? 'Response complete'
                      : state === 'in_progress'
                      ? 'In progress'
                      : 'Not started'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 line-clamp-2">{req.officialText}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
