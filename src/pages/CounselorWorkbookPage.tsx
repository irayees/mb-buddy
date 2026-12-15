import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Circle,
  CircleDot,
  History,
  Lock,
  MessageSquare,
  Save,
  ShieldCheck,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { BADGE_CATALOG } from '../data/badges';
import { db } from '../firebase/config';
import { useAuth } from '../hooks/useAuth';
import { useProfile } from '../hooks/useProfile';
import {
  ensureCounselorAccessGrant,
  getDeterministicConnectionId,
  isActiveConnectionStatus,
} from '../services/counselorService';
import { subscribeToEnrollmentResponses } from '../services/responseService';
import {
  recordWorkbookRevision,
  subscribeToWorkbookRevisions,
} from '../services/revisionService';
import {
  BadgeEnrollment,
  CounselorReviewStatus,
  RequirementDefinition,
  RequirementResponseDoc,
  StructuredResponseValue,
  WorkbookRevisionEntry,
} from '../types/badge';
import { CounselorConnection, ScoutProfile } from '../types/user';
import {
  calculateEnrollmentProgress,
  formatFirestoreTimestamp,
  getRequirementState,
} from '../utils/progress';
import { BadgeArtwork } from '../components/BadgeArtwork';
import { WorkbookRevisionHistory } from '../components/WorkbookRevisionHistory';
import { sanitizeHttpsUrl } from '../utils/urlSanitizer';
import { normalizeBadgeId } from '../utils/badgeMatching';

export const UNASSIGNED_BADGE_BLOCK_MESSAGE =
  'This merit badge is not linked to your Counselor connection. Ask the Scout to assign you to this merit badge from their workbook or Counselor tab.';

export function getAuthorizedBadgeIdsForCounselor(
  connections: Array<{
    counselorUid?: string;
    status?: string;
    badgeId?: string;
    badgeName?: string;
    badgeIds?: string[];
    badgeNames?: string[];
    assignedBadgeIds?: string[];
    assignedBadgeNames?: string[];
  }>,
  badgeDocs: Array<{ id: string; badgeId?: string; badgeName?: string; counselorUid?: string }>,
  counselorUid: string
): Set<string> {
  const authorized = new Set<string>();
  const addNormalized = (raw?: string | null) => {
    const norm = normalizeBadgeId(raw);
    if (norm) authorized.add(norm);
  };
  for (const conn of connections) {
    if (conn.counselorUid !== counselorUid) continue;
    if (!isActiveConnectionStatus(conn.status)) continue;
    if (Array.isArray(conn.assignedBadgeIds)) conn.assignedBadgeIds.forEach(addNormalized);
    if (Array.isArray(conn.badgeIds)) conn.badgeIds.forEach(addNormalized);
    if (Array.isArray(conn.assignedBadgeNames)) conn.assignedBadgeNames.forEach(addNormalized);
    if (Array.isArray(conn.badgeNames)) conn.badgeNames.forEach(addNormalized);
    addNormalized(conn.badgeId);
    addNormalized(conn.badgeName);
  }
  for (const bDoc of badgeDocs) {
    if (bDoc.counselorUid === counselorUid) {
      addNormalized(bDoc.badgeId || bDoc.id);
      addNormalized(bDoc.badgeName);
    }
  }
  return authorized;
}

