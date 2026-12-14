import { BadgeCounselorPicker } from '../components/BadgeCounselorPicker';
import { WorkbookCounselorPanel } from '../components/WorkbookCounselorPanel';
import { auth } from '../firebase/config';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleDot,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Lock,
  Play,
  RotateCcw,
  Share2,
  Trash2,
  UserX,
  Video,
} from 'lucide-react';
import { BADGE_CATALOG } from '../data/badges';
import { useAuth } from '../hooks/useAuth';
import {
  createEnrollment,
  deleteEnrollment,
  getEnrollment,
  listUserEnrollments,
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
  disableWorkbookShare,
  enableWorkbookShare,
  syncSharedWorkbook,
} from '../services/shareService';
import {
  BadgeEnrollment,
  RequirementDefinition,
  RequirementResponseDoc,
  ResourceReference,
  StructuredResponseValue,
} from '../types/badge';
import { ScoutProfile } from '../types/user';
import {
  calculateEnrollmentProgress,
  formatFirestoreTimestamp,
  getRequirementState,
} from '../utils/progress';
import { getRequirementCompletionInfo } from '../utils/requirementLogic';
import { BadgeArtwork } from '../components/BadgeArtwork';
import { RequirementRenderer } from '../components/responses/RequirementRenderer';
import { generateWorkbookPdf } from '../pdf/workbookGenerator';
import { parseResourceLink } from '../utils/urlDisplay';

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';
type ReqFilter = 'all' | 'remaining' | 'completed';

function ResourceBadgeLink({ item }: { item: ResourceReference }) {
  if (!item.url) return null;
  const parsed = parseResourceLink(item.title, item.url, item.resourceType);
  const Icon =
    parsed.kind === 'video' ? Video : parsed.kind === 'pdf' ? FileText : Globe;

  return (
    <a
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      title={parsed.actionLabel}
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:border-emerald-500 hover:bg-emerald-50/60 transition"
    >
      <Icon className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
      <span className="font-semibold text-emerald-900">{parsed.cleanTitle}</span>
      <span className="text-[11px] text-slate-500">({parsed.domain})</span>
      <ExternalLink className="h-3 w-3 text-slate-400 shrink-0" />
    </a>
  );
}

