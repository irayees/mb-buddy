import { WorkbookRevisionHistory } from '../components/WorkbookRevisionHistory';
import { db } from '../firebase/config';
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
  History,
  Lock,
  MessageSquare,
  Play,
  RotateCcw,
  Send,
  Share2,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Video,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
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
  resubmitRequirementForReview,
  saveRequirementResponse,
  subscribeToEnrollmentResponses,
} from '../services/responseService';
import {
  disableWorkbookShare,
  enableWorkbookShare,
  syncSharedWorkbook,
} from '../services/shareService';
import {
  recordWorkbookRevision,
  subscribeToWorkbookRevisions,
  summarizeResponseValue,
} from '../services/revisionService';
import { requestCounselorFromScout } from '../services/counselorService';
import {
  BadgeEnrollment,
  RequirementDefinition,
  RequirementResponseDoc,
  ResourceReference,
  StructuredResponseValue,
  WorkbookRevisionEntry,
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

interface ConnectedCounselorOption {
  id: string;
  counselorUid: string;
  counselorName: string;
  counselorEmail?: string;
  counselorMemberId?: string;
  assignedBadgeIds: string[];
  taughtBadges: string[];
}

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
  const [revisions, setRevisions] = useState<WorkbookRevisionEntry[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [reqFilter, setReqFilter] = useState<ReqFilter>('all');

  const [draftValue, setDraftValue] = useState<StructuredResponseValue>({});
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const debounceRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);
  const latestDraftRef = useRef<{ reqId: string; val: StructuredResponseValue } | null>(null);
  const responsesRef = useRef<Record<string, RequirementResponseDoc>>({});
  responsesRef.current = responses;

  const [editingCounselor, setEditingCounselor] = useState(false);
  const [showManualCounselorForm, setShowManualCounselorForm] = useState(false);
  const [showInlineRequestForm, setShowInlineRequestForm] = useState(false);
  const [connectedCounselors, setConnectedCounselors] = useState<ConnectedCounselorOption[]>([]);
  const [assigningConnId, setAssigningConnId] = useState<string | null>(null);
  const [counselorBannerMsg, setCounselorBannerMsg] = useState<string | null>(null);
  const [reqCounselorName, setReqCounselorName] = useState('');
  const [reqCounselorIdentifier, setReqCounselorIdentifier] = useState('');
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);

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
  const [resubmitting, setResubmitting] = useState(false);
  const [resubmitSuccessReqId, setResubmitSuccessReqId] = useState<string | null>(null);

  const scoutDisplayName = useMemo(() => {
    return (
      [profile?.firstName, profile?.lastName].filter(Boolean).join(' ').trim() ||
      user?.displayName ||
      user?.email ||
      'Scout'
    );
  }, [profile?.firstName, profile?.lastName, user?.displayName, user?.email]);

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

  // 2. Subscribe to responses & revision history ONLY after enrollmentId is resolved
  useEffect(() => {
    if (!user || !enrollmentId) return;
    const unsubResp = subscribeToEnrollmentResponses(
      user.uid,
      enrollmentId,
      (nextMap) => setResponses(nextMap),
      () => setError('Unable to sync saved responses.')
    );
    const unsubRev = subscribeToWorkbookRevisions(
      user.uid,
      enrollmentId,
      (entries) => setRevisions(entries),
      () => {}
    );
    return () => {
      unsubResp();
      unsubRev();
    };
  }, [user, enrollmentId]);

  // 2b. Subscribe to active connected Merit Badge Counselors
  useEffect(() => {
    if (!user?.uid) return;
    const q = query(
      collection(db, 'counselorConnections'),
      where('scoutUid', '==', user.uid)
    );
    const unsub = onSnapshot(
      q,
      async (snap) => {
        const activeDocs = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) }))
          .filter((c) => c.status === 'active' && c.counselorUid);

        const enriched = await Promise.all(
          activeDocs.map(async (c) => {
            let taughtBadges: string[] = [];
            try {
              const uSnap = await getDoc(doc(db, 'users', c.counselorUid));
              if (uSnap.exists()) {
                const uData = uSnap.data() as any;
                if (Array.isArray(uData.taughtBadges)) {
                  taughtBadges = uData.taughtBadges;
                }
              }
            } catch {
              // Ignore
            }
            const assignedSet = new Set<string>([
              ...(Array.isArray(c.assignedBadgeIds) ? c.assignedBadgeIds : []),
              ...(Array.isArray(c.badgeIds) ? c.badgeIds : []),
              ...(typeof c.badgeId === 'string' && c.badgeId ? [c.badgeId] : []),
            ]);
            return {
              id: c.id,
              counselorUid: c.counselorUid,
              counselorName: c.counselorName || 'Merit Badge Counselor',
              counselorEmail: c.counselorEmail || undefined,
              counselorMemberId: c.counselorMemberId || undefined,
              assignedBadgeIds: Array.from(assignedSet),
              taughtBadges,
            } as ConnectedCounselorOption;
          })
        );
        setConnectedCounselors(enriched);
      },
      () => {}
    );
    return () => unsub();
  }, [user?.uid]);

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

  const linkedConnectedCounselor = useMemo(() => {
    if (!badge) return null;
    return connectedCounselors.find((c) => c.assignedBadgeIds.includes(badge.id)) || null;
  }, [connectedCounselors, badge]);

  const sortedConnectedCounselors = useMemo(() => {
    if (!badge) return connectedCounselors;
    return [...connectedCounselors].sort((a, b) => {
      const aLinked = a.assignedBadgeIds.includes(badge.id) ? 2 : a.taughtBadges.includes(badge.id) ? 1 : 0;
      const bLinked = b.assignedBadgeIds.includes(badge.id) ? 2 : b.taughtBadges.includes(badge.id) ? 1 : 0;
      if (aLinked !== bLinked) return bLinked - aLinked;
      return a.counselorName.localeCompare(b.counselorName);
    });
  }, [connectedCounselors, badge]);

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
    const prevData = responsesRef.current[reqId]?.responseData;
    const prevSummary = summarizeResponseValue(prevData);
    const nextSummary = summarizeResponseValue(valueToSave);
    const reqDef = requirements.find((r) => r.id === reqId);
    const wasComplete = reqDef ? getRequirementState(reqDef, responsesRef.current[reqId]) === 'completed' : false;
    const isNowComplete = reqDef ? getRequirementCompletionInfo(reqDef, valueToSave).state === 'completed' : false;

    try {
      await saveRequirementResponse({
        uid: user.uid,
        enrollmentId,
        requirementId: reqId,
        responseData: valueToSave,
      });

      if (prevSummary !== nextSummary || wasComplete !== isNowComplete) {
        const actionLabel =
          !wasComplete && isNowComplete
            ? 'Marked requirement complete'
            : wasComplete && !isNowComplete
            ? 'Reopened requirement'
            : 'Updated response';

        await recordWorkbookRevision({
          scoutUid: user.uid,
          enrollmentId,
          requirementId: reqId,
          requirementNumber: reqDef?.number || reqId,
          actorUid: user.uid,
          actorName: scoutDisplayName,
          actorRole: 'scout',
          action: actionLabel,
          previousValue: prevSummary,
          newValue: nextSummary,
          previousResponseData: prevData,
          newResponseData: valueToSave,
        }).catch(() => {});
      }

      dirtyRef.current = false;
      latestDraftRef.current = null;
      setSaveStatus('saved');
    } catch {
      setSaveStatus('error');
    }
  };

  const handleResubmitForReview = async (req: RequirementDefinition) => {
    if (!user || !enrollmentId || !badge) return;
    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    setResubmitting(true);
    setSaveStatus('saving');
    const existingDoc = responsesRef.current[req.id];
    const prevData = existingDoc?.responseData;
    const prevSummary = summarizeResponseValue(prevData);
    const nextSummary = summarizeResponseValue(draftValue);
    try {
      await resubmitRequirementForReview({
        uid: user.uid,
        enrollmentId,
        requirementId: req.id,
        responseData: draftValue,
        existingReview: existingDoc?.counselorReview,
      });

      await recordWorkbookRevision({
        scoutUid: user.uid,
        enrollmentId,
        requirementId: req.id,
        requirementNumber: req.number || req.id,
        actorUid: user.uid,
        actorName: scoutDisplayName,
        actorRole: 'scout',
        action: 'Resubmitted requirement for Counselor review',
        previousValue: prevSummary,
        newValue: nextSummary,
        previousResponseData: prevData,
        newResponseData: draftValue,
      }).catch(() => {});

      const recipientCounselorUid =
        linkedConnectedCounselor?.counselorUid || existingDoc?.counselorReview?.updatedByUid;
      if (recipientCounselorUid) {
        await addDoc(collection(db, 'notifications'), {
          recipientUid: recipientCounselorUid,
          type: 'requirement_resubmitted',
          title: `${badge.name} Req ${req.number} Resubmitted`,
          message: `${scoutDisplayName} updated and resubmitted Requirement ${req.number} of ${badge.name} for your review.`,
          badgeId: badge.id,
          badgeName: badge.name,
          scoutUid: user.uid,
          counselorUid: recipientCounselorUid,
          targetUrl: `/counselor/scout/${user.uid}/badge/${badge.id}`,
          read: false,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }

      dirtyRef.current = false;
      latestDraftRef.current = null;
      setSaveStatus('saved');
      setResubmitSuccessReqId(req.id);
    } catch {
      setSaveStatus('error');
    } finally {
      setResubmitting(false);
    }
  };

  const handleRestoreRevision = async (entry: WorkbookRevisionEntry) => {
    if (!user || !enrollmentId || !entry.previousResponseData) return;
    const currentData = responses[entry.requirementId]?.responseData;
    const currentSummary = summarizeResponseValue(currentData);
    const restoredSummary = summarizeResponseValue(entry.previousResponseData);

    await saveRequirementResponse({
      uid: user.uid,
      enrollmentId,
      requirementId: entry.requirementId,
      responseData: entry.previousResponseData,
    });

    if (activeRequirement?.id === entry.requirementId) {
      setDraftValue(entry.previousResponseData);
    }

    await recordWorkbookRevision({
      scoutUid: user.uid,
      enrollmentId,
      requirementId: entry.requirementId,
      requirementNumber: entry.requirementNumber || entry.requirementId,
      actorUid: user.uid,
      actorName: scoutDisplayName,
      actorRole: 'scout',
      action: 'Restored earlier revision',
      previousValue: currentSummary,
      newValue: restoredSummary,
      previousResponseData: currentData,
      newResponseData: entry.previousResponseData,
    }).catch(() => {});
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

  const handleAssignConnectedCounselor = async (conn: ConnectedCounselorOption) => {
    if (!user || !enrollmentId || !enrollment || !badge) return;
    setAssigningConnId(conn.id);
    setCounselorBannerMsg(null);
    try {
      const nextIds = Array.from(new Set([...conn.assignedBadgeIds, badge.id]));
      const nextNames = nextIds.map((id) => BADGE_CATALOG[id]?.name || id);

      await setDoc(
        doc(db, 'counselorConnections', conn.id),
        {
          assignedBadgeIds: nextIds,
          assignedBadgeNames: nextNames,
          badgeIds: nextIds,
          badgeNames: nextNames,
          badgeId: badge.id,
          badgeName: badge.name,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      await setDoc(
        doc(db, 'users', user.uid, 'badges', badge.id),
        {
          badgeId: badge.id,
          badgeName: badge.name,
          counselorUid: conn.counselorUid,
          counselorName: conn.counselorName,
          counselorConnectionId: conn.id,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});

      const nextCounselor = {
        hasCounselor: true,
        name: conn.counselorName,
        email: conn.counselorEmail,
      };
      await updateEnrollmentCounselor(user.uid, enrollmentId, nextCounselor);
      setEnrollment({ ...enrollment, counselor: nextCounselor });
      setCName(conn.counselorName);
      setCEmail(conn.counselorEmail || '');

      await addDoc(collection(db, 'notifications'), {
        recipientUid: conn.counselorUid,
        type: 'badge_assigned',
        title: 'Scout Assigned Merit Badge',
        message: `${scoutDisplayName} assigned you as their Merit Badge Counselor for ${badge.name}.`,
        badgeId: badge.id,
        badgeName: badge.name,
        scoutUid: user.uid,
        counselorUid: conn.counselorUid,
        targetUrl: `/counselor/scout/${user.uid}/badge/${badge.id}`,
        read: false,
        createdAt: serverTimestamp(),
      }).catch(() => {});

      setCounselorBannerMsg(`Assigned ${conn.counselorName} to ${badge.name}.`);
    } catch (err: any) {
      setCounselorBannerMsg(err?.message || 'Could not assign counselor.');
    } finally {
      setAssigningConnId(null);
    }
  };

  const handleUnlinkConnectedCounselor = async (conn: ConnectedCounselorOption) => {
    if (!user || !enrollmentId || !enrollment || !badge) return;
    setAssigningConnId(conn.id);
    setCounselorBannerMsg(null);
    try {
      const nextIds = conn.assignedBadgeIds.filter((id) => id !== badge.id);
      const nextNames = nextIds.map((id) => BADGE_CATALOG[id]?.name || id);
      await setDoc(
        doc(db, 'counselorConnections', conn.id),
        {
          assignedBadgeIds: nextIds,
          assignedBadgeNames: nextNames,
          badgeIds: nextIds,
          badgeNames: nextNames,
          ...(nextIds[0] ? { badgeId: nextIds[0], badgeName: nextNames[0] } : { badgeId: null, badgeName: null }),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await setDoc(
        doc(db, 'users', user.uid, 'badges', badge.id),
        {
          counselorUid: null,
          counselorName: null,
          counselorConnectionId: null,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});

      const cleared = { hasCounselor: false, name: '' };
      await updateEnrollmentCounselor(user.uid, enrollmentId, cleared);
      setEnrollment({ ...enrollment, counselor: cleared });
      setCName('');
      setCEmail('');
      setCPhone('');
      setCounselorBannerMsg(`Unlinked ${conn.counselorName} from ${badge.name}.`);
    } finally {
      setAssigningConnId(null);
    }
  };

  const handleInlineRequestCounselor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !badge) return;
    setReqError(null);
    setCounselorBannerMsg(null);
    if (!reqCounselorName.trim() || !reqCounselorIdentifier.trim()) {
      setReqError('Please enter the Counselor’s Name and Member ID or Email.');
      return;
    }
    setReqSubmitting(true);
    try {
      const res = await requestCounselorFromScout({
        scoutUid: user.uid,
        scoutName: scoutDisplayName,
        scoutEmail: user.email || '',
        scoutMemberId: (profile as any)?.memberId,
        counselorNameInput: reqCounselorName.trim(),
        counselorIdentifier: reqCounselorIdentifier.trim(),
        badgeIds: [badge.id],
        badgeNames: [badge.name],
      });
      setCounselorBannerMsg(
        `Request sent to ${res.counselorName} for ${badge.name}. They can approve it from their Inbox.`
      );
      setReqCounselorName('');
      setReqCounselorIdentifier('');
      setShowInlineRequestForm(false);
    } catch (err: any) {
      setReqError(err?.message || 'No Merit Badge Counselor matched those details.');
    } finally {
      setReqSubmitting(false);
    }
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
    setShowManualCounselorForm(false);
    setEditingCounselor(false);
  };

  const handleConfirmRemoveCounselor = async () => {
    if (!user || !enrollmentId || !enrollment) return;
    setActionBusy(true);
    try {
      if (linkedConnectedCounselor && badge) {
        await handleUnlinkConnectedCounselor(linkedConnectedCounselor);
      } else {
        const cleared = { hasCounselor: false, name: '' };
        await updateEnrollmentCounselor(user.uid, enrollmentId, cleared);
        setEnrollment({ ...enrollment, counselor: cleared });
        setCName('');
        setCEmail('');
        setCPhone('');
      }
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
    const counselorReview = responses[activeRequirement.id]?.counselorReview;

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigateRequirement(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" /> All Requirements
          </button>

          <div className="flex items-center gap-2.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <History className="h-3.5 w-3.5 text-emerald-700" />
              History
            </button>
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
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold text-slate-900">
                Requirement {activeRequirement.number}
              </h1>
              {counselorReview?.status === 'signed_off' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  <CheckCircle2 className="h-3 w-3" /> Counselor Signed Off
                </span>
              )}
              {counselorReview?.status === 'needs_revision' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                  <AlertTriangle className="h-3 w-3" /> Needs Revision
                </span>
              )}
              {counselorReview?.status === 'resubmitted' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800">
                  <CircleDot className="h-3 w-3" /> Resubmitted for Review
                </span>
              )}
            </div>
            <p className="mt-1.5 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
              {activeRequirement.officialText}
            </p>
          </div>

          {counselorReview?.status === 'needs_revision' ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                <span>
                  Revision Requested by Counselor
                  {counselorReview.updatedByName ? ` (${counselorReview.updatedByName})` : ''}
                </span>
              </div>
              {counselorReview.notes ? (
                <p className="whitespace-pre-wrap leading-relaxed rounded-lg bg-white/80 border border-amber-200 px-3 py-2 text-slate-800">
                  {counselorReview.notes}
                </p>
              ) : (
                <p className="leading-relaxed text-amber-900">
                  Your Merit Badge Counselor requested updates to this requirement.
                </p>
              )}
              <p className="text-[11px] text-amber-800">
                Edit your response freely below, then click{' '}
                <span className="font-bold">Resubmit for Counselor Review</span> when ready.
              </p>
            </div>
          ) : counselorReview?.notes ? (
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-950 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-sky-900">
                <MessageSquare className="h-3.5 w-3.5 text-sky-700" />
                <span>
                  Counselor Note{counselorReview.updatedByName ? ` — ${counselorReview.updatedByName}` : ''}
                </span>
              </div>
              <p className="whitespace-pre-wrap leading-relaxed">{counselorReview.notes}</p>
            </div>
          ) : null}

          {counselorReview?.status === 'signed_off' && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs text-emerald-900">
              <span className="font-semibold">Signed off by your Counselor.</span> Any edits you make here may require your Counselor to review this requirement again.
            </div>
          )}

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

        {counselorReview?.status === 'needs_revision' && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50/80 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-amber-950">
              <span className="font-bold">Finished updating Requirement {activeRequirement.number}?</span>{' '}
              Notify your Merit Badge Counselor so they can review your revised work.
            </div>
            <button
              type="button"
              disabled={resubmitting}
              onClick={() => void handleResubmitForReview(activeRequirement)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60 transition"
            >
              <Send className="h-4 w-4" />
              <span>{resubmitting ? 'Resubmitting...' : 'Resubmit for Counselor Review'}</span>
            </button>
          </div>
        )}

        {(counselorReview?.status === 'resubmitted' || resubmitSuccessReqId === activeRequirement.id) && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs font-medium text-indigo-900 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-indigo-700 shrink-0" />
            <span>
              Resubmitted for Counselor review. Your Merit Badge Counselor has been notified.
            </span>
          </div>
        )}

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

        <WorkbookRevisionHistory
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          revisions={revisions}
          canRestore
          onRestore={handleRestoreRevision}
        />
      </div>
    );
  }

  const lastUpdatedStr = formatFirestoreTimestamp(enrollment.updatedAt);
  const displayedCounselorName =
    linkedConnectedCounselor?.counselorName ||
    (enrollment.counselor?.hasCounselor && enrollment.counselor.name ? enrollment.counselor.name : '');
  const hasAssignedCounselor = Boolean(displayedCounselorName);

  const visibleRequirements = requirements
    .map((req, idx) => ({ req, idx, state: getRequirementState(req, responses[req.id]) }))
    .filter(({ state }) => {
      if (reqFilter === 'remaining') return state !== 'completed';
      if (reqFilter === 'completed') return state === 'completed';
      return true;
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>

        <div className="flex flex-wrap items-center gap-2">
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
            onClick={() => setHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            <History className="h-3.5 w-3.5 text-emerald-700" />
            Revision History{revisions.length > 0 ? ` (${revisions.length})` : ''}
          </button>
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

        {/* Counselor Header Bar */}
        <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-slate-700">
              <span className="font-semibold">Counselor:</span>
              {hasAssignedCounselor ? (
                <Link
                  to="/counselor"
                  className="inline-flex items-center gap-1.5 hover:underline"
                >
                  <span className="font-bold text-slate-900">{displayedCounselorName}</span>
                  {linkedConnectedCounselor && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" /> Connected
                    </span>
                  )}
                </Link>
              ) : (
                <span className="text-slate-500">Not assigned yet</span>
              )}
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
                onClick={() => {
                  setCounselorBannerMsg(null);
                  setEditingCounselor((v) => !v);
                }}
                className="font-semibold text-emerald-700 hover:underline"
              >
                {editingCounselor ? 'Close' : hasAssignedCounselor ? 'Change Counselor' : 'Add Counselor'}
              </button>
            </div>
          </div>

          {counselorBannerMsg && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              <span>{counselorBannerMsg}</span>
              {counselorBannerMsg.toLowerCase().includes('inbox') && (
                <Link
                  to="/inbox"
                  className="font-bold text-emerald-900 underline hover:text-emerald-700"
                >
                  Open Inbox →
                </Link>
              )}
            </div>
          )}

          {editingCounselor && (
            <div className="space-y-3 border-t border-slate-200 pt-3">
              {/* 1. Connected Counselors */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Your Connected Merit Badge Counselors</span>
                </div>

                {sortedConnectedCounselors.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    You don&apos;t have any connected Merit Badge Counselors yet. Send a connection request below or add contact info manually.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {sortedConnectedCounselors.map((conn) => {
                      const isLinked = conn.assignedBadgeIds.includes(badge.id);
                      const isRegistered = conn.taughtBadges.includes(badge.id);
                      const isBusy = assigningConnId === conn.id;
                      return (
                        <div
                          key={conn.id}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 bg-white ${
                            isLinked ? 'border-emerald-500 ring-1 ring-emerald-500/30' : 'border-slate-200'
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-slate-900">
                                {conn.counselorName}
                              </span>
                              {isRegistered && (
                                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                  Registered for {badge.name}
                                </span>
                              )}
                            </div>
                            {conn.counselorMemberId && (
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                Member ID #{conn.counselorMemberId}
                              </div>
                            )}
                          </div>
                          {isLinked ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleUnlinkConnectedCounselor(conn)}
                              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 disabled:opacity-50"
                            >
                              {isBusy ? 'Updating...' : 'Linked ✓ (Unlink)'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAssignConnectedCounselor(conn)}
                              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                            >
                              {isBusy ? 'Assigning...' : 'Assign to This Badge'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 2. Request a New Counselor inline OR manual fallback */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setReqError(null);
                    setShowInlineRequestForm((v) => !v);
                    setShowManualCounselorForm(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {showInlineRequestForm ? 'Hide Request Form' : 'Request a New Counselor'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowManualCounselorForm((v) => !v);
                    setShowInlineRequestForm(false);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  {showManualCounselorForm ? 'Hide Manual Entry' : 'Enter Contact Info Manually'}
                </button>
              </div>

              {showInlineRequestForm && (
                <form
                  onSubmit={handleInlineRequestCounselor}
                  className="rounded-xl border border-emerald-200 bg-white p-3.5 space-y-2.5"
                >
                  <div className="text-xs font-bold text-slate-900">
                    Request a Merit Badge Counselor for {badge.name}
                  </div>
                  {reqError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      {reqError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      placeholder="Counselor full name *"
                      value={reqCounselorName}
                      onChange={(e) => setReqCounselorName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Member ID or Email *"
                      value={reqCounselorIdentifier}
                      onChange={(e) => setReqCounselorIdentifier(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={reqSubmitting}
                    className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    {reqSubmitting ? 'Sending Request...' : 'Send Counselor Request'}
                  </button>
                </form>
              )}

              {showManualCounselorForm && (
                <form
                  onSubmit={handleSaveCounselor}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5"
                >
                  <div className="text-xs font-bold text-slate-900">
                    Manual Counselor Contact Info (Optional)
                  </div>
                  <input
                    type="text"
                    placeholder="Counselor full name"
                    value={cName}
                    onChange={(e) => setCName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="email"
                      placeholder="Counselor email (optional)"
                      value={cEmail}
                      onChange={(e) => setCEmail(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                    <input
                      type="tel"
                      placeholder="Counselor phone (optional)"
                      value={cPhone}
                      onChange={(e) => setCPhone(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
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
            </div>
          )}
        </div>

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
        {visibleRequirements.map(({ req, idx, state }) => {
          const review = responses[req.id]?.counselorReview;
          return (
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      Requirement {req.number}
                    </span>
                    {review?.status === 'signed_off' && (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        Signed Off
                      </span>
                    )}
                    {review?.status === 'needs_revision' && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        Needs Revision
                      </span>
                    )}
                    {review?.status === 'resubmitted' && (
                      <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                        Resubmitted
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 shrink-0">
                    {state === 'completed'
                      ? 'Complete'
                      : state === 'in_progress'
                      ? 'In progress'
                      : 'Not started'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-700 leading-relaxed">{req.officialText}</p>
                {review?.notes && (
                  <p className="mt-1.5 rounded-lg bg-sky-50 px-2.5 py-1.5 text-[11px] text-sky-900">
                    <span className="font-semibold">Counselor note: </span>
                    {review.notes}
                  </p>
                )}
              </div>
            </button>
          );
        })}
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
                'This removes the counselor assignment from this workbook without deleting your saved requirement responses.'}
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

      <WorkbookRevisionHistory
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        revisions={revisions}
        canRestore
        onRestore={handleRestoreRevision}
      />

    </div>
  );
}