function renderStructuredValue(val?: StructuredResponseValue, depth = 0): React.ReactNode {
  if (!val) {
    return <span className="italic text-slate-400">No response entered yet.</span>;
  }

  const hasContent =
    (typeof val.text === 'string' && val.text.trim().length > 0) ||
    (val.numberValue !== null && val.numberValue !== undefined) ||
    Boolean(val.dateValue) ||
    Boolean(val.acknowledged) ||
    (Array.isArray(val.tableRows) && val.tableRows.length > 0) ||
    (Array.isArray(val.budgetEntries) && val.budgetEntries.length > 0) ||
    (Array.isArray(val.attachments) && val.attachments.length > 0) ||
    (val.parts && Object.keys(val.parts).length > 0);

  if (!hasContent) {
    return <span className="italic text-slate-400">No response entered yet.</span>;
  }

  return (
    <div className="space-y-2.5 text-xs text-slate-800">
      {val.text && val.text.trim() && (
        <p className="whitespace-pre-wrap leading-relaxed rounded-lg bg-white border border-slate-200/80 p-3">
          {val.text}
        </p>
      )}

      {(val.numberValue !== null && val.numberValue !== undefined) && (
        <div className="inline-block rounded-lg bg-slate-100 px-2.5 py-1 font-semibold">
          Value: {val.numberValue}
        </div>
      )}

      {val.dateValue && (
        <div className="inline-block rounded-lg bg-slate-100 px-2.5 py-1 font-semibold ml-1">
          Date: {val.dateValue}
        </div>
      )}

      {val.acknowledged && (
        <div className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
          <CheckCircle2 className="h-3 w-3" /> Scout marked as completed / discussed
        </div>
      )}

      {Array.isArray(val.tableRows) && val.tableRows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50">
              <tr>
                {Object.keys(val.tableRows[0].values || {}).map((col) => (
                  <th
                    key={col}
                    className="px-3 py-2 text-left font-semibold text-slate-600 capitalize"
                  >
                    {col.replace(/[-_]/g, ' ')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {val.tableRows.map((row) => (
                <tr key={row.id}>
                  {Object.values(row.values || {}).map((cell, idx) => (
                    <td key={idx} className="px-3 py-1.5 text-slate-800 whitespace-pre-wrap">
                      {String(cell ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {Array.isArray(val.budgetEntries) && val.budgetEntries.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-3 py-1.5 text-left font-semibold text-slate-600">Date</th>
                <th className="px-3 py-1.5 text-left font-semibold text-slate-600">Category</th>
                <th className="px-3 py-1.5 text-right font-semibold text-slate-600">Planned</th>
                <th className="px-3 py-1.5 text-right font-semibold text-slate-600">Actual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {val.budgetEntries.map((entry) => (
                <tr key={entry.id}>
                  <td className="px-3 py-1.5">{entry.date}</td>
                  <td className="px-3 py-1.5">{entry.category}{entry.description ? ` — ${entry.description}` : ''}</td>
                  <td className="px-3 py-1.5 text-right font-mono">${Number(entry.plannedAmount || 0).toFixed(2)}</td>
                  <td className="px-3 py-1.5 text-right font-mono">${Number(entry.actualAmount || 0).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {Array.isArray(val.attachments) && val.attachments.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {val.attachments.map((att) => {
            const safeUrl = sanitizeHttpsUrl(att.downloadUrl);
            if (!safeUrl) {
              return (
                <span
                  key={att.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-500"
                >
                  Attachment: {att.filename} (unsafe URL blocked)
                </span>
              );
            }
            return (
              <a
                key={att.id}
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
              >
                Attachment: {att.filename}
              </a>
            );
          })}
        </div>
      )}

      {val.parts && Object.keys(val.parts).length > 0 && depth < 3 && (
        <div className="space-y-2 border-l-2 border-slate-200 pl-3">
          {Object.entries(val.parts).map(([partKey, partVal]) => (
            <div key={partKey} className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Part {partKey}
              </div>
              {renderStructuredValue(partVal, depth + 1)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function reviewStatusLabel(status: CounselorReviewStatus): string {
  if (status === 'signed_off') return 'Signed Off';
  if (status === 'needs_revision') return 'Needs Revision';
  if (status === 'resubmitted') return 'Resubmitted by Scout';
  return 'Not Reviewed';
}

export function CounselorWorkbookPage() {
  const { scoutUid, badgeId } = useParams<{ scoutUid: string; badgeId?: string }>();
  const { user } = useAuth();
  const { profile: myProfile } = useProfile();
  const navigate = useNavigate();

  const [connection, setConnection] = useState<CounselorConnection | null>(null);
  const [scoutProfile, setScoutProfile] = useState<Partial<ScoutProfile> | null>(null);
  const [enrollments, setEnrollments] = useState<BadgeEnrollment[]>([]);
  const [selectedBadgeId, setSelectedBadgeId] = useState<string>(badgeId || '');
  const [responses, setResponses] = useState<Record<string, RequirementResponseDoc>>({});
  const [revisions, setRevisions] = useState<WorkbookRevisionEntry[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unassignedBlocked, setUnassignedBlocked] = useState(false);

  // Per-requirement draft review states
  const [draftStatus, setDraftStatus] = useState<Record<string, CounselorReviewStatus>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [savingReqId, setSavingReqId] = useState<string | null>(null);
  const [savedToastReqId, setSavedToastReqId] = useState<string | null>(null);

  const counselorName = useMemo(() => {
    return (
      [myProfile?.firstName, myProfile?.lastName].filter(Boolean).join(' ').trim() ||
      user?.displayName ||
      user?.email ||
      'Merit Badge Counselor'
    );
  }, [myProfile?.firstName, myProfile?.lastName, user?.displayName, user?.email]);

  // 1. Load active connection, ensure access grant, load Scout profile & strictly scoped enrollments
  useEffect(() => {
    if (!user?.uid || !scoutUid) return;
    let active = true;

    (async () => {
      setLoading(true);
      setError(null);
      setUnassignedBlocked(false);
      try {
        const myEmailLower = (user.email || '').trim().toLowerCase();
        const candidates: CounselorConnection[] = [];

        // Rule-compliant query 1: primary Counselor connection (counselorUid == currentUid && scoutUid == scoutUid)
        try {
          const qCounselor = query(
            collection(db, 'counselorConnections'),
            where('counselorUid', '==', user.uid),
            where('scoutUid', '==', scoutUid)
          );
          const snap = await getDocs(qCounselor);
          snap.forEach((d) => {
            candidates.push({
              id: d.id,
              ...(d.data() as Omit<CounselorConnection, 'id'>),
            });
          });
        } catch {
          // Continue to deterministic / co-adult fallbacks
        }

        // Rule-compliant lookup 2: deterministic doc ID counselorConnections/{counselorUid}_{scoutUid}
        if (candidates.length === 0) {
          try {
            const detId = getDeterministicConnectionId(user.uid, scoutUid);
            const detSnap = await getDoc(doc(db, 'counselorConnections', detId));
            if (detSnap.exists()) {
              candidates.push({
                id: detSnap.id,
                ...(detSnap.data() as Omit<CounselorConnection, 'id'>),
              });
            }
          } catch {
            // Continue to co-adult fallbacks
          }
        }

        // Rule-compliant query 3: Two-Deep co-adult by UID
        if (candidates.length === 0) {
          try {
            const qCoUid = query(
              collection(db, 'counselorConnections'),
              where('coAdultUids', 'array-contains', user.uid)
            );
            const snap = await getDocs(qCoUid);
            snap.forEach((d) => {
              const data = d.data() as Omit<CounselorConnection, 'id'>;
              if (data.scoutUid === scoutUid) {
                candidates.push({ id: d.id, ...data });
              }
            });
          } catch {
            // Continue to email fallback
          }
        }

        // Rule-compliant query 4: Two-Deep co-adult by email
        if (candidates.length === 0 && myEmailLower) {
          try {
            const qCoEmail = query(
              collection(db, 'counselorConnections'),
              where('coAdultEmails', 'array-contains', myEmailLower)
            );
            const snap = await getDocs(qCoEmail);
            snap.forEach((d) => {
              const data = d.data() as Omit<CounselorConnection, 'id'>;
              if (data.scoutUid === scoutUid) {
                candidates.push({ id: d.id, ...data });
              }
            });
          } catch {
            // Ignore
          }
        }

        const activeConnections = candidates.filter((c) => isActiveConnectionStatus(c.status));
        const matchedConn = activeConnections[0];

        if (!matchedConn) {
          if (active) {
            setError('You do not have an active connection with this Scout.');
            setLoading(false);
          }
          return;
        }

        const connObj: CounselorConnection = matchedConn;
        if (active) setConnection(connObj);

        const isCounselorViewer = connObj.counselorUid === user.uid;

        // Ensure deterministic access grant & mirror doc exist before reading Scout subcollections
        if (isCounselorViewer) {
          await ensureCounselorAccessGrant(connObj);
        }

        // Load Scout profile (non-fatal if restricted)
        try {
          const sSnap = await getDoc(doc(db, 'users', scoutUid));
          if (active && sSnap.exists()) {
            setScoutProfile(sSnap.data() as Partial<ScoutProfile>);
          }
        } catch (profileErr) {
          console.warn('Could not read Scout profile doc; falling back to connection metadata.', profileErr);
        }

        // Load badge linkage docs (users/{scoutUid}/badges) to determine explicit counselor badge assignments
        let badgeDocsList: Array<{
          id: string;
          badgeId?: string;
          counselorUid?: string;
          counselorName?: string;
          requirementVersion?: string;
          status?: string;
          startedAt?: unknown;
          createdAt?: unknown;
          updatedAt?: unknown;
        }> = [];
        try {
          const badgesSnap = await getDocs(collection(db, 'users', scoutUid, 'badges'));
          badgeDocsList = badgesSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as any),
          }));
        } catch {
          // Non-blocking fallback
        }

        const authorizedBadgeIds = isCounselorViewer
          ? getAuthorizedBadgeIdsForCounselor(activeConnections, badgeDocsList, user.uid)
          : null;
        const normalizedRouteBadgeId = normalizeBadgeId(badgeId);

        // Enforce strict badge-level scoping for Merit Badge Counselors
        if (isCounselorViewer) {
          if (
            !authorizedBadgeIds ||
            authorizedBadgeIds.size === 0 ||
            (normalizedRouteBadgeId && !authorizedBadgeIds.has(normalizedRouteBadgeId))
          ) {
            if (active) {
              setEnrollments([]);
              setUnassignedBlocked(true);
              setLoading(false);
            }
            return;
          }
        }

        // Load Scout enrollments (with fallback to users/{scoutUid}/badges)
        let enrList: BadgeEnrollment[] = [];
        let enrollmentsLoadError: unknown = null;
        try {
          const enrSnap = await getDocs(collection(db, 'users', scoutUid, 'enrollments'));
          enrList = enrSnap.docs.map((d) => {
            const raw = d.data() as Omit<BadgeEnrollment, 'id'> & { slug?: string; name?: string; title?: string };
            const normalizedId = normalizeBadgeId(raw.badgeId || raw.slug || raw.name || raw.title || d.id);
            return {
              ...raw,
              id: d.id,
              badgeId: normalizedId || raw.badgeId,
            };
          });
        } catch (enrErr) {
          console.warn('Could not load enrollments subcollection:', enrErr);
          enrollmentsLoadError = enrErr;
        }

        if (enrList.length === 0 && badgeDocsList.length > 0) {
          enrList = badgeDocsList
            .map((data) => {
              const bId = normalizeBadgeId(data.badgeId || data.id);
              const catalogBadge = BADGE_CATALOG[bId];
              if (!catalogBadge) return null;
              return {
                id: data.id,
                badgeId: bId,
                requirementVersion: data.requirementVersion || catalogBadge.activeVersion,
                counselor: {
                  hasCounselor: Boolean(data.counselorUid || data.counselorName),
                  name: data.counselorName || '',
                },
                status: data.status === 'workbook_complete' ? 'workbook_complete' : 'active',
                startedAt: data.startedAt || data.createdAt || null,
                updatedAt: data.updatedAt || null,
              } as BadgeEnrollment;
            })
            .filter((item): item is BadgeEnrollment => item !== null);
        }

        // Surface actual Firestore permission/read errors instead of falsely showing "No Merit Badge Workbooks Started Yet"
        if (enrList.length === 0 && enrollmentsLoadError) {
          if (active) {
            setError(
              'Unable to read this Scout’s merit badge workbooks due to a permissions or network error. Please refresh or verify your Firestore rules are deployed.'
            );
            setLoading(false);
          }
          return;
        }

        // Filter enrollments strictly to assigned badges for Counselors
        if (isCounselorViewer && authorizedBadgeIds) {
          enrList = enrList.filter((e) => authorizedBadgeIds.has(normalizeBadgeId(e.badgeId)));
        }

        enrList.sort((a, b) => {
          const nameA = BADGE_CATALOG[a.badgeId]?.name || a.badgeId;
          const nameB = BADGE_CATALOG[b.badgeId]?.name || b.badgeId;
          return nameA.localeCompare(nameB);
        });

        if (active) {
          setEnrollments(enrList);
          if (normalizedRouteBadgeId && enrList.some((e) => normalizeBadgeId(e.badgeId) === normalizedRouteBadgeId)) {
            setSelectedBadgeId(normalizedRouteBadgeId);
          } else {
            const preferred = enrList[0];
            setSelectedBadgeId(preferred ? preferred.badgeId : normalizedRouteBadgeId || '');
          }
        }
      } catch (err: any) {
        console.error('Failed to load Scout workbook:', err);
        if (active) {
          setError(
            'Unable to load this Scout’s workbook right now. Please refresh or verify your connection.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [user?.uid, user?.email, scoutUid, badgeId]);

  const activeEnrollment = useMemo(
    () => enrollments.find((e) => e.badgeId === selectedBadgeId) || enrollments[0] || null,
    [enrollments, selectedBadgeId]
  );

  // 2. Subscribe to responses and revision history for the active enrollment
  useEffect(() => {
    if (!scoutUid || !activeEnrollment?.id) {
      setResponses({});
      setRevisions([]);
      return;
    }

    const unsubResp = subscribeToEnrollmentResponses(
      scoutUid,
      activeEnrollment.id,
      (nextMap) => {
        setResponses(nextMap);
        setDraftStatus((prev) => {
          const next = { ...prev };
          for (const [reqId, rDoc] of Object.entries(nextMap)) {
            if (next[reqId] === undefined) {
              next[reqId] = rDoc.counselorReview?.status || 'not_reviewed';
            }
          }
          return next;
        });
        setDraftNotes((prev) => {
          const next = { ...prev };
          for (const [reqId, rDoc] of Object.entries(nextMap)) {
            if (next[reqId] === undefined) {
              next[reqId] = rDoc.counselorReview?.notes || '';
            }
          }
          return next;
        });
      },
      () => {}
    );

    const unsubRev = subscribeToWorkbookRevisions(
      scoutUid,
      activeEnrollment.id,
      (entries) => setRevisions(entries),
      () => {}
    );

    return () => {
      unsubResp();
      unsubRev();
    };
  }, [scoutUid, activeEnrollment?.id]);

  // Keep connection synced in real time (e.g. if Two-Deep adult is added)
  useEffect(() => {
    if (!connection?.id) return;
    const unsub = onSnapshot(doc(db, 'counselorConnections', connection.id), (snap) => {
      if (snap.exists()) {
        setConnection({
          id: snap.id,
          ...(snap.data() as Omit<CounselorConnection, 'id'>),
        });
      }
    });
    return () => unsub();
  }, [connection?.id]);

  const isPrimaryCounselor = Boolean(connection && user && connection.counselorUid === user.uid);
  const isTwoDeepReady = Boolean(
    connection &&
      (connection.twoDeepVerified || (connection.coAdults && connection.coAdults.length > 0))
  );

  const badge = activeEnrollment ? BADGE_CATALOG[activeEnrollment.badgeId] : undefined;
  const version =
    badge && activeEnrollment ? badge.versions[activeEnrollment.requirementVersion] : undefined;
  const requirements: RequirementDefinition[] = version?.requirements ?? [];

  const progress = useMemo(
    () => calculateEnrollmentProgress(requirements, responses),
    [requirements, responses]
  );

  const signedOffCount = useMemo(
    () =>
      requirements.filter((r) => responses[r.id]?.counselorReview?.status === 'signed_off').length,
    [requirements, responses]
  );

  const scoutDisplayName = useMemo(() => {
    const fromProfile = [scoutProfile?.firstName, scoutProfile?.lastName].filter(Boolean).join(' ').trim();
    return fromProfile || connection?.scoutName || 'Scout';
  }, [scoutProfile?.firstName, scoutProfile?.lastName, connection?.scoutName]);

  const linkedBadgeIds = useMemo(() => {
    const ids = new Set<string>();
    const raw = connection as any;
    if (Array.isArray(raw?.assignedBadgeIds)) raw.assignedBadgeIds.forEach((id: string) => ids.add(id));
    if (Array.isArray(raw?.badgeIds)) raw.badgeIds.forEach((id: string) => ids.add(id));
    return ids;
  }, [connection]);

  async function handleSaveReview(req: RequirementDefinition) {
    if (!user || !scoutUid || !activeEnrollment || !isPrimaryCounselor) return;
    const prevReview = responses[req.id]?.counselorReview;
    const nextStatus: CounselorReviewStatus = draftStatus[req.id] || prevReview?.status || 'not_reviewed';
    const nextNote = isTwoDeepReady ? (draftNotes[req.id] ?? prevReview?.notes ?? '').trim() : (prevReview?.notes || '');

    setSavingReqId(req.id);
    try {
      const respRef = doc(
        db,
        'users',
        scoutUid,
        'enrollments',
        activeEnrollment.id,
        'responses',
        req.id
      );

      await setDoc(
        respRef,
        {
          requirementId: req.id,
          counselorReview: {
            status: nextStatus,
            notes: nextNote,
            updatedByUid: user.uid,
            updatedByName: counselorName,
            updatedAt: new Date().toISOString(),
          },
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      const prevSummary = [
        `Status: ${reviewStatusLabel(prevReview?.status || 'not_reviewed')}`,
        prevReview?.notes ? `Note: ${prevReview.notes}` : '',
      ]
        .filter(Boolean)
        .join(' • ');
      const nextSummary = [
        `Status: ${reviewStatusLabel(nextStatus)}`,
        nextNote ? `Note: ${nextNote}` : '',
      ]
        .filter(Boolean)
        .join(' • ');

      if (prevSummary !== nextSummary) {
        const action =
          nextStatus === 'signed_off' && prevReview?.status !== 'signed_off'
            ? 'Counselor signed off requirement'
            : nextStatus === 'needs_revision' && prevReview?.status !== 'needs_revision'
            ? 'Counselor requested revision'
            : 'Counselor updated review';

        await recordWorkbookRevision({
          scoutUid,
          enrollmentId: activeEnrollment.id,
          requirementId: req.id,
          requirementNumber: req.number,
          actorUid: user.uid,
          actorName: counselorName,
          actorRole: 'counselor',
          action,
          previousValue: prevSummary,
          newValue: nextSummary,
        }).catch(() => {});

        if (badge && (nextStatus === 'signed_off' || nextStatus === 'needs_revision')) {
          await addDoc(collection(db, 'notifications'), {
            recipientUid: scoutUid,
            type: 'counselor_review',
            title:
              nextStatus === 'signed_off'
                ? `${badge.name} Req ${req.number} Signed Off`
                : `${badge.name} Req ${req.number} Needs Revision`,
            message: `${counselorName} marked Requirement ${req.number} of ${badge.name} as ${reviewStatusLabel(nextStatus)}${nextNote ? `: "${nextNote}"` : '.'}`,
            badgeId: badge.id,
            badgeName: badge.name,
            scoutUid,
            counselorUid: user.uid,
            targetUrl: `/badges/${badge.id}`,
            read: false,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      }

      setSavedToastReqId(req.id);
      window.setTimeout(() => {
        setSavedToastReqId((curr) => (curr === req.id ? null : curr));
      }, 2200);
    } finally {
      setSavingReqId(null);
    }
  }

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Loading Scout workbook…
      </div>
    );
  }

  if (error || !connection) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3">
        <p className="text-sm font-semibold text-rose-800">{error || 'Workbook unavailable.'}</p>
        <Link
          to="/counselor"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Counselor Dashboard
        </Link>
      </div>
    );
  }

  if (unassignedBlocked) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center space-y-3">
        <Lock className="mx-auto h-8 w-8 text-amber-600" />
        <h2 className="text-base font-bold text-amber-950">Merit Badge Not Linked</h2>
        <p className="text-sm text-amber-900">{UNASSIGNED_BADGE_BLOCK_MESSAGE}</p>
        <Link
          to="/counselor"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Counselor Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      {/* Top Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/counselor"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back to My Scouts
        </Link>

        {activeEnrollment && badge && (
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <History className="h-3.5 w-3.5 text-emerald-700" />
            Revision History{revisions.length > 0 ? ` (${revisions.length})` : ''}
          </button>
        )}
      </div>

      {/* Scout Header & Two-Deep Status */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">{scoutDisplayName}</h1>
              {connection.scoutMemberId && (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
                  ID #{connection.scoutMemberId}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {scoutProfile?.troopNumber ? `Troop ${scoutProfile.troopNumber}` : 'Scouting America Scout'}
              {scoutProfile?.council ? ` • ${scoutProfile.council}` : ''}
            </p>
          </div>

          {isTwoDeepReady ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Two-Deep Active • Notes &amp; Feedback Unlocked
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-800">
              <Lock className="h-3.5 w-3.5 text-amber-600" />
              Two-Deep Required for Notes
            </span>
          )}
        </div>

        {!isTwoDeepReady && isPrimaryCounselor && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
            <Lock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Two-Deep Leadership Lock: </span>
              You can view {scoutDisplayName}&apos;s workbook and update sign-off status, but{' '}
              <span className="font-semibold">leaving Counselor notes or comments is locked</span> until you copy a Parent/Guardian or Unit Leader on the{' '}
              <Link to="/counselor" className="underline font-semibold">
                Counselor Dashboard
              </Link>
              .
            </div>
          </div>
        )}

        {/* Badge Switcher */}
        {enrollments.length > 0 && (
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {isPrimaryCounselor ? 'Assigned Merit Badges' : 'Started Merit Badges'} ({enrollments.length})
            </div>
            <div className="flex flex-wrap gap-2">
              {enrollments.map((enr) => {
                const bDef = BADGE_CATALOG[enr.badgeId];
                const isSelected = activeEnrollment?.id === enr.id;
                const isLinked = linkedBadgeIds.has(enr.badgeId);
                return (
                  <button
                    key={enr.id}
                    type="button"
                    onClick={() => {
                      setSelectedBadgeId(enr.badgeId);
                      navigate(`/counselor/scout/${scoutUid}/badge/${enr.badgeId}`, {
                        replace: true,
                      });
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      isSelected
                        ? 'bg-emerald-700 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:border-emerald-400 hover:bg-emerald-50'
                    }`}
                  >
                    <Award className="h-3.5 w-3.5" />
                    <span>{bDef?.name || enr.badgeId}</span>
                    {isLinked && !isSelected && (
                      <span className="rounded-full bg-emerald-100 px-1.5 py-0.2 text-[10px] text-emerald-800">
                        Linked
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Active Workbook Content */}
      {!activeEnrollment || !badge || !version ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
          <Award className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="text-sm font-bold text-slate-900">No Merit Badge Workbooks Started Yet</h2>
          <p className="text-xs text-slate-500">
            Once {scoutDisplayName} starts a merit badge workbook, their requirements and responses will appear here for review.
          </p>
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center gap-4">
            <BadgeArtwork
              src={badge.imageUrl}
              alt={badge.name}
              size="lg"
              isEagleRequired={badge.isEagleRequired}
            />
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">{badge.name}</h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                  Version {activeEnrollment.requirementVersion}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                Scout Progress: <span className="font-semibold">{progress.completed} / {progress.total}</span> ({progress.percentage}%) • Counselor Signed Off:{' '}
                <span className="font-semibold text-emerald-700">
                  {signedOffCount} / {requirements.length}
                </span>
                {formatFirestoreTimestamp(activeEnrollment.updatedAt)
                  ? ` • Updated ${formatFirestoreTimestamp(activeEnrollment.updatedAt)}`
                  : ''}
              </p>
              <div className="mt-2 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${progress.percentage}%` }}
                />
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {requirements.map((req) => {
              const respDoc = responses[req.id];
              const reqState = getRequirementState(req, respDoc);
              const savedReview = respDoc?.counselorReview;
              const currentStatus: CounselorReviewStatus =
                draftStatus[req.id] ?? savedReview?.status ?? 'not_reviewed';
              const currentNote = draftNotes[req.id] ?? savedReview?.notes ?? '';
              const isSaving = savingReqId === req.id;
              const justSaved = savedToastReqId === req.id;

              return (
                <div
                  key={req.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 shrink-0">
                        {reqState === 'completed' ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                        ) : reqState === 'in_progress' ? (
                          <CircleDot className="h-5 w-5 text-amber-500" />
                        ) : (
                          <Circle className="h-5 w-5 text-slate-300" />
                        )}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900">
                            Requirement {req.number}
                          </h3>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            Scout:{' '}
                            {reqState === 'completed'
                              ? 'Completed'
                              : reqState === 'in_progress'
                              ? 'In Progress'
                              : 'Not Started'}
                          </span>
                          {savedReview?.status === 'signed_off' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              <CheckCircle2 className="h-3 w-3" /> Signed Off
                            </span>
                          )}
                          {savedReview?.status === 'needs_revision' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              <AlertTriangle className="h-3 w-3" /> Needs Revision
                            </span>
                          )}
                          {savedReview?.status === 'resubmitted' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                              <CircleDot className="h-3 w-3" /> Resubmitted by Scout
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                          {req.officialText}
                        </p>
                      </div>
                    </div>
                  </div>

                  {savedReview?.status === 'resubmitted' && (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-xs text-indigo-950">
                      <span className="font-bold">Updated by Scout: </span>
                      {scoutDisplayName} revised and resubmitted this requirement for your review. Review the updated answer below and mark it{' '}
                      <span className="font-semibold">Signed Off</span> or{' '}
                      <span className="font-semibold">Needs Revision</span>.
                    </div>
                  )}

                  {/* Scout's Structured Response */}
                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Scout&apos;s Workbook Response
                    </div>
                    {renderStructuredValue(respDoc?.responseData)}
                  </div>

                  {/* Counselor Sign-Off & Feedback Controls */}
                  {isPrimaryCounselor && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-800">
                          Counselor Review &amp; Sign-Off
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {(
                            [
                              { id: 'not_reviewed', label: 'Not Reviewed' },
                              { id: 'needs_revision', label: 'Needs Revision' },
                              { id: 'signed_off', label: 'Signed Off' },
                            ] as { id: CounselorReviewStatus; label: string }[]
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setDraftStatus((prev) => ({ ...prev, [req.id]: opt.id }))
                              }
                              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                                currentStatus === opt.id
                                  ? opt.id === 'signed_off'
                                    ? 'bg-emerald-700 text-white'
                                    : opt.id === 'needs_revision'
                                    ? 'bg-amber-600 text-white'
                                    : 'bg-slate-700 text-white'
                                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                          <MessageSquare className="h-3.5 w-3.5 text-emerald-700" />
                          <span>Counselor Feedback / Notes</span>
                          {!isTwoDeepReady && (
                            <span className="ml-1 inline-flex items-center gap-1 text-amber-700 font-semibold">
                              <Lock className="h-3 w-3" /> (Locked until 2nd adult is copied)
                            </span>
                          )}
                        </label>
                        <textarea
                          rows={2}
                          disabled={!isTwoDeepReady}
                          value={currentNote}
                          onChange={(e) =>
                            setDraftNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                          }
                          placeholder={
                            isTwoDeepReady
                              ? 'Add encouragement, feedback, or follow-up questions for the Scout...'
                              : 'Copy a Parent/Guardian or Unit Leader onto this Scout’s thread to unlock Counselor notes.'
                          }
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[11px] text-slate-500">
                          {justSaved && (
                            <span className="font-semibold text-emerald-700">
                              Saved review ✓
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void handleSaveReview(req)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>{isSaving ? 'Saving...' : 'Save Review'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      <WorkbookRevisionHistory
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        revisions={revisions}
      />
    </div>
  );
}

export default CounselorWorkbookPage;
