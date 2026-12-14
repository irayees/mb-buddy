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
  const activeRole = isAdmin ? (previewRole === 'admin' ? 'admin' : previewRole) : role;
  const [copiedMemberId, setCopiedMemberId] = useState(false);
  const [lastName, setLastName] = useState(profile.lastName ?? '');
  const [troopNumber, setTroopNumber] = useState(profile.troopNumber ?? '');
  const [council, setCouncil] = useState(profile.council ?? '');
  const [memberId, setMemberId] = useState(profile.memberId ?? '');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('saving');
    await saveScoutProfile(profile.uid, {
      firstName: firstName.trim(),
        role: isAdmin || profile?.role === 'admin' ? 'admin' : role,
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
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-800">Account Role</label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {USER_ROLE_OPTIONS.map((opt) => {
                const active = (isAdmin ? activeRole : role) === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                    if (isAdmin) {
                      setPreviewRole(opt.value as any);
                    } else {
                      setRole(opt.value as UserRole);
                    }
                  }}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                      active
                        ? 'border-emerald-600 bg-emerald-50/80 text-emerald-950 ring-1 ring-emerald-600'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.shortLabel}</div>
                    <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">{opt.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="profile-member-id" className="block text-sm font-medium text-slate-700">
              Scouting America Member ID
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="profile-member-id"
                type="text"
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                placeholder="e.g., 137482910"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
              {memberId.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(memberId.trim());
                    setCopiedMemberId(true);
                    setTimeout(() => setCopiedMemberId(false), 2000);
                  }}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {copiedMemberId ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy ID</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium text-slate-700">
            First name
            <input
              type="text"
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">Last name <span className="text-slate-400 font-normal">(optional)</span><input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
            />
          </label>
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
    </div>
  );

      setRole((profile.role as UserRole) || 'scout');}
