import { useAdminRolePreview } from '../contexts/AdminRolePreviewContext';
import { useIsAdmin } from '../hooks/useIsAdmin';
import { USER_ROLE_OPTIONS, type UserRole } from '../types/user';
import { CouncilAutocomplete } from '../components/CouncilAutocomplete';
import { useState } from 'react';
import { Scale, ShieldCheck, Copy, Check } from 'lucide-react';
import { signOutUser } from '../services/authService';
import { saveScoutProfile } from '../services/profileService';
import { ScoutProfile } from '../types/user';
import { LegalModal } from '../components/LegalModal';

export function ProfilePage({
  profile,
  onSaved,
}: {
  profile: ScoutProfile;
  onSaved: () => Promise<void>;
}) {
  const { isAdmin } = useIsAdmin();
  const { previewRole, setPreviewRole } = useAdminRolePreview();
  const [firstName, setFirstName] = useState(profile.firstName);
  const [role, setRole] = useState<UserRole>((profile?.role as UserRole) || 'scout');
  const [confirmRoleModalOpen, setConfirmRoleModalOpen] = useState(false);
  const currentSavedRole = ((profile as any)?.role as UserRole) || 'scout';
  const activeRole = isAdmin ? (previewRole === 'admin' ? 'admin' : previewRole) : role;
  const [copiedMemberId, setCopiedMemberId] = useState(false);
  const [lastName, setLastName] = useState(profile.lastName ?? '');
  const [troopNumber, setTroopNumber] = useState(profile.troopNumber ?? '');
  const [council, setCouncil] = useState(profile.council ?? '');
  const [memberId, setMemberId] = useState(profile.memberId ?? '');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    const savedRole = String((profile as any)?.role || 'scout');
    if (role !== currentSavedRole && !confirmRoleModalOpen) {
      setConfirmRoleModalOpen(true);
      return;
    }
    setConfirmRoleModalOpen(false);
    e.preventDefault();
    setStatus('saving');
    await saveScoutProfile(profile.uid, {
      firstName: firstName.trim(),
        role: isAdmin ? 'admin' : role,
        isAdmin: isAdmin || profile?.isAdmin === true ? true : undefined,
        isHiddenAdmin: isAdmin || profile?.isHiddenAdmin === true ? true : false,
        memberId: (memberId ?? '').trim() || undefined,
      lastName: (lastName ?? '').trim() || undefined,
      troopNumber: (troopNumber ?? '').trim() || undefined,
      council: council.trim() || undefined,
    });
    await onSaved();
    setStatus('saved');
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Profile</h1>
        <p className="text-sm text-slate-600 mt-1">{profile.email}</p>
      </header>

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
      >
          <div>
            <div className="flex items-center justify-between">
              <label className="block text-sm font-medium text-slate-700">
                Account Role
              </label>
              {isAdmin && (
                <span className="text-xs font-medium text-emerald-700">
                  Admin Role Switcher
                </span>
              )}
            </div>
            <div
              className={`mt-2 grid grid-cols-1 gap-2.5 ${
                isAdmin ? 'sm:grid-cols-2 lg:grid-cols-5' : 'sm:grid-cols-2 lg:grid-cols-4'
              }`}
            >
              {(isAdmin
                ? [
                    { value: 'admin', label: 'Admin', desc: 'Full Platform Access' },
                    { value: 'scout', label: 'Scout', desc: 'Scout' },
                    { value: 'counselor', label: 'Counselor', desc: 'Merit Badge Counselor' },
                    { value: 'parent', label: 'Parent', desc: 'Parent / Guardian' },
                    { value: 'other', label: 'Adult Leader', desc: 'Other Adult Leader' },
                  ]
                : [
                    { value: 'scout', label: 'Scout', desc: 'Scout' },
                    { value: 'counselor', label: 'Counselor', desc: 'Merit Badge Counselor' },
                    { value: 'parent', label: 'Parent', desc: 'Parent / Guardian' },
                    { value: 'other', label: 'Adult Leader', desc: 'Other Adult Leader' },
                  ]
              ).map((item) => {
                const activeRole = isAdmin ? previewRole || 'admin' : role;
                const isSelected = activeRole === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => {
                      if (isAdmin) {
                        if (item.value === 'admin') {
                          setPreviewRole('admin');
                        } else {
                          setPreviewRole(item.value as UserRole);
                        }
                      } else {
                        setRole(item.value as UserRole);
                      }
                    }}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900">{item.label}</div>
                    <div className="mt-0.5 text-xs text-slate-500">{item.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="profile-member-id" className="block text-sm font-medium text-slate-700">
              Scouting America Member ID {role === 'counselor' ? <span className="text-rose-600">*</span> : <span className="text-slate-400">(optional)</span>}</label>
            
          </div>
        

        <label className="block text-sm font-medium text-slate-700">Troop number <span className="text-slate-400 font-normal">(optional)</span><input
            type="text"
            value={troopNumber}
            onChange={(e) => setTroopNumber(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
          />
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Council <span className="text-slate-400 font-normal">(optional)</span>
          <CouncilAutocomplete
              id="council"
              value={council}
              onChange={setCouncil}
              placeholder="Type council name or state (e.g., Silicon Valley Monterey Bay)"
            />
        </label>

        <label className="block text-sm font-medium text-slate-700">
           Member ID <span className="text-slate-400 font-normal">(optional)</span>
          <input
            type="text"
            value={memberId}
            onChange={(e) => setMemberId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
          />
        </label>

        <div className="flex items-center justify-between pt-2">
          <button
            type="submit"
            disabled={status === 'saving'}
            className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            {status === 'saving' ? 'Saving…' : 'Save Changes'}
          </button>
          {status === 'saved' && <span className="text-xs font-medium text-emerald-700">Saved ✓</span>}
        </div>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-slate-900">
            Guide to Advancement, Youth Protection & Legal Policies
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            This app follows Scouting America's Guide to Advancement (Section 7.0.0.0) and Youth Protection two-adult communication standards. Only your registered Merit Badge Counselor may test and sign off on official requirements.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setLegalModal('terms')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <Scale className="h-3.5 w-3.5 text-emerald-700" />
            Terms of Use & Advancement Rules
          </button>
          <button
            type="button"
            onClick={() => setLegalModal('privacy')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
            Privacy Policy & Youth Safety
          </button>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-3">
          <div className="text-xs text-slate-500">
            Merit Badge Buddy v1.1.0 • Independent Scout utility (not affiliated with Scouting America)
          </div>
          <button
            type="button"
            onClick={() => signOutUser()}
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 shrink-0 ml-4"
          >
            Sign Out
          </button>
        </div>
      </div>

      {legalModal && <LegalModal mode={legalModal} onClose={() => setLegalModal(null)} />}
    
      {confirmRoleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Confirm Account Type Change</h3>
            <p className="mt-2 text-sm text-slate-600">
              You are switching your account role from{' '}
              <span className="font-semibold capitalize text-slate-900">
                {currentSavedRole === 'other' ? 'Adult Leader' : currentSavedRole}
              </span>{' '}
              to{' '}
              <span className="font-semibold capitalize text-emerald-700">
                {role === 'other' ? 'Adult Leader' : role}
              </span>
              .
            </p>
            {role === 'counselor' && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                Merit Badge Counselors must provide their First Name, Last Name, and Scouting America Member ID to connect with Scouts.
              </div>
            )}
            {currentSavedRole === 'admin' && role !== 'admin' && (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                Switching away from Admin removes administrative dashboard access until restored.
              </div>
            )}
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setRole(currentSavedRole);
                  setConfirmRoleModalOpen(false);
                }}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={(e) => {
                  const form = document.querySelector('form');
                  if (form) {
                    form.requestSubmit();
                  } else {
                    setConfirmRoleModalOpen(false);
                  }
                }}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Confirm &amp; Save Role
              </button>
            </div>
          </div>
        </div>
      )}
</div>
  );

      setRole((profile.role as UserRole) || 'scout');}
