import { CouncilAutocomplete } from '../components/CouncilAutocomplete';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { addDoc, collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, updateDoc, deleteField } from 'firebase/firestore';
import { AlertTriangle, ArrowLeft, Award, Check, CheckCircle2, Copy, Download, EyeOff, FileSpreadsheet, History, Layers, Link2, Link2Off, Lock, LogOut, Megaphone, RefreshCw, RotateCcw, Search, ShieldCheck, Sliders, Trash2, UserCog, Users, X, Pencil, MapPin } from 'lucide-react';
import { auth } from '../firebase/config';
import { db } from '../firebase/config';
import { useIsAdmin } from '../hooks/useIsAdmin';
import { BADGE_CATALOG } from '../data/badges';
import { BadgeArtwork } from '../components/BadgeArtwork';
import { formatFirestoreTimestamp } from '../utils/progress';

interface AdminUserRow {
  uid: string;
  name: string;
  firstName: string;
  email: string;
  troopNumber: string;
  council: string;
  createdAt: string;
  updatedAt: string;
}

interface AdminEnrollmentRow {
  id: string;
  uid: string;
  badgeId: string;
  requirementVersion: string;
  status: string;
  shareEnabled: boolean;
  shareId: string;
  updatedAt: string;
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

type AdminTab = 'overview' | 'users' | 'shares' | 'audit';
type UserFilter = 'all' | 'with_workbooks' | 'no_workbooks' | 'incomplete_profile';

export function AdminDashboardPage({ embedded = false }: { embedded?: boolean }) {
  const { user, isAdmin, checking } = useIsAdmin();

  // Standalone login state (used only if visiting /admin while logged out)
  const [email, setEmail] = useState('admin@mb-buddy.web.app');
  const [editRole, setEditRole] = useState<'scout' | 'counselor' | 'parent' | 'other' | 'admin'>('scout');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  // Navigation & data state
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [enrollments, setEnrollments] = useState<AdminEnrollmentRow[]>([]);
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
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [selectedUserUid, setSelectedUserUid] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Confirmation modal state
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [typedConfirmInput, setTypedConfirmInput] = useState('');
  const [confirmBusy, setConfirmBusy] = useState(false);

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
      const [usersSnap, enrSnap, configSnap] = await Promise.all([
        getDocs(collection(db, 'users')),
        getDocs(
          collectionGroup(db, 'enrollments')
        ),
        getDoc(doc(db, 'systemConfig', 'platform')).catch(() => null),
      ]);

      const userRows: AdminUserRow[] = usersSnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const firstName = String(data.firstName || '').trim();
        const lastName = String(data.lastName || '').trim();
        const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();
        return {
          uid: d.id,
          name: fullName || String(data.displayName || data.name || 'Unnamed Account'),
          firstName,
          email: String(data.email || ''),
          troopNumber: String(data.troopNumber || data.troop || data.unit || '').trim(),
          council: String(data.council || '').trim(),
          createdAt: formatFirestoreTimestamp(data.createdAt),
          updatedAt: formatFirestoreTimestamp(data.updatedAt),
        };
      });

      const enrRows: AdminEnrollmentRow[] = enrSnap.docs.map((d) => {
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
      });

      setUsers(userRows);
      setEnrollments(enrRows);

      if (configSnap && configSnap.exists()) {
        const cfg = configSnap.data() as Record<string, unknown>;
        setNoticeEnabled(Boolean(cfg.enabled));
        const lvl = String(cfg.level || 'info');
        setNoticeLevel(
          lvl === 'warning' || lvl === 'announcement' ? lvl : 'info'
        );
        setNoticeTitle(String(cfg.title || ''));
        setNoticeMessage(String(cfg.message || ''));
      }

      try {
        const logsSnap = await getDocs(
          query(collection(db, 'adminAuditLogs'), orderBy('createdAt', 'desc'), limit(40))
        );
        const logRows: AuditLogRow[] = logsSnap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            actorEmail: String(data.actorEmail || ''),
            action: String(data.action || ''),
            target: String(data.target || ''),
            details: String(data.details || ''),
            createdAt: formatFirestoreTimestamp(data.createdAt),
          };
        });
        setAuditLogs(logRows);
      } catch {
        setAuditLogs([]);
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

  
  // --- Troop + Council Tracking Summary ---
  const troopCouncilSummary = React.useMemo(() => {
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

    for (const u of users as any[]) {
      const uid = u.uid || u.id;
      const troop = (u.troopNumber || '').trim();
      const council = (u.council || '').trim();
      const key = `${troop.toLowerCase()}||${council.toLowerCase()}`;

      const userWorkbooks = (enrollments as any[]).filter(
        (e) => (e.userId || e.uid || e.scoutUid) === uid
      ).length;

      const displayName = [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || u.email || 'Scout';

      const existing = groups.get(key);
      if (existing) {
        existing.userCount += 1;
        existing.workbookCount += userWorkbooks;
        existing.scoutNames.push(displayName);
      } else {
        groups.set(key, {
          key,
          troopNumber: troop,
          council,
          userCount: 1,
          workbookCount: userWorkbooks,
          scoutNames: [displayName],
        });
      }
    }

    return Array.from(groups.values()).sort((a, b) => {
      if (Boolean(a.troopNumber) !== Boolean(b.troopNumber)) {
        return a.troopNumber ? -1 : 1;
      }
      if (b.userCount !== a.userCount) return b.userCount - a.userCount;
      const troopCmp = a.troopNumber.localeCompare(b.troopNumber, undefined, { numeric: true });
      if (troopCmp !== 0) return troopCmp;
      return a.council.localeCompare(b.council);
    });
  }, [users, enrollments]);

  const [troopSearchQuery, setTroopSearchQuery] = React.useState('');
  const [selectedCouncilFilter, setSelectedCouncilFilter] = React.useState('ALL');

  const availableCouncils = React.useMemo(() => {
    const set = new Set<string>();
    for (const g of troopCouncilSummary) {
      if (g.council) set.add(g.council);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [troopCouncilSummary]);

  const filteredTroopCouncilSummary = React.useMemo(() => {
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

  // --- Admin User Profile Editor State ---
  const [editingProfileUser, setEditingProfileUser] = React.useState<any | null>(null);
  const [editFirstName, setEditFirstName] = React.useState('');
  const [editLastName, setEditLastName] = React.useState('');
  const [editTroopNumber, setEditTroopNumber] = React.useState('');
  const [editCouncil, setEditCouncil] = React.useState('');
  const [editMemberId, setEditMemberId] = React.useState('');
  const [savingUserProfile, setSavingUserProfile] = React.useState(false);
  const [editProfileError, setEditProfileError] = React.useState<string | null>(null);

  function openEditUserProfile(targetUser: any) {
    setEditingProfileUser(targetUser);
    setEditFirstName(targetUser.firstName ?? '');
    setEditRole((targetUser.role as any) || (targetUser.isAdmin ? 'admin' : 'scout'));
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
    const targetUid = editingProfileUser.uid || editingProfileUser.id;
    if (!targetUid) return;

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

      const firestoreUpdates: Record<string, any> = {
        firstName: cleanFirst,
        lastName: cleanLast ? cleanLast : deleteField(),
        troopNumber: cleanTroop ? cleanTroop : deleteField(),
        council: cleanCouncil ? cleanCouncil : deleteField(),
        updatedAt: serverTimestamp(),
      };

      firestoreUpdates.memberId = cleanMemberId ? cleanMemberId : deleteField();

      await updateDoc(doc(db, 'users', targetUid), firestoreUpdates);

      setUsers((prev: any[]) =>
        prev.map((item) => {
          const itemUid = item.uid || item.id;
          if (itemUid !== targetUid) return item;
          const next = { ...item, firstName: cleanFirst };
          if (cleanLast) next.lastName = cleanLast;
          else delete next.lastName;
          if (cleanTroop) next.troopNumber = cleanTroop;
          else delete next.troopNumber;
          if (cleanCouncil) next.council = cleanCouncil;
          else delete next.council;
          if (cleanMemberId) next.memberId = cleanMemberId; else delete next.memberId;
          return next;
        })
      );

      try {
        await addDoc(collection(db, 'adminAuditLogs'), {
          action: 'edit_user_profile',
          targetUid,
          targetEmail: editingProfileUser.email || '',
          summary: `Updated profile for ${cleanFirst} (${cleanTroop ? 'Troop ' + cleanTroop : 'No Troop'}${cleanCouncil ? ' • ' + cleanCouncil : ''})`,
          adminEmail: typeof user !== 'undefined' && user?.email ? user.email : 'admin@mb-buddy.web.app',
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking audit log write
      }

      setEditingProfileUser(null);
    } catch (err: any) {
      setEditProfileError(err?.message || 'Failed to update user profile.');
    } finally {
      setSavingUserProfile(false);
    }
  }

useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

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

  // --- Admin Controls ---
  const enrollmentDocRef = (enr: AdminEnrollmentRow) =>
    doc(db, 'users', enr.uid, 'enrollments', enr.id);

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
      description: `Anyone currently holding the read-only link for ${ownerName}'s ${badgeName} workbook will immediately lose access. The user can re-enable sharing later if needed.`,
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
      description: `Updates the metadata status for ${ownerName}'s ${badgeName} workbook to "${nextStatus}". Saved requirement responses are not altered.`,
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
      description: `This permanently removes the ${badgeName} workbook enrollment metadata for ${ownerName} and revokes any active share link. Type DELETE below to confirm.`,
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
        'Clears optional troop/council fields so the user is prompted to re-enter their profile details cleanly on next visit. Type RESET below to confirm.',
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
        'Exports a privacy-safe CSV containing account names, troop numbers, and badge enrollment counts (no requirement answers or personal attachments).',
      confirmLabel: 'Download CSV',
      tone: 'emerald',
      onConfirm: async () => {
        const header = ['Name', 'Email', 'Troop/Unit', 'Enrolled Workbooks', 'Completed Workbooks', 'Active Share Links', 'Joined'];
        const rows = users.map((u) => {
          const uEnrs = enrollments.filter((e) => e.uid === u.uid);
          const comp = uEnrs.filter((e) => e.status === 'workbook_complete').length;
          const shared = uEnrs.filter((e) => e.shareEnabled).length;
          return [
            u.name,
            u.email,
            u.troopNumber || 'Unassigned',
            String(uEnrs.length),
            String(comp),
            String(shared),
            u.createdAt || '',
          ].map((val) => `"${val.replace(/"/g, '""')}"`);
        });
        const csv = [header.join(','), ...rows.map((r) => r.join(','))].join("\\n");
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `mb-buddy-oversight-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        await writeAuditLog('EXPORT_OVERSIGHT_CSV', 'Roster Metadata', `Exported ${users.length} account rows`);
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

  // --- Computed Aggregates ---
  const badgeStats = useMemo(() => {
    return Object.values(BADGE_CATALOG).map((badge) => {
      const matching = enrollments.filter((e) => e.badgeId === badge.id);
      const completed = matching.filter((e) => e.status === 'workbook_complete').length;
      const shared = matching.filter((e) => e.shareEnabled).length;
      const pct = matching.length > 0 ? Math.round((completed / matching.length) * 100) : 0;
      return { badge, total: matching.length, completed, shared, pct };
    });
  }, [enrollments]);

  const unitStats = useMemo(() => {
    const map = new Map<string, { unit: string; accounts: number; workbooks: number }>();
    for (const u of users) {
      const label = u.troopNumber ? `Troop ${u.troopNumber}` : 'No Troop Assigned';
      const entry = map.get(label) || { unit: label, accounts: 0, workbooks: 0 };
      entry.accounts += 1;
      entry.workbooks += enrollments.filter((e) => e.uid === u.uid).length;
      map.set(label, entry);
    }
    return [...map.values()].sort((a, b) => b.workbooks - a.workbooks || b.accounts - a.accounts);
  }, [users, enrollments]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const uEnrs = enrollments.filter((e) => e.uid === u.uid);
      if (userFilter === 'with_workbooks' && uEnrs.length === 0) return false;
      if (userFilter === 'no_workbooks' && uEnrs.length > 0) return false;
      if (userFilter === 'incomplete_profile' && u.firstName) return false;

      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        u.troopNumber.toLowerCase().includes(q)
      );
    });
  }, [users, enrollments, searchQuery, userFilter]);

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

  // Loading & Unauthenticated Standalone Sign-In
  if (checking) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Verifying administrator permissions...
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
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
              Sign in with your native <code className="font-mono">@mb-buddy.web.app</code> administrator account.
            </p>
          </div>

          {user && !isAdmin && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-center justify-between gap-2">
              <span>Signed in as {user.email} (no admin claim).</span>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="font-bold underline shrink-0"
              >
                Sign Out
              </button>
            </div>
          )}

          {authError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
              {authError}
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Admin Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Password
              </label>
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

  const completedCount = enrollments.filter((e) => e.status === 'workbook_complete').length;
  const completionRate =
    enrollments.length > 0 ? Math.round((completedCount / enrollments.length) * 100) : 0;
  const catalogList = Object.values(BADGE_CATALOG);
  const eagleCount = catalogList.filter((b) => b.isEagleRequired).length;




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
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">Admin Panel &amp; Controls</h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                <ShieldCheck className="h-3 w-3" /> {user.email}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Platform oversight, share-link moderation, and announcement controls with youth data minimization.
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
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
            <div className="font-bold">Privacy &amp; Data Minimization Boundary Active</div>
            <p className="text-emerald-900/90 leading-relaxed">
              <span className="font-semibold">Visible here:</span> Account roster, troop numbers, badge enrollment counts, completion rates, active share-link status, and audit logs.{' '}
              <span className="font-semibold">Blocked at database level:</span> Individual requirement answers, financial budgets, counselor contact info, and uploaded files.
            </p>
          </div>
        </div>

        {dataError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-700">
            {dataError}
          </div>
        )}

        {/* 5 KPI Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Users className="h-3.5 w-3.5 text-emerald-700" /> Accounts
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900">
              {loadingData ? '—' : users.length}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Registered users</div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Award className="h-3.5 w-3.5 text-emerald-700" /> Workbooks
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900">
              {loadingData ? '—' : enrollments.length}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Total enrolled</div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" /> Completed
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900">
              {loadingData ? '—' : completedCount}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">{completionRate}% completion rate</div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Link2 className="h-3.5 w-3.5 text-emerald-700" /> Share Links
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900">
              {loadingData ? '—' : activeShareRows.length}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Live read-only links</div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 col-span-2 sm:col-span-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Layers className="h-3.5 w-3.5 text-emerald-700" /> Catalog
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900">{catalogList.length}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">{eagleCount} Eagle-required</div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
          {(
            [
              { id: 'overview', label: 'Overview & Controls', icon: Sliders },
              { id: 'users', label: `Users & Workbooks (${users.length})`, icon: UserCog },
              { id: 'shares', label: `Live Share Links (${activeShareRows.length})`, icon: Link2 },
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
              <h2 className="text-sm font-bold text-slate-900">Merit Badge Catalog &amp; Completion</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {badgeStats.map(({ badge, total, completed, shared, pct }) => (
                  <div
                    key={badge.id}
                    className="rounded-xl border border-slate-200 p-4 space-y-3"
                  >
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
                          Slug: <code className="font-mono">/badges/{badge.id}</code>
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
                      <span>Version {badge.activeVersion}</span>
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
                  <h2 className="text-base font-semibold text-slate-900">Unit / Troop Activity Summary</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Search or browse troops matched to their registered Scouting America council.
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                  Showing {filteredTroopCouncilSummary.length} of {troopCouncilSummary.length}{' '}
                  {troopCouncilSummary.length === 1 ? 'unit' : 'units'}
                </span>
              </div>

              {/* Search & Council Filter Toolbar */}
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={troopSearchQuery}
                    onChange={(e) => setTroopSearchQuery(e.target.value)}
                    placeholder="Search by troop #, council, or scout name..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  />
                  {troopSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setTroopSearchQuery('')}
                      aria-label="Clear unit search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <select
                  value={selectedCouncilFilter}
                  onChange={(e) => setSelectedCouncilFilter(e.target.value)}
                  aria-label="Filter by council"
                  className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-700 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 sm:max-w-xs"
                >
                  <option value="ALL">All Councils ({troopCouncilSummary.length})</option>
                  {availableCouncils.map((councilName) => (
                    <option key={councilName} value={councilName}>
                      {councilName}
                    </option>
                  ))}
                  <option value="NONE">No Council Set</option>
                </select>
              </div>

              {/* Compact Scrollable Unit Directory */}
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {filteredTroopCouncilSummary.length > 0 ? (
                  filteredTroopCouncilSummary.map((group) => (
                    <div
                      key={group.key}
                      className="flex flex-col justify-between gap-2 px-4 py-3 transition-colors hover:bg-slate-50/80 sm:flex-row sm:items-center sm:gap-4"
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
                        {group.scoutNames.length > 0 && (
                          <p className="mt-1 truncate text-xs text-slate-500">
                            Scouts: {group.scoutNames.join(', ')}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 self-start sm:self-center">
                        <span className="inline-block whitespace-nowrap rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                          {group.userCount} {group.userCount === 1 ? 'scout' : 'scouts'} • {group.workbookCount}{' '}
                          {group.workbookCount === 1 ? 'workbook' : 'workbooks'}
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="px-4 py-6 text-center text-xs text-slate-500">
                    No troops or councils match your search.{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setTroopSearchQuery('');
                        setSelectedCouncilFilter('ALL');
                      }}
                      className="font-semibold text-emerald-700 hover:underline"
                    >
                      Reset filters
                    </button>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: USERS & WORKBOOKS MANAGEMENT */}
        {activeTab === 'users' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'with_workbooks', label: 'With Workbooks' },
                    { id: 'no_workbooks', label: 'No Workbooks' },
                    { id: 'incomplete_profile', label: 'Incomplete Profile' },
                  ] as { id: UserFilter; label: string }[]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setUserFilter(f.id)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      userFilter === f.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search name, email, troop, UID..."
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
                    <th className="px-3.5 py-2.5 font-bold">Account</th>
                    <th className="px-3.5 py-2.5 font-bold">Troop / Unit</th>
                    <th className="px-3.5 py-2.5 font-bold">Enrolled Workbooks</th>
                    <th className="px-3.5 py-2.5 font-bold">Joined</th>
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
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3.5 py-6 text-center text-slate-400">
                        No matching user accounts.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const uEnrs = enrollments.filter((e) => e.uid === u.uid);
                      return (
                        <tr key={u.uid} className="align-top hover:bg-slate-50/70">
                          <td className="px-3.5 py-3">
                            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                              <span>{u.name}</span>
                              {u.uid === user.uid && (
                                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                  You
                                </span>
                              )}
                            </div>
                            {u.email && <div className="text-[11px] text-slate-500">{u.email}</div>}
                            <button
                              type="button"
                              onClick={() => copyText(u.uid, u.uid)}
                              className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-slate-400 hover:text-slate-700"
                            >
                              {u.uid.slice(0, 12)}...
                              {copiedId === u.uid ? (
                                <Check className="h-2.5 w-2.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-2.5 w-2.5" />
                              )}
                            </button>
                          </td>
                          <td className="px-3.5 py-3 text-slate-700">
                            {u.troopNumber ? `Troop ${u.troopNumber}` : '—'}
                            {u.council && (
                              <div className="text-[11px] text-slate-400">{u.council}</div>
                            )}
                          </td>
                          <td className="px-3.5 py-3">
                            {uEnrs.length === 0 ? (
                              <span className="text-slate-400">No workbooks</span>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {uEnrs.map((e) => {
                                  const bName = BADGE_CATALOG[e.badgeId]?.name || e.badgeId;
                                  return (
                                    <span
                                      key={e.id}
                                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-800"
                                    >
                                      {bName}
                                      {e.status === 'workbook_complete' && (
                                        <span className="text-emerald-700 font-bold">✓</span>
                                      )}
                                      {e.shareEnabled && (
                                        <span className="text-amber-700 font-bold">• Shared</span>
                                      )}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-3 text-slate-500">{u.createdAt || '—'}</td>
                          <td className="px-3.5 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedUserUid(u.uid)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-emerald-600 hover:text-emerald-800"
                            >
                              <UserCog className="h-3.5 w-3.5" /> Manage
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 3: LIVE SHARE LINKS MODERATION */}
        {activeTab === 'shares' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Active Read-Only Share Links</h2>
                <p className="text-xs text-slate-500">
                  Moderate public <code className="font-mono">/share/:shareId</code> links without viewing private workbook content.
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

        {/* TAB 4: AUDIT LOG */}
        {activeTab === 'audit' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Immutable Admin Action Log</h2>
                <p className="text-xs text-slate-500">
                  Records every administrative action for accountability and compliance.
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
                No admin actions recorded yet. Actions taken in this panel will appear here automatically.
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
                        <td className="px-3.5 py-2.5 text-slate-500">{log.createdAt || 'Just now'}</td>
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
                  <span>Edit / Reset Scout Profile</span>
                </button>
                <p className="text-xs text-slate-500">
                  {selectedUser.email || 'No email'} • UID: <code className="font-mono">{selectedUser.uid}</code>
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

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-slate-400 text-[11px]">Troop / Unit</div>
                <div className="font-semibold text-slate-800 mt-0.5">
                  {selectedUser.troopNumber ? `Troop ${selectedUser.troopNumber}` : 'Not set'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-slate-400 text-[11px]">Council</div>
                <div className="font-semibold text-slate-800 mt-0.5">
                  {selectedUser.council || 'Not set'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 col-span-2 sm:col-span-1">
                <div className="text-slate-400 text-[11px]">Joined</div>
                <div className="font-semibold text-slate-800 mt-0.5">
                  {selectedUser.createdAt || '—'}
                </div>
              </div>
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
                  <RotateCcw className="h-3.5 w-3.5" /> Reset Optional Profile Fields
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
                  Type <code className="font-mono font-bold text-rose-700">{confirmDialog.requireTypedText}</code> to confirm:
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
                  <h3 className="text-base font-bold text-slate-900">Edit or Reset Scout Profile</h3>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Account: <span className="font-medium text-slate-700">{editingProfileUser.email || editingProfileUser.uid}</span>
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
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  {editProfileError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Account Type / Role
                </label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as any)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                >
                  <option value="scout">Scout</option>
                  <option value="counselor">Counselor (Merit Badge Counselor)</option>
                  <option value="parent">Parent / Guardian</option>
                  <option value="other">Adult Leader (Other Adult)</option>
                  <option value="admin">Admin (Full Platform Access)</option>
                </select>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">First Name *</label>
                  <button
                    type="button"
                    onClick={() => setEditFirstName('Scout')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-emerald-700"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset to &ldquo;Scout&rdquo;
                  </button>
                </div>
                <input
                  type="text"
                  value={editFirstName}
                  onChange={(e) => setEditFirstName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  required
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">Last Name (Optional)</label>
                  <button
                    type="button"
                    onClick={() => setEditLastName('')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                </div>
                <input
                  type="text"
                  value={editLastName}
                  onChange={(e) => setEditLastName(e.target.value)}
                  placeholder="Cleared / Not set"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">Troop Number (Optional)</label>
                    <button
                      type="button"
                      onClick={() => setEditTroopNumber('')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset
                    </button>
                  </div>
                  <input
                    type="text"
                    value={editTroopNumber}
                    onChange={(e) => setEditTroopNumber(e.target.value)}
                    placeholder="e.g., 399"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">Council (Optional)</label>
                    <button
                      type="button"
                      onClick={() => setEditCouncil('')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset
                    </button>
                  </div>
                  <CouncilAutocomplete
                    id="admin-edit-council"
                    value={editCouncil}
                    onChange={setEditCouncil}
                    placeholder="Search council or state..."
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">Member ID (Optional)</label>
                  <button
                    type="button"
                    onClick={() => setEditMemberId('')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                </div>
                <input
                  type="text"
                  value={editMemberId}
                  onChange={(e) => setEditMemberId(e.target.value)}
                  placeholder="Cleared / Not set"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={resetAllOptionalProfileFields}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset All Optional Fields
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
                    {savingUserProfile ? 'Saving...' : 'Save Profile Changes'}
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
