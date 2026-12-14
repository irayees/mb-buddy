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
          lastName: lastName.trim() || undefined,
          email: user.email ?? existingProfile?.email ?? '',
          troopNumber: troopNumber.trim() || undefined,
          council: council.trim() || undefined,
          memberId: memberId.trim() || undefined,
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
              required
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
          <input
            type="text"
            placeholder="e.g., Silicon Valley Monterey Bay Council"
            value={council}
            onChange={(e) => setCouncil(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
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
