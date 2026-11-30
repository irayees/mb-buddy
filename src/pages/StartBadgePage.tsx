import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { BADGE_LIST } from '../data/badges';
import { useAuth } from '../hooks/useAuth';
import { createEnrollment } from '../services/enrollmentService';
import { BadgeDefinition } from '../types/badge';
import { BadgeArtwork } from '../components/BadgeArtwork';

export function StartBadgePage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [selectedBadge, setSelectedBadge] = useState<BadgeDefinition | null>(null);
  const [step, setStep] = useState<'select' | 'detail' | 'counselor'>('select');
  const [hasCounselor, setHasCounselor] = useState<boolean | null>(null);
  const [counselorName, setCounselorName] = useState('');
  const [counselorEmail, setCounselorEmail] = useState('');
  const [counselorPhone, setCounselorPhone] = useState('');
  const [creating, setCreating] = useState(false);

  const handleStartEnrollment = async (withCounselor: boolean) => {
    if (!user || !selectedBadge) return;
    setCreating(true);
    try {
      const enrollmentId = await createEnrollment({
        uid: user.uid,
        badgeId: selectedBadge.id,
        requirementVersion: selectedBadge.activeVersion,
        counselor: withCounselor
          ? {
              hasCounselor: true,
              name: counselorName.trim(),
              email: counselorEmail.trim() || undefined,
              phone: counselorPhone.trim() || undefined,
            }
          : { hasCounselor: false, name: '' },
      });
      navigate(`/badges/${enrollmentId}`);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => {
          if (step === 'counselor') setStep('detail');
          else if (step === 'detail') setStep('select');
          else navigate('/');
        }}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </button>

      {step === 'select' && (
        <div className="space-y-4">
          <h1 className="text-2xl font-bold text-slate-900">Start a Merit Badge</h1>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {BADGE_LIST.map((badge) => (
              <button
                key={badge.id}
                type="button"
                onClick={() => {
                  setSelectedBadge(badge);
                  setStep('detail');
                }}
                className="flex flex-col items-center text-center rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-emerald-600 transition"
              >
                <BadgeArtwork src={badge.imageUrl} alt={badge.name} size="lg" />
                <div className="mt-3 font-semibold text-slate-900">{badge.name}</div>
                <div className="mt-1 text-xs text-slate-500">Version {badge.activeVersion}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 'detail' && selectedBadge && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center gap-4">
            <BadgeArtwork src={selectedBadge.imageUrl} alt={selectedBadge.name} size="lg" />
            <div>
              <h1 className="text-xl font-bold text-slate-900">{selectedBadge.name}</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Requirement version: {selectedBadge.activeVersion}
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-700 leading-relaxed">{selectedBadge.description}</p>

          <button
            type="button"
            onClick={() => {
              setHasCounselor(null);
              setStep('counselor');
            }}
            className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            Start Merit Badge
          </button>
        </div>
      )}

      {step === 'counselor' && selectedBadge && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Do you already have a merit badge counselor?
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Optional. If entered, counselor details are included on your generated PDF workbook.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setHasCounselor(true)}
              className={`rounded-xl border py-3 text-sm font-semibold ${
                hasCounselor === true
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                  : 'border-slate-300 bg-white text-slate-800'
              }`}
            >
              YES
            </button>
            <button
              type="button"
              disabled={creating}
              onClick={() => handleStartEnrollment(false)}
              className="rounded-xl border border-slate-300 bg-white py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              NOT YET
            </button>
          </div>

          {hasCounselor === true && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <label className="block text-sm font-medium text-slate-700">
                Counselor name
                <input
                  type="text"
                  value={counselorName}
                  onChange={(e) => setCounselorName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Counselor email <span className="text-slate-400 font-normal">(optional)</span>
                <input
                  type="email"
                  value={counselorEmail}
                  onChange={(e) => setCounselorEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Counselor phone <span className="text-slate-400 font-normal">(optional)</span>
                <input
                  type="tel"
                  value={counselorPhone}
                  onChange={(e) => setCounselorPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
                />
              </label>

              <button
                type="button"
                disabled={creating}
                onClick={() => handleStartEnrollment(true)}
                className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
              >
                {creating ? 'Starting Workbook…' : 'Save & Open Workbook'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
