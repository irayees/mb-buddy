import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { CheckCircle2, LogOut, ShieldCheck, User } from 'lucide-react';
import { auth, db } from '../firebase/config';
import { CouncilAutocomplete } from '../components/CouncilAutocomplete';
import { useIsAdmin } from '../hooks/useIsAdmin';
import type { ScoutProfile, UserRole } from '../types/user';

export interface ProfilePageProps {
  onSaved?: () => void | Promise<void>;
  profile?: ScoutProfile | null;
  onComplete?: () => void | Promise<void>;
  onUpdate?: () => void | Promise<void>;
}

const ROLE_OPTIONS: Array<{
  value: UserRole;
  title: string;
  subtitle: string;
  adminOnly?: boolean;
}> = [
  { value: 'admin', title: 'Admin', subtitle: 'Full Platform Access', adminOnly: true },
  { value: 'scout', title: 'Scout', subtitle: 'Scout' },
  { value: 'counselor', title: 'Counselor', subtitle: 'Merit Badge Counselor' },
  { value: 'parent', title: 'Parent', subtitle: 'Parent / Guardian' },
  { value: 'other', title: 'Adult Leader', subtitle: 'Other Adult Leader' },
];

function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case 'admin':
      return 'Admin';
    case 'counselor':
      return 'Merit Badge Counselor';
    case 'parent':
      return 'Parent / Guardian';
    case 'other':
      return 'Adult Leader';
    default:
      return 'Scout';
  }
}

