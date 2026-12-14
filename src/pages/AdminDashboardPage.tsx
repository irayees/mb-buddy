import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  addDoc,
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  EyeOff,
  FileSpreadsheet,
  History,
  Layers,
  Link2,
  Link2Off,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { auth, db } from '../firebase/config';
import { useIsAdmin } from '../hooks/useIsAdmin';
import { BADGE_CATALOG } from '../data/badges';
import { BadgeArtwork } from '../components/BadgeArtwork';
import { CouncilAutocomplete } from '../components/CouncilAutocomplete';
import { formatFirestoreTimestamp } from '../utils/progress';

export interface AdminUserRow {
  uid: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  role: 'scout' | 'counselor' | 'parent' | 'other' | 'admin';
  memberId: string;
  troopNumber: string;
  council: string;
  disabled: boolean;
  isHiddenAdmin: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminEnrollmentRow {
  id: string;
  uid: string;
  badgeId: string;
  requirementVersion: string;
  status: string;
  shareEnabled: boolean;
  shareId: string;
  updatedAt: string;
}

export interface AdminConnectionRow {
  id: string;
  scoutUid: string;
  scoutName: string;
  counselorUid: string;
  counselorName: string;
  counselorEmail: string;
  status: string;
  type?: string;
  badgeIds: string[];
  badgeNames: string[];
  coAdultEmails: string[];
  coAdultUids: string[];
  twoDeepVerified: boolean;
  updatedAt: string;
}

export interface AdminRequestRow {
  id: string;
  type: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  status: string;
  badgeNames: string[];
  createdAt: string;
}

interface AuditLogRow {
  id: string;
  actorEmail: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
}

interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'emerald' | 'amber' | 'rose';
  requireTypedText?: string;
  onConfirm: () => Promise<void>;
}

type AdminTab = 'overview' | 'users' | 'compliance' | 'connections' | 'shares' | 'audit';
export type AdminRoleFilter =
  | 'all'
  | 'scout'
  | 'counselor'
  | 'parent'
  | 'other'
  | 'admin'
  | 'disabled';

export function isConnectionTwoDeepCompliant(conn: {
  twoDeepVerified?: boolean;
  coAdultEmails?: string[];
  coAdultUids?: string[];
}): boolean {
  return Boolean(
    conn.twoDeepVerified ||
      (Array.isArray(conn.coAdultEmails) && conn.coAdultEmails.length > 0) ||
      (Array.isArray(conn.coAdultUids) && conn.coAdultUids.length > 0)
  );
}

export function computeTwoDeepMetrics(connections: AdminConnectionRow[]) {
  const activeScoutCounselor = connections.filter(
    (c) =>
      c.type !== 'parent_link' &&
      Boolean(c.counselorUid) &&
      (c.status === 'active' || c.status === 'connected')
  );
  const compliant = activeScoutCounselor.filter(isConnectionTwoDeepCompliant);
  const nonCompliant = activeScoutCounselor.filter((c) => !isConnectionTwoDeepCompliant(c));
  const rate =
    activeScoutCounselor.length > 0
      ? Math.round((compliant.length / activeScoutCounselor.length) * 100)
      : 100;
  return {
    totalActive: activeScoutCounselor.length,
    compliantCount: compliant.length,
    nonCompliant,
    complianceRate: rate,
  };
}

export function filterAdminUsers(
  users: AdminUserRow[],
  searchQuery: string,
  roleFilter: AdminRoleFilter
): AdminUserRow[] {
  const q = searchQuery.trim().toLowerCase();
  return users.filter((u) => {
    if (roleFilter === 'disabled' && !u.disabled) return false;
    if (roleFilter !== 'all' && roleFilter !== 'disabled' && u.role !== roleFilter) return false;
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.memberId.toLowerCase().includes(q) ||
      u.troopNumber.toLowerCase().includes(q) ||
      u.uid.toLowerCase().includes(q)
    );
  });
}

function roleLabel(role: AdminUserRow['role']): string {
  switch (role) {
    case 'admin':
      return 'Admin';
    case 'counselor':
      return 'Counselor';
    case 'parent':
      return 'Parent';
    case 'other':
      return 'Unit Leader';
    default:
      return 'Scout';
  }
}