export function BadgeWorkspacePage({ profile }: { profile: ScoutProfile }) {
  const params = useParams<{ badgeSlug?: string; enrollmentId?: string; id?: string }>();
  const routeBadgeKey = params.badgeSlug || params.enrollmentId || params.id;
  const { user } = useAuth();
  const navigate = useNavigate();

  const [enrollment, setEnrollment] = useState<BadgeEnrollment | null>(null);
  const enrollmentId = enrollment?.id;

  const [responses, setResponses] = useState<Record<string, RequirementResponseDoc>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeIndex, setActiveIndex] = useState<number | null>(null);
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
  const [pendingNextTarget, setPendingNextTarget] = useState<number | null | undefined>(undefined);
  const [actionBusy, setActionBusy] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);

  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  // 1. Resolve enrollment by badge slug (e.g. "personal-management") or legacy Firestore ID
  useEffect(() => {
    if (!user || !routeBadgeKey) return;
    let active = true;

    (async () => {
      setLoading(true);
      setError(null);
      try {
        const all = await listUserEnrollments(user.uid);
        let enr =
          all.find(
            (e: BadgeEnrollment) => e.badgeId === routeBadgeKey || e.id === routeBadgeKey
          ) || null;

        if (!enr && BADGE_CATALOG[routeBadgeKey]) {
          const badgeDef = BADGE_CATALOG[routeBadgeKey];
          const versions = Object.keys(badgeDef.versions || {});
          const latestVersion = badgeDef.activeVersion || versions[versions.length - 1] || '2025';
          const newId = await createEnrollment({
            uid: user.uid,
            badgeId: routeBadgeKey,
            requirementVersion: latestVersion,
            counselor: { hasCounselor: false, name: '' },
          });
          enr = await getEnrollment(user.uid, newId);
        }

        if (!active) return;
        if (!enr) {
          setError('Merit Badge Buddy not found.');
          setLoading(false);
          return;
        }

        setEnrollment(enr);
        setCName(enr.counselor?.name ?? '');
        setCEmail(enr.counselor?.email ?? '');
        setCPhone(enr.counselor?.phone ?? '');
      } catch (err) {
        console.error('Failed to load Merit Badge Buddy:', err);
        if (active) setError('Could not load merit badge.');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [user, routeBadgeKey]);

  // 2. Subscribe to responses ONLY after enrollmentId is resolved
  useEffect(() => {
    if (!user || !enrollmentId) return;
    const unsub = subscribeToEnrollmentResponses(
      user.uid,
      enrollmentId,
      (nextMap) => setResponses(nextMap),
      () => setError('Unable to sync saved responses.')
    );
    return () => unsub();
  }, [user, enrollmentId]);

  // 3. Normalize legacy /badges/<firestoreId> URLs to /badges/<badgeSlug>
  useEffect(() => {
    if (enrollment && routeBadgeKey && routeBadgeKey !== enrollment.badgeId) {
      navigate(`/badges/${enrollment.badgeId}`, { replace: true });
    }
  }, [enrollment, routeBadgeKey, navigate]);

  // 4. Keep live shared link synced whenever responses or enrollment update
  useEffect(() => {
    if (!user || !enrollment?.shareEnabled || !enrollment?.shareId) return;
    syncSharedWorkbook({
      shareId: enrollment.shareId,
      uid: user.uid,
      enrollment,
      profile,
      responses,
    }).catch(() => {});
  }, [user, enrollment, profile, responses]);

  const badge = enrollment ? BADGE_CATALOG[enrollment.badgeId] : undefined;
  const version = badge && enrollment ? badge.versions[enrollment.requirementVersion] : undefined;
  const requirements: RequirementDefinition[] = version?.requirements ?? [];

  const progress = useMemo(
    () => calculateEnrollmentProgress(requirements, responses),
    [requirements, responses]
  );

  const nextIncompleteIdx = useMemo(
    () => requirements.findIndex((req) => getRequirementState(req, responses[req.id]) !== 'completed'),
    [requirements, responses]
  );

  const activeRequirement =
    activeIndex !== null && requirements[activeIndex] ? requirements[activeIndex] : null;

  useEffect(() => {
    if (!activeRequirement) return;
    dirtyRef.current = false;
    latestDraftRef.current = null;
    setSaveStatus('idle');
    setDraftValue(responses[activeRequirement.id]?.responseData ?? {});
  }, [activeIndex, activeRequirement?.id]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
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
    debounceRef.current = window.setTimeout(() => flushSave(reqId, nextVal), 700);
  };

  const navigateRequirement = async (nextIdx: number | null) => {
    if (activeRequirement && dirtyRef.current) {
      await flushSave(activeRequirement.id, draftValue);
    }
    setPendingNextTarget(undefined);
    setActiveIndex(nextIdx);
  };

  const handleNextClick = async (targetIdx: number | null, isCurrentComplete: boolean) => {
    if (!isCurrentComplete) {
      setPendingNextTarget(targetIdx);
      return;
    }
    await navigateRequirement(targetIdx);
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
      if (enrollment?.shareId) {
        await disableWorkbookShare({
          uid: user.uid,
          enrollmentId,
          shareId: enrollment.shareId,
        }).catch(() => {});
      }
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

  const shareUrl =
    enrollment?.shareEnabled && enrollment?.shareId
      ? `${window.location.origin}/share/${enrollment.shareId}`
      : '';

  const handleOpenShare = async () => {
    if (!user || !enrollment) return;
    setShareModalOpen(true);
    setCopiedShareLink(false);
    if (!enrollment.shareEnabled || !enrollment.shareId) {
      setShareBusy(true);
      try {
        const sid = await enableWorkbookShare({
          uid: user.uid,
          enrollment,
          profile,
          responses,
        });
        setEnrollment({ ...enrollment, shareId: sid, shareEnabled: true });
      } finally {
        setShareBusy(false);
      }
    }
  };

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopiedShareLink(true);
    window.setTimeout(() => setCopiedShareLink(false), 2500);
  };

  const handleDisableShare = async () => {
    if (!user || !enrollment) return;
    setShareBusy(true);
    try {
      await disableWorkbookShare({
        uid: user.uid,
        enrollmentId: enrollment.id,
        shareId: enrollment.shareId,
      });
      setEnrollment({ ...enrollment, shareEnabled: false });
      setShareModalOpen(false);
    } finally {
      setShareBusy(false);
    }
  };

  const handleGeneratePdf = async () => {
    if (!user || !enrollment || !badge || !version) return;
    if (activeRequirement && dirtyRef.current) {
      await flushSave(activeRequirement.id, draftValue);
    }
    setGeneratingPdf(true);
    try {
      await generateWorkbookPdf({ profile, enrollment, badge, version, responses });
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
    return <div className="py-12 text-center text-sm text-slate-500">Loading workbook...</div>;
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
    const completionInfo = getRequirementCompletionInfo(activeRequirement, draftValue);
    const isCurrentComplete = completionInfo.state === 'completed';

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

          <div className="flex items-center gap-3 text-xs font-medium">
            <span
              className={`rounded-full px-2.5 py-0.5 font-semibold ${
                isCurrentComplete
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {isCurrentComplete
                ? 'Complete'
                : `${completionInfo.completedCount} of ${completionInfo.requiredCount} completed`}
            </span>
            {saveStatus === 'saving' && <span className="text-slate-500">Saving...</span>}
            {saveStatus === 'saved' && <span className="text-emerald-700">Saved ✓</span>}
            {saveStatus === 'error' && (
              <button
                type="button"
                onClick={() => flushSave(activeRequirement.id, draftValue)}
                className="text-rose-600 underline"
              >
                Retry save
              </button>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold text-emerald-800">{badge.name}</span>
            <span>
              Requirement {activeIndex + 1} of {requirements.length}
            </span>
          </div>

          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Requirement {activeRequirement.number}
            </h1>
        {badge && <div className="mt-4"><BadgeCounselorPicker badgeId={badge.id} badgeName={badge.name} /></div>}
            <p className="mt-1.5 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
              {activeRequirement.officialText}
            </p>
          </div>

          {activeRequirement.resourceRefs && activeRequirement.resourceRefs.length > 0 && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Requirement {activeRequirement.number} Resources
              </div>
              <div className="flex flex-wrap gap-2">
                {activeRequirement.resourceRefs.map((item) => (
                  <ResourceBadgeLink key={item.resourceId} item={item} />
                ))}
              </div>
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
              onClick={() => handleNextClick(activeIndex + 1, isCurrentComplete)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-5 py-3 text-sm font-semibold transition ${
                isCurrentComplete
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'bg-slate-200 text-slate-600 border border-slate-300 hover:bg-slate-300'
              }`}
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNextClick(null, isCurrentComplete)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-5 py-3 text-sm font-semibold transition ${
                isCurrentComplete
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'bg-slate-200 text-slate-600 border border-slate-300 hover:bg-slate-300'
              }`}
            >
              Review Overview
            </button>
          )}
        </div>

        {pendingNextTarget !== undefined && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 shadow-xl space-y-4">
              <div className="flex items-start gap-3">
                <div className="rounded-full bg-amber-100 p-2 text-amber-700 shrink-0">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-slate-900">Incomplete Requirement</h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    You still have required parts to complete. Are you sure you want to continue?
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setPendingNextTarget(undefined)}
                  className="rounded-xl bg-emerald-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-800"
                >
                  Go Back and Finish
                </button>
                <button
                  type="button"
                  onClick={() => navigateRequirement(pendingNextTarget)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Continue Anyway
                </button>
              </div>
            </div>
          </div>
        )}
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
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>

        <div className="flex items-center gap-2.5">
          {badge.pamphletPdfUrl && (
            <a
              href={badge.pamphletPdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
            >
              Official Pamphlet (PDF) <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={handleOpenShare}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition"
          >
            <Share2 className="h-3.5 w-3.5" />
            {enrollment.shareEnabled ? 'Shared Link' : 'Share'}
          </button>
        </div>
      </div>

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
              requirements complete ({progress.percentage}%)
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
              placeholder="Counselor full name"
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
        </div>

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
            {generatingPdf ? 'Generating workbook...' : 'Generate Workbook (PDF)'}
          </button>
        </div>
      </div>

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
              label: `Completed (${
                requirements.filter((r) => getRequirementState(r, responses[r.id]) === 'completed').length
              })`,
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
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              ) : state === 'in_progress' ? (
                <CircleDot className="h-5 w-5 text-amber-500" />
              ) : (
                <Circle className="h-5 w-5 text-slate-300" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900">
                  Requirement {req.number}
                </span>
                <span className="text-[11px] font-medium text-slate-500 shrink-0">
                  {state === 'completed'
                    ? 'Complete'
                    : state === 'in_progress'
                    ? 'In progress'
                    : 'Not started'}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-700 leading-relaxed">{req.officialText}</p>
            </div>
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900">Workbook Management</h2>
        <div className="flex flex-wrap gap-2.5">
          {hasAssignedCounselor && (
            <button
              type="button"
              onClick={() => setConfirmAction('remove_counselor')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <UserX className="h-3.5 w-3.5" /> Remove Counselor
            </button>
          )}
          <button
            type="button"
            onClick={() => setConfirmAction('reset_progress')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Progress
          </button>
          <button
            type="button"
            onClick={() => setConfirmAction('delete_badge')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete Merit Badge
          </button>
        </div>
      </div>

      {shareModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">Share Workbook</h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                <Lock className="h-3 w-3" /> Live • Read-Only
              </span>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Anyone with this link can view live updates to this workbook. Editing is disabled.
            </p>

            {shareBusy && !shareUrl ? (
              <div className="py-3 text-center text-xs text-slate-500">Creating link...</div>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  onFocus={(e) => e.target.select()}
                  className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyShareUrl}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 shrink-0"
                >
                  {copiedShareLink ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy
                    </>
                  )}
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
              {enrollment.shareEnabled ? (
                <button
                  type="button"
                  disabled={shareBusy}
                  onClick={handleDisableShare}
                  className="text-xs font-semibold text-rose-600 hover:underline disabled:opacity-50"
                >
                  Turn Off Link
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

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
                'This clears the counselor contact information from this workbook without deleting your saved requirement responses.'}
              {confirmAction === 'reset_progress' &&
                `This permanently clears all saved responses, tables, and attachments for ${badge.name}.`}
              {confirmAction === 'delete_badge' &&
                `This permanently deletes your ${badge.name} workbook and all saved responses.`}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setConfirmAction(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700"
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
                className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold text-white ${
                  confirmAction === 'reset_progress'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {actionBusy ? 'Working...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    
      {auth.currentUser?.uid && (badge?.id || enrollment?.badgeId) && (
        <WorkbookCounselorPanel
          scoutUid={auth.currentUser.uid}
          scoutName={[(profile as any)?.firstName, (profile as any)?.lastName].filter(Boolean).join(' ') || auth.currentUser?.displayName || 'Scout'}
          scoutEmail={auth.currentUser?.email || (profile as any)?.email}
          scoutMemberId={(profile as any)?.memberId}
          badgeId={String(badge?.id || enrollment?.badgeId)}
          badgeName={String(badge?.name || badge?.id || enrollment?.badgeId)}
        />
      )}
</div>
  );
}
