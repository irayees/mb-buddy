import { USER_ROLE_OPTIONS, type UserRole } from '../types/user';
import { CouncilAutocomplete } from '../components/CouncilAutocomplete';
import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { saveScoutProfile } from '../services/profileService';
import { ScoutProfile } from '../types/user';

interface OnboardingPageProps {
  existingProfile: ScoutProfile | null;
  onComplete: () => Promise<void>;
}

export function OnboardingPage({ existingProfile, onComplete }: OnboardingPageProps) {
  const { user } = useAuth();
  const [firstName, setFirstName] = useState(existingProfile?.firstName ?? '');
  const [role, setRole] = useState<UserRole>(() => {
    const saved = localStorage.getItem('mb_buddy_pending_role');
    return saved === 'counselor' || saved === 'parent' || saved === 'other' || saved === 'scout'
      ? saved
      : 'scout';
  });
  const [lastName, setLastName] = useState(existingProfile?.lastName ?? '');
  const [troopNumber, setTroopNumber] = useState(existingProfile?.troopNumber ?? '');
  const [council, setCouncil] = useState(existingProfile?.council ?? '');
  const [memberId, setMemberId] = useState(existingProfile?.memberId ?? '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await saveScoutProfile(
        user.uid,
        {
          firstName: firstName.trim(),
        role,
        memberId: memberId.trim() || undefined,
          lastName: (lastName ?? '').trim() || undefined,
          email: user.email ?? existingProfile?.email ?? '',
          troopNumber: (troopNumber ?? '').trim() || undefined,
          council: council.trim() || undefined,
          onboardingCompleted: true,
        },
        !existingProfile
      );
      await onComplete();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10 flex items-center justify-center">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-5"
      >
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-800">
              Account Role *
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {USER_ROLE_OPTIONS.map((opt) => {
                const selected = role === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setRole(opt.value)}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      selected
                        ? 'border-emerald-600 bg-emerald-50/80 ring-2 ring-emerald-600/20'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900">{opt.label}</div>
                    <p className="mt-0.5 text-xs text-slate-500">{opt.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="onboarding-member-id" className="block text-sm font-medium text-slate-700">
              Scouting America Member ID {role === 'scout' ? '(Recommended for Counselor lookup)' : '(Optional)'}
            </label>
            <input
              id="onboarding-member-id"
              type="text"
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              placeholder="e.g., 137482910"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
            <p className="mt-1 text-xs text-slate-500">
              {role === 'scout'
                ? 'Allows your Merit Badge Counselor to connect with you using your Member ID.'
                : 'Your BSA / Scouting America ID displayed on your membership card or Scoutbook.'}
            </p>
          </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900">Set Up Your Scout Profile</h1>
          <p className="mt-1 text-sm text-slate-600">
            This information appears on the header of your generated PDF workbooks. You can edit it anytime.
          </p>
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
            placeholder="e.g., 399"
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
            placeholder="Scouting member ID"
            value={memberId}
            onChange={(e) => setMemberId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
          />
        </label>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
        >
          {saving ? 'Saving Profile…' : 'Continue to Workbook'}
        </button>
      </form>
    </div>
  );
}