export function AdminDashboardPage({ embedded = false }: { embedded?: boolean }) {
  const { user, isAdmin, checking } = useIsAdmin();

  const [email, setEmail] = useState('admin@mb-buddy.web.app');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [enrollments, setEnrollments] = useState<AdminEnrollmentRow[]>([]);
  const [connections, setConnections] = useState<AdminConnectionRow[]>([]);
  const [requests, setRequests] = useState<AdminRequestRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Platform announcement banner state
  const [noticeEnabled, setNoticeEnabled] = useState(false);
  const [noticeLevel, setNoticeLevel] = useState<'info' | 'warning' | 'announcement'>('info');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');

  // Filters & modals
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<AdminRoleFilter>('all');
  const [userPage, setUserPage] = useState(1);
  const USERS_PER_PAGE = 15;
  const [selectedUserUid, setSelectedUserUid] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [troopSearchQuery, setTroopSearchQuery] = useState('');
  const [selectedCouncilFilter, setSelectedCouncilFilter] = useState('ALL');

  // Confirmation modal state
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [typedConfirmInput, setTypedConfirmInput] = useState('');
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Profile edit modal state
  const [editingProfileUser, setEditingProfileUser] = useState<AdminUserRow | null>(null);
  const [editRole, setEditRole] = useState<AdminUserRow['role']>('scout');
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editTroopNumber, setEditTroopNumber] = useState('');
  const [editCouncil, setEditCouncil] = useState('');
  const [editMemberId, setEditMemberId] = useState('');
  const [savingUserProfile, setSavingUserProfile] = useState(false);
  const [editProfileError, setEditProfileError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const writeAuditLog = async (action: string, target: string, details: string) => {
    try {
      await addDoc(collection(db, 'adminAuditLogs'), {
        actorUid: user?.uid || 'unknown',
        actorEmail: user?.email || 'admin@mb-buddy.web.app',
        action,
        target,
        details,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking audit write
    }
  };

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingData(true);
    setDataError(null);
    try {
      const [usersRes, enrRes, connRes, reqRes, configRes, logsRes] = await Promise.allSettled([
        getDocs(collection(db, 'users')),
        getDocs(collectionGroup(db, 'enrollments')),
        getDocs(collection(db, 'counselorConnections')),
        getDocs(collection(db, 'connectionRequests')),
        getDoc(doc(db, 'systemConfig', 'platform')),
        getDocs(query(collection(db, 'adminAuditLogs'), orderBy('createdAt', 'desc'), limit(50))),
      ]);

      const failedCollections: string[] = [];
      const checkResult = <T,>(res: PromiseSettledResult<T>, label: string): T | null => {
        if (res.status === 'fulfilled') return res.value;
        console.error(`Admin panel failed to load [${label}]:`, res.reason);
        failedCollections.push(label);
        return null;
      };

      const usersSnap = checkResult(usersRes, 'users');
      const enrSnap = checkResult(enrRes, 'enrollments');
      const connSnap = checkResult(connRes, 'counselorConnections');
      const reqSnap = checkResult(reqRes, 'connectionRequests');
      const configSnap = checkResult(configRes, 'systemConfig');
      const logsSnap = checkResult(logsRes, 'adminAuditLogs');

      const userRows: AdminUserRow[] = usersSnap
        ? usersSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            const firstName = String(data.firstName || '').trim();
            const lastName = String(data.lastName || '').trim();
            const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();
            const rawRole = String(data.role || (data.isAdmin ? 'admin' : 'scout'));
            const role: AdminUserRow['role'] =
              rawRole === 'admin' ||
              rawRole === 'counselor' ||
              rawRole === 'parent' ||
              rawRole === 'other'
                ? rawRole
                : 'scout';
            return {
              uid: d.id,
              name: fullName || String(data.displayName || data.name || 'Unnamed Account'),
              firstName,
              lastName,
              email: String(data.email || ''),
              role,
              memberId: String(data.memberId || '').trim(),
              troopNumber: String(data.troopNumber || data.troop || data.unit || '').trim(),
              council: String(data.council || '').trim(),
              disabled: Boolean(data.disabled),
              isHiddenAdmin: Boolean(data.isHiddenAdmin),
              createdAt: formatFirestoreTimestamp(data.createdAt),
              updatedAt: formatFirestoreTimestamp(data.updatedAt),
            };
          })
        : [];

      const enrRows: AdminEnrollmentRow[] = enrSnap
        ? enrSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            const parentUid = d.ref.parent.parent?.id || String(data.uid || data.userId || '');
            return {
              id: d.id,
              uid: parentUid,
              badgeId: String(data.badgeId || ''),
              requirementVersion: String(data.requirementVersion || ''),
              status: String(data.status || 'active'),
              shareEnabled: Boolean(data.shareEnabled),
              shareId: String(data.shareId || ''),
              updatedAt: formatFirestoreTimestamp(data.updatedAt),
            };
          })
        : [];

      const connRows: AdminConnectionRow[] = connSnap
        ? connSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            const badgeIds = Array.from(
              new Set([
                ...(Array.isArray(data.assignedBadgeIds) ? (data.assignedBadgeIds as string[]) : []),
                ...(Array.isArray(data.badgeIds) ? (data.badgeIds as string[]) : []),
                ...(typeof data.badgeId === 'string' && data.badgeId ? [data.badgeId] : []),
              ])
            );
            const badgeNames = Array.from(
              new Set([
                ...(Array.isArray(data.assignedBadgeNames)
                  ? (data.assignedBadgeNames as string[])
                  : []),
                ...(Array.isArray(data.badgeNames) ? (data.badgeNames as string[]) : []),
                ...(typeof data.badgeName === 'string' && data.badgeName ? [data.badgeName] : []),
              ])
            );
            return {
              id: d.id,
              scoutUid: String(data.scoutUid || ''),
              scoutName: String(data.scoutName || 'Scout'),
              counselorUid: String(data.counselorUid || ''),
              counselorName: String(data.counselorName || data.parentName || 'Adult'),
              counselorEmail: String(data.counselorEmail || data.parentEmail || ''),
              status: String(data.status || 'pending'),
              type: typeof data.type === 'string' ? data.type : undefined,
              badgeIds,
              badgeNames,
              coAdultEmails: Array.isArray(data.coAdultEmails)
                ? (data.coAdultEmails as string[])
                : [],
              coAdultUids: Array.isArray(data.coAdultUids) ? (data.coAdultUids as string[]) : [],
              twoDeepVerified: Boolean(data.twoDeepVerified),
              updatedAt: formatFirestoreTimestamp(data.updatedAt || data.createdAt),
            };
          })
        : [];

      const reqRows: AdminRequestRow[] = reqSnap
        ? reqSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            const badgeNames = Array.isArray(data.badgeNames)
              ? (data.badgeNames as string[])
              : typeof data.badgeName === 'string' && data.badgeName
              ? [data.badgeName]
              : [];
            return {
              id: d.id,
              type: String(data.type || 'counselor_request'),
              fromUid: String(data.fromUid || ''),
              fromName: String(data.fromName || data.fromEmail || 'Member'),
              toUid: String(data.toUid || ''),
              toName: String(data.toName || data.scoutName || data.counselorName || data.toUid || ''),
              status: String(data.status || 'pending'),
              badgeNames,
              createdAt: formatFirestoreTimestamp(data.createdAt),
            };
          })
        : [];

      setUsers(userRows);
      setEnrollments(enrRows);
      setConnections(connRows);
      setRequests(reqRows);

      if (configSnap && configSnap.exists()) {
        const cfg = configSnap.data() as Record<string, unknown>;
        setNoticeEnabled(Boolean(cfg.enabled));
        const lvl = String(cfg.level || 'info');
        setNoticeLevel(lvl === 'warning' || lvl === 'announcement' ? lvl : 'info');
        setNoticeTitle(String(cfg.title || ''));
        setNoticeMessage(String(cfg.message || ''));
      }

      if (logsSnap) {
        const logRows: AuditLogRow[] = logsSnap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            actorEmail: String(data.actorEmail || data.adminEmail || ''),
            action: String(data.action || ''),
            target: String(data.target || data.targetEmail || data.targetUid || ''),
            details: String(data.details || data.summary || ''),
            createdAt: formatFirestoreTimestamp(data.createdAt),
          };
        });
        setAuditLogs(logRows);
      } else {
        setAuditLogs([]);
      }

      const criticalFailures = failedCollections.filter(
        (c) => c !== 'adminAuditLogs' && c !== 'systemConfig'
      );
      if (criticalFailures.length > 0) {
        setDataError(
          `Partial admin load — could not read: ${criticalFailures.join(', ')}. Ensure Firestore rules are deployed and refresh your session.`
        );
      }
    } catch (err) {
      console.error('Admin data load error:', err);
      setDataError(
        'Unable to load admin records. Ensure Firestore rules are deployed and refresh your session.'
      );
    } finally {
      setLoadingData(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  useEffect(() => {
    setUserPage(1);
  }, [searchQuery, roleFilter]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSigningIn(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const token = await cred.user.getIdTokenResult(true);
      if (token.claims.admin !== true) {
        setAuthError('This account does not have admin permissions.');
      }
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const openConfirmModal = (cfg: ConfirmDialogState) => {
    setTypedConfirmInput('');
    setConfirmDialog(cfg);
  };

  const executeConfirmModal = async () => {
    if (!confirmDialog) return;
    setConfirmBusy(true);
    try {
      await confirmDialog.onConfirm();
      setConfirmDialog(null);
      setTypedConfirmInput('');
    } finally {
      setConfirmBusy(false);
    }
  };

  const enrollmentDocRef = (enr: AdminEnrollmentRow) =>
    doc(db, 'users', enr.uid, 'enrollments', enr.id);

  // --- Computed Metrics ---
  const roleBreakdown = useMemo(() => {
    const counts = { scout: 0, counselor: 0, parent: 0, other: 0, admin: 0 };
    for (const u of users) {
      counts[u.role] = (counts[u.role] || 0) + 1;
    }
    return counts;
  }, [users]);

  const twoDeepMetrics = useMemo(() => computeTwoDeepMetrics(connections), [connections]);
  const pendingRequests = useMemo(
    () => requests.filter((r) => r.status === 'pending'),
    [requests]
  );

  const connectionsCountByUid = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of connections) {
      if (c.status !== 'active' && c.status !== 'connected') continue;
      if (c.scoutUid) map.set(c.scoutUid, (map.get(c.scoutUid) || 0) + 1);
      if (c.counselorUid) map.set(c.counselorUid, (map.get(c.counselorUid) || 0) + 1);
    }
    return map;
  }, [connections]);

  const filteredUsers = useMemo(
    () => filterAdminUsers(users, searchQuery, roleFilter),
    [users, searchQuery, roleFilter]
  );

  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / USERS_PER_PAGE));
  const paginatedUsers = useMemo(() => {
    const start = (userPage - 1) * USERS_PER_PAGE;
    return filteredUsers.slice(start, start + USERS_PER_PAGE);
  }, [filteredUsers, userPage]);

  const badgeStats = useMemo(() => {
    return Object.values(BADGE_CATALOG).map((badge) => {
      const matching = enrollments.filter((e) => e.badgeId === badge.id);
      const completed = matching.filter((e) => e.status === 'workbook_complete').length;
      const shared = matching.filter((e) => e.shareEnabled).length;
      const pct = matching.length > 0 ? Math.round((completed / matching.length) * 100) : 0;
      return { badge, total: matching.length, completed, shared, pct };
    });
  }, [enrollments]);

  const troopCouncilSummary = useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string;
        troopNumber: string;
        council: string;
        userCount: number;
        workbookCount: number;
        scoutNames: string[];
      }
    >();

    for (const u of users) {
      const key = `${u.troopNumber.toLowerCase()}||${u.council.toLowerCase()}`;
      const userWorkbooks = enrollments.filter((e) => e.uid === u.uid).length;
      const existing = groups.get(key);
      if (existing) {
        existing.userCount += 1;
        existing.workbookCount += userWorkbooks;
        existing.scoutNames.push(u.name);
      } else {
        groups.set(key, {
          key,
          troopNumber: u.troopNumber,
          council: u.council,
          userCount: 1,
          workbookCount: userWorkbooks,
          scoutNames: [u.name],
        });
      }
    }

    return Array.from(groups.values()).sort((a, b) => {
      if (Boolean(a.troopNumber) !== Boolean(b.troopNumber)) {
        return a.troopNumber ? -1 : 1;
      }
      if (b.userCount !== a.userCount) return b.userCount - a.userCount;
      return a.troopNumber.localeCompare(b.troopNumber, undefined, { numeric: true });
    });
  }, [users, enrollments]);

  const availableCouncils = useMemo(() => {
    const set = new Set<string>();
    for (const g of troopCouncilSummary) {
      if (g.council) set.add(g.council);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [troopCouncilSummary]);

  const filteredTroopCouncilSummary = useMemo(() => {
    const q = troopSearchQuery.trim().toLowerCase();
    return troopCouncilSummary.filter((g) => {
      if (selectedCouncilFilter !== 'ALL') {
        if (selectedCouncilFilter === 'NONE' && g.council) return false;
        if (selectedCouncilFilter !== 'NONE' && g.council !== selectedCouncilFilter) return false;
      }
      if (!q) return true;
      const troopLabel = g.troopNumber ? `troop ${g.troopNumber}` : 'no troop assigned';
      return (
        troopLabel.includes(q) ||
        g.troopNumber.toLowerCase().includes(q) ||
        g.council.toLowerCase().includes(q) ||
        g.scoutNames.some((n) => n.toLowerCase().includes(q))
      );
    });
  }, [troopCouncilSummary, troopSearchQuery, selectedCouncilFilter]);

  const activeShareRows = useMemo(() => {
    return enrollments
      .filter((e) => e.shareEnabled)
      .map((enr) => {
        const owner = users.find((u) => u.uid === enr.uid);
        return {
          enr,
          ownerName: owner?.name || 'Unknown User',
          ownerUnit: owner?.troopNumber ? `Troop ${owner.troopNumber}` : '—',
          badgeName: BADGE_CATALOG[enr.badgeId]?.name || enr.badgeId,
        };
      });
  }, [enrollments, users]);

  const selectedUser = useMemo(
    () => users.find((u) => u.uid === selectedUserUid) || null,
    [users, selectedUserUid]
  );

  // --- Admin Mutations ---
  const handleToggleUserDisabled = (targetUser: AdminUserRow) => {
    if (targetUser.uid === user?.uid) return;
    const nextDisabled = !targetUser.disabled;
    openConfirmModal({
      title: nextDisabled
        ? `Suspend Account for ${targetUser.name}?`
        : `Reactivate Account for ${targetUser.name}?`,
      description: nextDisabled
        ? 'This immediately blocks the user from accessing Merit Badge Buddy and writing to Firestore until reactivated.'
        : 'Restores full access for this user account.',
      confirmLabel: nextDisabled ? 'Suspend Account' : 'Reactivate Account',
      tone: nextDisabled ? 'rose' : 'emerald',
      onConfirm: async () => {
        await updateDoc(doc(db, 'users', targetUser.uid), {
          disabled: nextDisabled,
          updatedAt: serverTimestamp(),
        });
        await writeAuditLog(
          nextDisabled ? 'SUSPEND_USER' : 'REACTIVATE_USER',
          `${targetUser.name} (${targetUser.email || targetUser.uid})`,
          nextDisabled ? 'Set disabled = true' : 'Set disabled = false'
        );
        await loadAdminData();
        showToast(
          nextDisabled ? `Suspended ${targetUser.name}.` : `Reactivated ${targetUser.name}.`
        );
      },
    });
  };

  const handleQuickRoleChange = (targetUser: AdminUserRow, nextRole: AdminUserRow['role']) => {
    if (nextRole === targetUser.role) return;
    if (targetUser.uid === user?.uid && nextRole !== 'admin') return;
    openConfirmModal({
      title: `Change Role for ${targetUser.name}?`,
      description: `Update ${targetUser.name}'s account role from ${roleLabel(targetUser.role)} to ${roleLabel(nextRole)}.`,
      confirmLabel: 'Confirm Role Change',
      tone: nextRole === 'admin' ? 'amber' : 'emerald',
      requireTypedText: nextRole === 'admin' ? 'PROMOTE' : undefined,
      onConfirm: async () => {
        await updateDoc(doc(db, 'users', targetUser.uid), {
          role: nextRole,
          isAdmin: nextRole === 'admin',
          updatedAt: serverTimestamp(),
        });
        await writeAuditLog(
          'UPDATE_USER_ROLE',
          `${targetUser.name} (${targetUser.email || targetUser.uid})`,
          `Changed role from ${targetUser.role} to ${nextRole}`
        );
        await loadAdminData();
        showToast(`Updated ${targetUser.name} to ${roleLabel(nextRole)}.`);
      },
    });
  };

  const handleRemoveConnection = (conn: AdminConnectionRow) => {
    openConfirmModal({
      title: 'Revoke Counselor–Scout Connection?',
      description: `Removes the connection between ${conn.counselorName} and ${conn.scoutName}. The Counselor will immediately lose workbook access.`,
      confirmLabel: 'Revoke Connection',
      tone: 'rose',
      onConfirm: async () => {
        await deleteDoc(doc(db, 'counselorConnections', conn.id));
        if (conn.scoutUid && conn.counselorUid) {
          await deleteDoc(
            doc(db, 'users', conn.scoutUid, 'authorizedCounselors', conn.counselorUid)
          ).catch(() => {});
          const detId = `${conn.counselorUid}_${conn.scoutUid}`;
          if (detId !== conn.id) {
            await deleteDoc(doc(db, 'counselorConnections', detId)).catch(() => {});
          }
        }
        await writeAuditLog(
          'REVOKE_CONNECTION',
          `${conn.counselorName} ↔ ${conn.scoutName}`,
          `Removed connection ${conn.id}`
        );
        await loadAdminData();
        showToast('Connection revoked.');
      },
    });
  };

  const handleDeleteRequest = (req: AdminRequestRow) => {
    openConfirmModal({
      title: 'Remove Pending Connection Request?',
      description: `Removes the ${req.status} request from ${req.fromName} to ${req.toName}.`,
      confirmLabel: 'Remove Request',
      tone: 'amber',
      onConfirm: async () => {
        await deleteDoc(doc(db, 'connectionRequests', req.id));
        await writeAuditLog(
          'DELETE_CONNECTION_REQUEST',
          `${req.fromName} → ${req.toName}`,
          `Deleted request ${req.id} (${req.type})`
        );
        await loadAdminData();
        showToast('Connection request removed.');
      },
    });
  };

  function openEditUserProfile(targetUser: AdminUserRow) {
    setEditingProfileUser(targetUser);
    setEditFirstName(targetUser.firstName ?? '');
    setEditRole(targetUser.role);
    setEditLastName(targetUser.lastName ?? '');
    setEditTroopNumber(targetUser.troopNumber ?? '');
    setEditCouncil(targetUser.council ?? '');
    setEditMemberId(targetUser.memberId ?? '');
    setEditProfileError(null);
  }

  function resetAllOptionalProfileFields() {
    setEditLastName('');
    setEditTroopNumber('');
    setEditCouncil('');
    setEditMemberId('');
  }

  async function handleSaveEditedUserProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProfileUser) return;
    const targetUid = editingProfileUser.uid;
    const cleanFirst = editFirstName.trim();
    if (!cleanFirst) {
      setEditProfileError('First name cannot be empty.');
      return;
    }

    setSavingUserProfile(true);
    setEditProfileError(null);

    try {
      const cleanLast = editLastName.trim();
      const cleanTroop = editTroopNumber.trim();
      const cleanCouncil = editCouncil.trim();
      const cleanMemberId = editMemberId.trim();

      await updateDoc(doc(db, 'users', targetUid), {
        firstName: cleanFirst,
        lastName: cleanLast ? cleanLast : deleteField(),
        troopNumber: cleanTroop ? cleanTroop : deleteField(),
        council: cleanCouncil ? cleanCouncil : deleteField(),
        memberId: cleanMemberId ? cleanMemberId : deleteField(),
        role: editRole,
        isAdmin: editRole === 'admin',
        updatedAt: serverTimestamp(),
      });

      await writeAuditLog(
        'EDIT_USER_PROFILE',
        `${cleanFirst} (${editingProfileUser.email || targetUid})`,
        `Updated profile & role (${editRole})`
      );
      await loadAdminData();
      setEditingProfileUser(null);
      showToast(`Saved profile for ${cleanFirst}.`);
    } catch (err: any) {
      setEditProfileError(err?.message || 'Failed to update user profile.');
    } finally {
      setSavingUserProfile(false);
    }
  }

  const handleSavePlatformNotice = (e: React.FormEvent) => {
    e.preventDefault();
    openConfirmModal({
      title: noticeEnabled ? 'Publish Site-Wide Notice Banner?' : 'Save Disabled Notice Banner?',
      description: noticeEnabled
        ? 'This banner will immediately appear at the top of the app for all signed-in users.'
        : 'This saves the draft banner in a disabled state without showing it to users.',
      confirmLabel: noticeEnabled ? 'Publish Banner' : 'Save Draft',
      tone: 'emerald',
      onConfirm: async () => {
        await setDoc(
          doc(db, 'systemConfig', 'platform'),
          {
            enabled: noticeEnabled,
            level: noticeLevel,
            title: noticeTitle.trim(),
            message: noticeMessage.trim(),
            updatedAt: serverTimestamp(),
            updatedBy: user?.email || 'admin@mb-buddy.web.app',
          },
          { merge: true }
        );
        await writeAuditLog(
          noticeEnabled ? 'PUBLISH_NOTICE' : 'UPDATE_NOTICE',
          'systemConfig/platform',
          noticeTitle.trim() || noticeMessage.trim() || 'Banner updated'
        );
        await loadAdminData();
        showToast(noticeEnabled ? 'Platform notice published.' : 'Platform notice saved.');
      },
    });
  };

  const handleClearPlatformNotice = () => {
    openConfirmModal({
      title: 'Turn Off & Clear Site Notice?',
      description: 'This removes the announcement banner from all user screens immediately.',
      confirmLabel: 'Turn Off Banner',
      tone: 'amber',
      onConfirm: async () => {
        await setDoc(
          doc(db, 'systemConfig', 'platform'),
          {
            enabled: false,
            title: '',
            message: '',
            updatedAt: serverTimestamp(),
            updatedBy: user?.email || 'admin@mb-buddy.web.app',
          },
          { merge: true }
        );
        setNoticeEnabled(false);
        setNoticeTitle('');
        setNoticeMessage('');
        await writeAuditLog('CLEAR_NOTICE', 'systemConfig/platform', 'Cleared platform notice');
        await loadAdminData();
        showToast('Platform notice turned off.');
      },
    });
  };

  const handleRevokeShareLink = (enr: AdminEnrollmentRow, ownerName: string) => {
    const badgeName = BADGE_CATALOG[enr.badgeId]?.name || enr.badgeId;
    openConfirmModal({
      title: 'Revoke Live Share Link?',
      description: `Anyone holding the read-only link for ${ownerName}'s ${badgeName} workbook will immediately lose access.`,
      confirmLabel: 'Revoke Share Link',
      tone: 'amber',
      onConfirm: async () => {
        await updateDoc(enrollmentDocRef(enr), {
          shareEnabled: false,
          updatedAt: serverTimestamp(),
        });
        if (enr.shareId) {
          await deleteDoc(doc(db, 'sharedWorkbooks', enr.shareId)).catch(() => {});
        }
        await writeAuditLog(
          'REVOKE_SHARE_LINK',
          `${ownerName} (${badgeName})`,
          `Revoked shareId ${enr.shareId || enr.id}`
        );
        await loadAdminData();
        showToast(`Revoked share link for ${badgeName}.`);
      },
    });
  };

  const handleRevokeAllShareLinks = () => {
    const activeShares = enrollments.filter((e) => e.shareEnabled);
    if (activeShares.length === 0) return;
    openConfirmModal({
      title: `Revoke All ${activeShares.length} Active Share Links?`,
      description:
        'This emergency action immediately disables every public read-only workbook link across the entire platform.',
      confirmLabel: 'Revoke All Links',
      tone: 'rose',
      requireTypedText: 'REVOKE ALL',
      onConfirm: async () => {
        for (const enr of activeShares) {
          await updateDoc(enrollmentDocRef(enr), {
            shareEnabled: false,
            updatedAt: serverTimestamp(),
          });
          if (enr.shareId) {
            await deleteDoc(doc(db, 'sharedWorkbooks', enr.shareId)).catch(() => {});
          }
        }
        await writeAuditLog(
          'REVOKE_ALL_SHARES',
          'All Workbooks',
          `Revoked ${activeShares.length} active share links`
        );
        await loadAdminData();
        showToast(`Revoked ${activeShares.length} active share links.`);
      },
    });
  };

  const handleToggleEnrollmentStatus = (enr: AdminEnrollmentRow, ownerName: string) => {
    const badgeName = BADGE_CATALOG[enr.badgeId]?.name || enr.badgeId;
    const nextStatus = enr.status === 'workbook_complete' ? 'active' : 'workbook_complete';
    openConfirmModal({
      title:
        nextStatus === 'workbook_complete'
          ? `Mark ${badgeName} Workbook Complete?`
          : `Reopen ${badgeName} Workbook as Active?`,
      description: `Updates metadata status for ${ownerName}'s ${badgeName} workbook to "${nextStatus}".`,
      confirmLabel: 'Update Status',
      tone: 'emerald',
      onConfirm: async () => {
        await updateDoc(enrollmentDocRef(enr), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        await writeAuditLog(
          'UPDATE_ENROLLMENT_STATUS',
          `${ownerName} (${badgeName})`,
          `Changed status to ${nextStatus}`
        );
        await loadAdminData();
        showToast(`Updated ${badgeName} status to ${nextStatus}.`);
      },
    });
  };

  const handleDeleteEnrollmentRecord = (enr: AdminEnrollmentRow, ownerName: string) => {
    const badgeName = BADGE_CATALOG[enr.badgeId]?.name || enr.badgeId;
    openConfirmModal({
      title: `Delete ${badgeName} Enrollment Record?`,
      description: `Permanently removes the ${badgeName} workbook enrollment metadata for ${ownerName}. Type DELETE below to confirm.`,
      confirmLabel: 'Delete Enrollment',
      tone: 'rose',
      requireTypedText: 'DELETE',
      onConfirm: async () => {
        if (enr.shareId) {
          await deleteDoc(doc(db, 'sharedWorkbooks', enr.shareId)).catch(() => {});
        }
        await deleteDoc(enrollmentDocRef(enr));
        await writeAuditLog(
          'DELETE_ENROLLMENT',
          `${ownerName} (${badgeName})`,
          `Deleted enrollment ${enr.id}`
        );
        await loadAdminData();
        showToast(`Deleted ${badgeName} enrollment record.`);
      },
    });
  };

  const handleResetUserProfile = (targetUser: AdminUserRow) => {
    openConfirmModal({
      title: `Reset Profile Setup for ${targetUser.name}?`,
      description:
        'Clears optional troop/council fields so the user can re-enter them cleanly. Type RESET below to confirm.',
      confirmLabel: 'Reset Profile Fields',
      tone: 'amber',
      requireTypedText: 'RESET',
      onConfirm: async () => {
        await updateDoc(doc(db, 'users', targetUser.uid), {
          troopNumber: '',
          council: '',
          updatedAt: serverTimestamp(),
        });
        await writeAuditLog(
          'RESET_USER_PROFILE',
          `${targetUser.name} (${targetUser.uid})`,
          'Cleared optional profile metadata fields'
        );
        await loadAdminData();
        showToast(`Reset profile metadata for ${targetUser.name}.`);
      },
    });
  };

  const handleDeleteUserProfileDoc = (targetUser: AdminUserRow) => {
    if (targetUser.uid === user?.uid) return;
    openConfirmModal({
      title: `Remove Firestore Profile for ${targetUser.name}?`,
      description:
        'Permanently deletes this user profile metadata document from Firestore. Type DELETE below to confirm.',
      confirmLabel: 'Remove Profile Document',
      tone: 'rose',
      requireTypedText: 'DELETE',
      onConfirm: async () => {
        await deleteDoc(doc(db, 'users', targetUser.uid));
        setSelectedUserUid(null);
        await writeAuditLog(
          'DELETE_USER_PROFILE',
          `${targetUser.name} (${targetUser.uid})`,
          'Deleted Firestore user metadata document'
        );
        await loadAdminData();
        showToast(`Removed profile record for ${targetUser.name}.`);
      },
    });
  };

  const handleExportCsv = () => {
    openConfirmModal({
      title: 'Download Aggregate Oversight CSV?',
      description:
        'Exports a privacy-safe CSV containing account names, roles, Member IDs, troop numbers, and enrollment counts (no workbook answers).',
      confirmLabel: 'Download CSV',
      tone: 'emerald',
      onConfirm: async () => {
        const header = [
          'Name',
          'Email',
          'Role',
          'Member ID',
          'Status',
          'Troop/Unit',
          'Linked Connections',
          'Enrolled Workbooks',
          'Joined',
        ];
        const rows = users.map((u) => {
          const uEnrs = enrollments.filter((e) => e.uid === u.uid);
          return [
            u.name,
            u.email,
            roleLabel(u.role),
            u.memberId || '',
            u.disabled ? 'Suspended' : 'Active',
            u.troopNumber || 'Unassigned',
            String(connectionsCountByUid.get(u.uid) || 0),
            String(uEnrs.length),
            u.createdAt || '',
          ].map((val) => `"${val.replace(/"/g, '""')}"`);
        });
        const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `mb-buddy-oversight-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        await writeAuditLog(
          'EXPORT_OVERSIGHT_CSV',
          'Roster Metadata',
          `Exported ${users.length} account rows`
        );
        await loadAdminData();
        showToast('Downloaded oversight CSV report.');
      },
    });
  };

  const copyText = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(key);
    window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2000);
  };

  if (checking) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Verifying administrator permissions...
      </div>
    );
  }

  if (embedded && (!user || !isAdmin)) {
    return <Navigate to="/" replace />;
  }

  if (!user || !isAdmin) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to App
            </Link>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
              <Lock className="h-3 w-3" /> Restricted
            </span>
          </div>

          <div className="space-y-1">
            <h1 className="text-lg font-bold text-slate-900">Admin Panel Sign In</h1>
            <p className="text-xs text-slate-500">
              Sign in with your administrator account.
            </p>
          </div>

          {authError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
              {authError}
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Admin Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={signingIn}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {signingIn ? 'Signing in...' : 'Sign In to Admin Panel'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className={embedded ? 'space-y-6' : 'min-h-screen bg-slate-50 text-slate-900'}>
      {!embedded && (
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Link
                to="/"
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> App
              </Link>
              <span className="text-slate-300">|</span>
              <span className="inline-flex items-center gap-1.5 font-bold text-sm text-slate-900">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                Admin Control Center
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden sm:inline text-xs text-slate-500">{user.email}</span>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>
          </div>
        </header>
      )}

      <div className={embedded ? 'space-y-6' : 'mx-auto max-w-6xl px-4 py-6 space-y-6'}>
        {/* Top Title & Quick Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">Admin Panel &amp; YPT Oversight</h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                <ShieldCheck className="h-3 w-3" /> {user.email}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Real-time platform metrics, role governance, Two-Deep compliance monitoring, and moderation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadAdminData}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {toastMessage && (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900 flex items-center justify-between">
            <span>{toastMessage}</span>
            <button type="button" onClick={() => setToastMessage(null)}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Privacy & Data Minimization Guardrail Banner */}
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-start gap-3 text-xs text-emerald-950">
          <EyeOff className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold">Privacy &amp; Youth Protection Boundary Active</div>
            <p className="text-emerald-900/90 leading-relaxed">
              <span className="font-semibold">Visible here:</span> Account roster, roles, connection counts, Two-Deep compliance status, enrollment counts, and immutable audit logs.{' '}
              <span className="font-semibold">Protected:</span> Minor workbook answers, financial budgets, and private attachments are never displayed here.
            </p>
          </div>
        </div>

        {dataError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-700">
            {dataError}
          </div>
        )}

        {/* 5 Live Executive KPI Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Users className="h-3.5 w-3.5 text-emerald-700" /> Total Users
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900">
              {loadingData ? '—' : users.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 leading-tight">
              {roleBreakdown.scout} Scouts • {roleBreakdown.counselor} MBCs • {roleBreakdown.parent} Parents • {roleBreakdown.other} Leaders
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <UserCheck className="h-3.5 w-3.5 text-emerald-700" /> Active Connections
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900">
              {loadingData ? '—' : twoDeepMetrics.totalActive}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Active Scout–MBC links</div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Clock className="h-3.5 w-3.5 text-amber-600" /> Pending Requests
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900">
              {loadingData ? '—' : pendingRequests.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Awaiting Inbox approval</div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Award className="h-3.5 w-3.5 text-emerald-700" /> Badges Started
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900">
              {loadingData ? '—' : enrollments.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {enrollments.filter((e) => e.status === 'workbook_complete').length} completed
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 col-span-2 lg:col-span-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" /> Two-Deep Rate
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900">
              {loadingData ? '—' : `${twoDeepMetrics.complianceRate}%`}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {twoDeepMetrics.compliantCount} / {twoDeepMetrics.totalActive} with 2nd adult
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
          {(
            [
              { id: 'overview', label: 'Overview', icon: Sliders },
              { id: 'users', label: `Users & Roles (${users.length})`, icon: UserCog },
              {
                id: 'compliance',
                label: `Two-Deep YPT (${twoDeepMetrics.nonCompliant.length} alerts)`,
                icon: ShieldAlert,
              },
              {
                id: 'connections',
                label: `Connections & Requests (${connections.length})`,
                icon: Layers,
              },
              { id: 'shares', label: `Share Links (${activeShareRows.length})`, icon: Link2 },
              { id: 'audit', label: `Audit Log (${auditLogs.length})`, icon: History },
            ] as { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: OVERVIEW & PLATFORM CONTROLS */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Site-Wide Announcement / Maintenance Banner Control */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Megaphone className="h-4 w-4 text-emerald-700" />
                  <h2 className="text-sm font-bold text-slate-900">
                    Site-Wide Announcement &amp; Maintenance Banner
                  </h2>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    noticeEnabled
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {noticeEnabled ? 'Live on Site' : 'Off'}
                </span>
              </div>

              <form onSubmit={handleSavePlatformNotice} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Banner Style
                    </label>
                    <select
                      value={noticeLevel}
                      onChange={(e) =>
                        setNoticeLevel(e.target.value as 'info' | 'warning' | 'announcement')
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                    >
                      <option value="info">Info (Green)</option>
                      <option value="announcement">Announcement (Green)</option>
                      <option value="warning">Maintenance / Alert (Amber)</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Short Title (optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., 2026 Workbook Update"
                      value={noticeTitle}
                      onChange={(e) => setNoticeTitle(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Banner Message
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Personal Management and Citizenship workbooks are updated for 2026."
                    value={noticeMessage}
                    onChange={(e) => setNoticeMessage(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={noticeEnabled}
                      onChange={(e) => setNoticeEnabled(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                    />
                    Display banner to all signed-in users
                  </label>

                  <div className="flex items-center gap-2">
                    {noticeEnabled && (
                      <button
                        type="button"
                        onClick={handleClearPlatformNotice}
                        className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        Turn Off Banner
                      </button>
                    )}
                    <button
                      type="submit"
                      className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      Save Banner Settings
                    </button>
                  </div>
                </div>
              </form>
            </section>

            {/* Merit Badge Catalog Analytics */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="text-sm font-bold text-slate-900">
                Merit Badge Catalog &amp; Completion
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {badgeStats.map(({ badge, total, completed, shared, pct }) => (
                  <div key={badge.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                    <div className="flex items-center gap-3">
                      <BadgeArtwork
                        src={badge.imageUrl}
                        alt={badge.name}
                        size="sm"
                        isEagleRequired={badge.isEagleRequired}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {badge.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Version {badge.activeVersion}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>
                          {total} enrolled • {completed} complete
                        </span>
                        <span className="font-semibold">{pct}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                      <span>{shared} shared link{shared === 1 ? '' : 's'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Unit / Troop Breakdown */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Unit / Troop Activity Summary
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Search troops matched to their registered Scouting America council.
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                  Showing {filteredTroopCouncilSummary.length} of {troopCouncilSummary.length}{' '}
                  {troopCouncilSummary.length === 1 ? 'unit' : 'units'}
                </span>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={troopSearchQuery}
                    onChange={(e) => setTroopSearchQuery(e.target.value)}
                    placeholder="Search by troop #, council, or member name..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <select
                  value={selectedCouncilFilter}
                  onChange={(e) => setSelectedCouncilFilter(e.target.value)}
                  aria-label="Filter by council"
                  className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-700 sm:max-w-xs"
                >
                  <option value="ALL">All Councils ({troopCouncilSummary.length})</option>
                  {availableCouncils.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="NONE">No Council Set</option>
                </select>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {filteredTroopCouncilSummary.length > 0 ? (
                  filteredTroopCouncilSummary.map((group) => (
                    <div
                      key={group.key}
                      className="flex flex-col justify-between gap-2 px-4 py-3 hover:bg-slate-50/80 sm:flex-row sm:items-center sm:gap-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {group.troopNumber ? `Troop ${group.troopNumber}` : 'No Troop Assigned'}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                            <MapPin className="h-3 w-3 shrink-0 text-emerald-600" />
                            <span>{group.council || 'No Council Set'}</span>
                          </span>
                        </div>
                      </div>
                      <span className="inline-block whitespace-nowrap rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                        {group.userCount} {group.userCount === 1 ? 'member' : 'members'} •{' '}
                        {group.workbookCount} {group.workbookCount === 1 ? 'workbook' : 'workbooks'}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="px-4 py-6 text-center text-xs text-slate-500">
                    No troops or councils match your search.
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: USER & ROLE DIRECTORY MANAGEMENT */}
        {activeTab === 'users' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: `All (${users.length})` },
                    { id: 'scout', label: `Scouts (${roleBreakdown.scout})` },
                    { id: 'counselor', label: `Counselors (${roleBreakdown.counselor})` },
                    { id: 'parent', label: `Parents (${roleBreakdown.parent})` },
                    { id: 'other', label: `Leaders (${roleBreakdown.other})` },
                    { id: 'admin', label: `Admins (${roleBreakdown.admin})` },
                    {
                      id: 'disabled',
                      label: `Suspended (${users.filter((u) => u.disabled).length})`,
                    },
                  ] as { id: AdminRoleFilter; label: string }[]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRoleFilter(f.id)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      roleFilter === f.id
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search name, email, Member ID, troop..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="px-3.5 py-2.5 font-bold">Member</th>
                    <th className="px-3.5 py-2.5 font-bold">Role</th>
                    <th className="px-3.5 py-2.5 font-bold">Member ID / Troop</th>
                    <th className="px-3.5 py-2.5 font-bold">Links &amp; Badges</th>
                    <th className="px-3.5 py-2.5 font-bold text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingData ? (
                    <tr>
                      <td colSpan={5} className="px-3.5 py-6 text-center text-slate-400">
                        Loading accounts...
                      </td>
                    </tr>
                  ) : paginatedUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3.5 py-6 text-center text-slate-400">
                        No matching user accounts.
                      </td>
                    </tr>
                  ) : (
                    paginatedUsers.map((u) => {
                      const uEnrs = enrollments.filter((e) => e.uid === u.uid);
                      const linkCount = connectionsCountByUid.get(u.uid) || 0;
                      const isSelf = u.uid === user.uid;
                      return (
                        <tr key={u.uid} className="align-top hover:bg-slate-50/70">
                          <td className="px-3.5 py-3">
                            <div className="font-semibold text-slate-900 flex flex-wrap items-center gap-1.5">
                              <span>{u.name}</span>
                              {isSelf && (
                                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                  You
                                </span>
                              )}
                              {u.disabled && (
                                <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">
                                  Suspended
                                </span>
                              )}
                            </div>
                            {u.email && <div className="text-[11px] text-slate-500">{u.email}</div>}
                          </td>

                          <td className="px-3.5 py-3">
                            <select
                              aria-label={`Change role for ${u.name}`}
                              value={u.role}
                              disabled={isSelf}
                              onChange={(e) =>
                                handleQuickRoleChange(u, e.target.value as AdminUserRow['role'])
                              }
                              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 disabled:opacity-60"
                            >
                              <option value="scout">Scout</option>
                              <option value="counselor">Counselor</option>
                              <option value="parent">Parent</option>
                              <option value="other">Unit Leader</option>
                              <option value="admin">Admin</option>
                            </select>
                          </td>

                          <td className="px-3.5 py-3 text-slate-700">
                            {u.memberId ? (
                              <span className="font-mono text-[11px] font-semibold">
                                #{u.memberId}
                              </span>
                            ) : (
                              <span className="text-slate-400">No Member ID</span>
                            )}
                            <div className="text-[11px] text-slate-500">
                              {u.troopNumber ? `Troop ${u.troopNumber}` : 'No troop'}
                            </div>
                          </td>

                          <td className="px-3.5 py-3 text-slate-700">
                            <div>
                              <span className="font-semibold">{linkCount}</span> active{' '}
                              {linkCount === 1 ? 'link' : 'links'}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {uEnrs.length} {uEnrs.length === 1 ? 'workbook' : 'workbooks'}
                            </div>
                          </td>

                          <td className="px-3.5 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleUserDisabled(u)}
                                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                                    u.disabled
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                      : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                  }`}
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                  {u.disabled ? 'Reactivate' : 'Suspend'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedUserUid(u.uid)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-emerald-600"
                              >
                                <UserCog className="h-3.5 w-3.5" /> Manage
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {totalUserPages > 1 && (
              <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                <span>
                  Page {userPage} of {totalUserPages} ({filteredUsers.length} users)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={userPage <= 1}
                    onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-200 px-3 py-1 font-semibold disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={userPage >= totalUserPages}
                    onClick={() => setUserPage((p) => Math.min(totalUserPages, p + 1))}
                    className="rounded-lg border border-slate-200 px-3 py-1 font-semibold disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 3: TWO-DEEP LEADERSHIP & YOUTH PROTECTION AUDIT */}
        {activeTab === 'compliance' && (
          <div className="space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Two-Deep Leadership Compliance Overview
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Active Scout–Counselor connections must copy at least one Parent/Guardian or Unit Leader before Counselor comments unlock.
                  </p>
                </div>
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-800">
                  {twoDeepMetrics.complianceRate}% Compliant ({twoDeepMetrics.compliantCount} /{' '}
                  {twoDeepMetrics.totalActive})
                </span>
              </div>

              <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${twoDeepMetrics.complianceRate}%` }}
                />
              </div>

              {twoDeepMetrics.nonCompliant.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center text-xs font-semibold text-emerald-800">
                  All active Scout–Counselor connections currently have a copied 2nd adult!
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    Active Connections Missing a Copied 2nd Adult ({twoDeepMetrics.nonCompliant.length})
                  </div>
                  <div className="divide-y divide-slate-100 rounded-xl border border-amber-200 bg-amber-50/40">
                    {twoDeepMetrics.nonCompliant.map((conn) => (
                      <div
                        key={conn.id}
                        className="flex flex-wrap items-center justify-between gap-3 p-3.5"
                      >
                        <div>
                          <div className="text-xs font-bold text-slate-900">
                            Counselor: {conn.counselorName} ↔ Scout: {conn.scoutName}
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            {conn.badgeNames.length > 0
                              ? `Badges: ${conn.badgeNames.join(', ')}`
                              : 'No specific badges assigned yet'}{' '}
                            • Notes currently locked by Two-Deep policy
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveConnection(conn)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Revoke
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 4: CONNECTION & REQUEST MODERATION */}
        {activeTab === 'connections' && (
          <div className="space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Pending Connection Requests ({pendingRequests.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Clear stuck or invalid pending requests without exposing private workbook data.
                </p>
              </div>
              {pendingRequests.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-500">
                  No pending connection requests right now.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {pendingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5"
                    >
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          {req.fromName} → {req.toName}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Type: {req.type}
                          {req.badgeNames.length > 0 ? ` • Badges: ${req.badgeNames.join(', ')}` : ''}
                          {req.createdAt ? ` • ${req.createdAt}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteRequest(req)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove Request
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  All Counselor &amp; Parent Connections ({connections.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Inspect and revoke invalid or outdated connections.
                </p>
              </div>
              {connections.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-500">
                  No connections found.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <th className="px-3.5 py-2.5 font-bold">Counselor / Adult</th>
                        <th className="px-3.5 py-2.5 font-bold">Scout</th>
                        <th className="px-3.5 py-2.5 font-bold">Status &amp; Two-Deep</th>
                        <th className="px-3.5 py-2.5 font-bold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {connections.map((conn) => {
                        const compliant = isConnectionTwoDeepCompliant(conn);
                        return (
                          <tr key={conn.id} className="hover:bg-slate-50/70">
                            <td className="px-3.5 py-2.5 font-semibold text-slate-900">
                              {conn.counselorName}
                              {conn.badgeNames.length > 0 && (
                                <div className="text-[11px] font-normal text-slate-500">
                                  {conn.badgeNames.join(', ')}
                                </div>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 text-slate-700">{conn.scoutName}</td>
                            <td className="px-3.5 py-2.5">
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 mr-1.5">
                                {conn.status}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  compliant
                                    ? 'bg-emerald-50 text-emerald-800'
                                    : 'bg-amber-50 text-amber-800'
                                }`}
                              >
                                {compliant ? 'Two-Deep OK' : 'Needs 2nd Adult'}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => handleRemoveConnection(conn)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                              >
                                <Trash2 className="h-3 w-3" /> Revoke
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 5: LIVE SHARE LINKS MODERATION */}
        {activeTab === 'shares' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Active Read-Only Share Links</h2>
                <p className="text-xs text-slate-500">
                  Moderate public read-only workbook links without viewing private content.
                </p>
              </div>
              {activeShareRows.length > 0 && (
                <button
                  type="button"
                  onClick={handleRevokeAllShareLinks}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Link2Off className="h-3.5 w-3.5" /> Revoke All ({activeShareRows.length})
                </button>
              )}
            </div>

            {activeShareRows.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                No active workbook share links right now.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="px-3.5 py-2.5 font-bold">Merit Badge</th>
                      <th className="px-3.5 py-2.5 font-bold">Owner</th>
                      <th className="px-3.5 py-2.5 font-bold">Share ID</th>
                      <th className="px-3.5 py-2.5 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeShareRows.map(({ enr, ownerName, ownerUnit, badgeName }) => {
                      const fullUrl = `${window.location.origin}/share/${enr.shareId}`;
                      return (
                        <tr key={enr.id} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-3 font-semibold text-slate-900">{badgeName}</td>
                          <td className="px-3.5 py-3 text-slate-700">
                            {ownerName} <span className="text-slate-400">({ownerUnit})</span>
                          </td>
                          <td className="px-3.5 py-3 font-mono text-[11px] text-slate-600">
                            {enr.shareId || enr.id}
                          </td>
                          <td className="px-3.5 py-3 text-right space-x-2">
                            {enr.shareId && (
                              <button
                                type="button"
                                onClick={() => copyText(enr.shareId, fullUrl)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                {copiedId === enr.shareId ? (
                                  <>
                                    <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" /> Copy URL
                                  </>
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRevokeShareLink(enr, ownerName)}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                            >
                              <Link2Off className="h-3.5 w-3.5" /> Revoke
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* TAB 6: AUDIT LOG */}
        {activeTab === 'audit' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Immutable Admin Action Log</h2>
                <p className="text-xs text-slate-500">
                  Records administrative and moderation events for compliance accountability.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" /> Export Roster CSV
              </button>
            </div>

            {auditLogs.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                No admin actions recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="px-3.5 py-2.5 font-bold">Action</th>
                      <th className="px-3.5 py-2.5 font-bold">Target</th>
                      <th className="px-3.5 py-2.5 font-bold">Details</th>
                      <th className="px-3.5 py-2.5 font-bold">Admin</th>
                      <th className="px-3.5 py-2.5 font-bold">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/60">
                        <td className="px-3.5 py-2.5 font-mono text-[11px] font-semibold text-slate-800">
                          {log.action}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-800">{log.target}</td>
                        <td className="px-3.5 py-2.5 text-slate-600">{log.details}</td>
                        <td className="px-3.5 py-2.5 text-slate-500">{log.actorEmail}</td>
                        <td className="px-3.5 py-2.5 text-slate-500">
                          {log.createdAt || 'Just now'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>

      {/* USER & WORKBOOK MANAGEMENT MODAL */}
      {selectedUser && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 sm:p-6 shadow-xl space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{selectedUser.name}</h3>
                <button
                  type="button"
                  onClick={() => openEditUserProfile(selectedUser)}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit Profile &amp; Role</span>
                </button>
                <p className="text-xs text-slate-500 mt-1">
                  {selectedUser.email || 'No email'} • Role: {roleLabel(selectedUser.role)} • Linked
                  Connections: {connectionsCountByUid.get(selectedUser.uid) || 0}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserUid(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Enrolled Workbook Metadata
              </h4>
              {enrollments.filter((e) => e.uid === selectedUser.uid).length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
                  This account has no enrolled merit badge workbooks.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {enrollments
                    .filter((e) => e.uid === selectedUser.uid)
                    .map((enr) => {
                      const bName = BADGE_CATALOG[enr.badgeId]?.name || enr.badgeId;
                      return (
                        <div
                          key={enr.id}
                          className="rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-xs font-bold text-slate-900">{bName}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Version {enr.requirementVersion} • Status:{' '}
                              <span className="font-semibold">{enr.status}</span>
                              {enr.shareEnabled ? ' • Share Link Active' : ''}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {enr.shareEnabled && (
                              <button
                                type="button"
                                onClick={() => handleRevokeShareLink(enr, selectedUser.name)}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                              >
                                <Link2Off className="h-3 w-3" /> Revoke Share
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleToggleEnrollmentStatus(enr, selectedUser.name)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              {enr.status === 'workbook_complete' ? 'Reopen' : 'Mark Complete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteEnrollmentRecord(enr, selectedUser.name)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              <Trash2 className="h-3 w-3" /> Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            <div className="border-t border-slate-100 pt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleResetUserProfile(selectedUser)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset Optional Fields
                </button>

                {selectedUser.uid !== user.uid && (
                  <button
                    type="button"
                    onClick={() => handleDeleteUserProfileDoc(selectedUser)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove Profile Record
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedUserUid(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* UNIVERSAL CONFIRMATION POPUP MODAL */}
      {confirmDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`rounded-full p-2 shrink-0 ${
                  confirmDialog.tone === 'rose'
                    ? 'bg-rose-100 text-rose-700'
                    : confirmDialog.tone === 'amber'
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">{confirmDialog.title}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {confirmDialog.description}
                </p>
              </div>
            </div>

            {confirmDialog.requireTypedText && (
              <div className="space-y-1.5 pt-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Type{' '}
                  <code className="font-mono font-bold text-rose-700">
                    {confirmDialog.requireTypedText}
                  </code>{' '}
                  to confirm:
                </label>
                <input
                  type="text"
                  autoFocus
                  value={typedConfirmInput}
                  onChange={(e) => setTypedConfirmInput(e.target.value)}
                  placeholder={confirmDialog.requireTypedText}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono focus:border-rose-600 focus:outline-none"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => {
                  setConfirmDialog(null);
                  setTypedConfirmInput('');
                }}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  confirmBusy ||
                  (Boolean(confirmDialog.requireTypedText) &&
                    typedConfirmInput.trim() !== confirmDialog.requireTypedText)
                }
                onClick={executeConfirmModal}
                className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold text-white disabled:opacity-40 ${
                  confirmDialog.tone === 'rose'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : confirmDialog.tone === 'amber'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {confirmBusy ? 'Working...' : confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Edit / Reset User Profile Modal */}
      {editingProfileUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-emerald-600" />
                  <h3 className="text-base font-bold text-slate-900">Edit User Profile &amp; Role</h3>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Account:{' '}
                  <span className="font-medium text-slate-700">
                    {editingProfileUser.email || editingProfileUser.uid}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingProfileUser(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedUserProfile} className="mt-4 space-y-4">
              {editProfileError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  {editProfileError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Account Type / Role
                </label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as AdminUserRow['role'])}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="scout">Scout</option>
                  <option value="counselor">Counselor (Merit Badge Counselor)</option>
                  <option value="parent">Parent / Guardian</option>
                  <option value="other">Unit Leader (Other Adult)</option>
                  <option value="admin">Admin (Full Platform Access)</option>
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    First Name *
                  </label>
                  <input
                    type="text"
                    value={editFirstName}
                    onChange={(e) => setEditFirstName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Last Name
                  </label>
                  <input
                    type="text"
                    value={editLastName}
                    onChange={(e) => setEditLastName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Troop Number
                  </label>
                  <input
                    type="text"
                    value={editTroopNumber}
                    onChange={(e) => setEditTroopNumber(e.target.value)}
                    placeholder="e.g., 399"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Member ID
                  </label>
                  <input
                    type="text"
                    value={editMemberId}
                    onChange={(e) => setEditMemberId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Council</label>
                <CouncilAutocomplete
                  id="admin-edit-council"
                  value={editCouncil}
                  onChange={setEditCouncil}
                  placeholder="Search council or state..."
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={resetAllOptionalProfileFields}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Optional Fields
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingProfileUser(null)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingUserProfile}
                    className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    {savingUserProfile ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