export function ProfilePage({
  profile: propProfile,
  onSaved,
  onComplete,
  onUpdate,
}: ProfilePageProps) {
  const { isAdmin } = useIsAdmin();
  const [liveProfile, setLiveProfile] = useState<ScoutProfile | null>(propProfile ?? null);
  const [uid, setUid] = useState<string | null>(propProfile?.uid ?? auth.currentUser?.uid ?? null);
  const [email, setEmail] = useState<string>(propProfile?.email ?? auth.currentUser?.email ?? '');

  const profile = liveProfile ?? propProfile ?? null;

  const [firstName, setFirstName] = useState<string>(profile?.firstName ?? '');
  const [lastName, setLastName] = useState<string>(profile?.lastName ?? '');
  const [troopNumber, setTroopNumber] = useState<string>(profile?.troopNumber ?? '');
  const [council, setCouncil] = useState<string>(profile?.council ?? '');
  const [memberId, setMemberId] = useState<string>(profile?.memberId ?? '');
  const [role, setRole] = useState<UserRole>((profile?.role as UserRole) || 'scout');
  const [savedRole, setSavedRole] = useState<UserRole>((profile?.role as UserRole) || 'scout');

  const [initializedUid, setInitializedUid] = useState<string | null>(null);
  const [confirmRoleModalOpen, setConfirmRoleModalOpen] = useState(false);
  const [roleValidationError, setRoleValidationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUid(u?.uid ?? null);
      if (u?.email) setEmail(u.email);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!uid) return;
    const unsub = onSnapshot(doc(db, 'users', uid), (snap) => {
      if (snap.exists()) {
        setLiveProfile({ uid: snap.id, ...(snap.data() as any) });
      }
    });
    return () => unsub();
  }, [uid]);

  // Populate form fields once when the user's profile loads so in-progress edits
  // and the role confirmation modal are never overwritten mid-edit.
  useEffect(() => {
    const activeUid = profile?.uid || uid;
    if (!activeUid || !profile || initializedUid === activeUid) return;

    setFirstName(profile.firstName ?? '');
    setLastName(profile.lastName ?? '');
    setTroopNumber(profile.troopNumber ?? '');
    setCouncil(profile.council ?? '');
    setMemberId(profile.memberId ?? '');
    const initialRole = (profile.role as UserRole) || 'scout';
    setRole(initialRole);
    setSavedRole(initialRole);
    setInitializedUid(activeUid);
  }, [profile, uid, initializedUid]);

  const visibleRoleOptions = ROLE_OPTIONS.filter(
    (opt) => !opt.adminOnly || isAdmin || savedRole === 'admin'
  );

  async function executeProfileSave(targetRole: UserRole) {
    const targetUid = uid || profile?.uid || auth.currentUser?.uid;
    if (!targetUid) {
      setRoleValidationError('You must be signed in to save profile changes.');
      return;
    }

    setRoleValidationError(null);
    setSaving(true);
    setSaved(false);

    try {
      const keepAdmin = isAdmin || targetRole === 'admin';
      await setDoc(
        doc(db, 'users', targetUid),
        {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          troopNumber: troopNumber.trim(),
          council: council.trim(),
          memberId: memberId.trim(),
          role: targetRole,
          isAdmin: keepAdmin,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

      setRole(targetRole);
      setSavedRole(targetRole);
      setConfirmRoleModalOpen(false);
      setSaved(true);

      if (typeof onSaved === 'function') await onSaved();
      if (typeof onComplete === 'function') await onComplete();
      if (typeof onUpdate === 'function') await onUpdate();
    } catch (err: any) {
      setRoleValidationError(err?.message || 'Failed to save profile changes.');
    } finally {
      setSaving(false);
    }
  }

  function handleSaveClick() {
    setRoleValidationError(null);
    setSaved(false);

    if (role === 'counselor') {
      if (!firstName.trim() || !lastName.trim()) {
        setRoleValidationError(
          'First Name and Last Name are required to set your account type to Merit Badge Counselor.'
        );
        return;
      }
      if (!memberId.trim()) {
        setRoleValidationError(
          'Scouting America Member ID is required to set your account type to Merit Badge Counselor.'
        );
        return;
      }
    }

    if (role !== savedRole) {
      setConfirmRoleModalOpen(true);
      return;
    }

    void executeProfileSave(role);
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Account &amp; Scouting Profile</h1>
              <p className="text-xs text-slate-500">{email || profile?.email || 'Signed-in member'}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSaveClick();
          }}
          className="mt-6 space-y-5"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="firstName" className="block text-sm font-medium text-slate-700">
                First name
              </label>
              <input
                id="firstName"
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="First name"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div>
              <label htmlFor="lastName" className="block text-sm font-medium text-slate-700">
                Last name{' '}
                <span className="font-normal text-slate-400">
                  {role === 'counselor' ? '(required for Counselors)' : '(optional)'}
                </span>
              </label>
              <input
                id="lastName"
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Last name"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-sm font-medium text-slate-700">Account Role</label>
              {(isAdmin || savedRole === 'admin') && (
                <span className="text-xs font-semibold text-emerald-700">Admin Role Switcher</span>
              )}
            </div>

            <div
              className={`mt-2 grid grid-cols-1 gap-2.5 ${
                visibleRoleOptions.length >= 5
                  ? 'sm:grid-cols-2 lg:grid-cols-5'
                  : 'sm:grid-cols-2 lg:grid-cols-4'
              }`}
            >
              {visibleRoleOptions.map((option) => {
                const selected = role === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      setRole(option.value);
                      setRoleValidationError(null);
                      setSaved(false);
                    }}
                    className={`rounded-xl border p-3.5 text-left transition ${
                      selected
                        ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <div className="text-sm font-bold text-slate-900">{option.title}</div>
                    <div className="mt-0.5 text-xs text-slate-500">{option.subtitle}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="memberId" className="block text-sm font-medium text-slate-700">
              Scouting America Member ID{' '}
              <span className="font-normal text-slate-400">
                {role === 'counselor' ? '(required for Merit Badge Counselors)' : '(optional)'}
              </span>
            </label>
            <input
              id="memberId"
              type="text"
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              placeholder="e.g., 137482910"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div>
            <label htmlFor="troopNumber" className="block text-sm font-medium text-slate-700">
              Troop number <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="troopNumber"
              type="text"
              value={troopNumber}
              onChange={(e) => setTroopNumber(e.target.value)}
              placeholder="e.g., 101"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div>
            <label htmlFor="council" className="block text-sm font-medium text-slate-700">
              Council <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <div className="mt-1.5">
              <CouncilAutocomplete
                id="council"
                value={council}
                onChange={setCouncil}
                placeholder="Type council name or state (e.g., Silicon Valley Monterey Bay)"
              />
            </div>
          </div>

          {roleValidationError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
              {roleValidationError}
            </div>
          )}

          {saved && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>Profile changes saved.</span>
            </div>
          )}

          <div className="pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveClick}
              className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-2xs hover:bg-emerald-800 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-500">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
        <p>
          Merit Badge Buddy is an independent companion workbook tool and follows Scouting America&apos;s Guide to Advancement.
        </p>
      </div>

      {confirmRoleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Confirm Account Type Change</h3>
            <p className="mt-2 text-sm text-slate-600">
              Are you sure you want to switch your account type from{' '}
              <span className="font-semibold text-slate-900">{formatRoleLabel(savedRole)}</span> to{' '}
              <span className="font-semibold text-emerald-700">{formatRoleLabel(role)}</span>?
            </p>
            {role === 'counselor' && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                As a Merit Badge Counselor, you will select the badges you counsel and connect with Scouts using their Scouting America Member ID.
              </div>
            )}
            {roleValidationError && (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {roleValidationError}
              </div>
            )}
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setRole(savedRole);
                  setRoleValidationError(null);
                  setConfirmRoleModalOpen(false);
                }}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void executeProfileSave(role)}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Confirm & Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
