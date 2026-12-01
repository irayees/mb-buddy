import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Award, Calendar, ExternalLink, Search, ShieldAlert } from 'lucide-react';
import { BADGE_CATEGORIES, BADGE_LIST } from '../data/badges';
import { useAuth } from '../hooks/useAuth';
import { createEnrollment } from '../services/enrollmentService';
import { BadgeDefinition } from '../types/badge';
import { BadgeArtwork } from '../components/BadgeArtwork';

export function StartBadgePage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<'pick' | 'detail'>('pick');
  const [selectedBadge, setSelectedBadge] = useState<BadgeDefinition | null>(null);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const [hasCounselor, setHasCounselor] = useState(false);
  const [cName, setCName] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filteredBadges = useMemo(() => {
    const q = search.trim().toLowerCase();
    return BADGE_LIST.filter((badge) => {
      if (selectedCategory === 'Eagle Required' && !badge.isEagleRequired) return false;
      if (
        selectedCategory !== 'All' &&
        selectedCategory !== 'Eagle Required' &&
        badge.category !== selectedCategory
      ) {
        return false;
      }
      if (!q) return true;
      return (
        badge.name.toLowerCase().includes(q) ||
        badge.description.toLowerCase().includes(q) ||
        (badge.category ?? '').toLowerCase().includes(q)
      );
    });
  }, [search, selectedCategory]);

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedBadge) return;
    setSubmitting(true);
    try {
      const id = await createEnrollment({
        uid: user.uid,
        badgeId: selectedBadge.id,
        requirementVersion: selectedBadge.activeVersion,
        counselor: hasCounselor
          ? {
              hasCounselor: true,
              name: cName.trim(),
              email: cEmail.trim() || undefined,
              phone: cPhone.trim() || undefined,
            }
          : { hasCounselor: false, name: '' },
        targetCompletionDate: targetDate || undefined,
      });
      navigate(`/badges/${id}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        {step === 'detail' ? (
          <button
            type="button"
            onClick={() => setStep('pick')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" /> All Merit Badges
          </button>
        ) : (
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
        )}
      </div>

      {step === 'pick' && (
        <>
          <header>
            <h1 className="text-2xl font-bold text-slate-900">Start a Merit Badge</h1>
            <p className="text-sm text-slate-600 mt-1">
              Browse all {BADGE_LIST.length} Scouting America merit badges—filter by Eagle Required, category, or search by keyword.
            </p>
          </header>

          <div className="space-y-3">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search any merit badge (e.g., Camping, First Aid, Robotics, Cooking)..."
                className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {BADGE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    selectedCategory === cat
                      ? 'bg-emerald-700 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="text-xs font-medium text-slate-500">
            Showing {filteredBadges.length} of {BADGE_LIST.length} merit badges
          </div>

          {filteredBadges.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800">No merit badges matched "{search}"</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelectedCategory('All');
                }}
                className="text-xs font-semibold text-emerald-700 underline"
              >
                Reset search & filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
              {filteredBadges.map((badge) => (
                <button
                  key={badge.id}
                  type="button"
                  onClick={() => {
                    setSelectedBadge(badge);
                    setStep('detail');
                  }}
                  className="flex flex-col items-center text-center rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-emerald-600 transition relative"
                >
                  {badge.isEagleRequired && (
                    <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-0.5 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      <Award className="h-2.5 w-2.5" /> Eagle
                    </span>
                  )}
                  <BadgeArtwork
                    src={badge.imageUrl}
                    alt={badge.name}
                    size="lg"
                    isEagleRequired={badge.isEagleRequired}
                  />
                  <div className="mt-3 font-semibold text-sm text-slate-900 leading-snug">
                    {badge.name}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">{badge.category}</div>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {step === 'detail' && selectedBadge && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-start gap-4">
            <BadgeArtwork
              src={selectedBadge.imageUrl}
              alt={selectedBadge.name}
              size="lg"
              isEagleRequired={selectedBadge.isEagleRequired}
            />
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900">{selectedBadge.name}</h1>
                {selectedBadge.isEagleRequired && (
                  <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                    Eagle Required{selectedBadge.eagleOptionGroup ? ` (${selectedBadge.eagleOptionGroup})` : ''}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Requirement version: {selectedBadge.activeVersion} • {selectedBadge.category}
              </p>
              {selectedBadge.officialPageUrl && (
                <a
                  href={selectedBadge.officialPageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  View Official Requirements on Scouting.org <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>

          <p className="text-sm text-slate-700 leading-relaxed">{selectedBadge.description}</p>

          {selectedBadge.safetyNotice && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
              <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Counselor Supervision & Safety Note: </span>
                {selectedBadge.safetyNotice}
              </div>
            </div>
          )}

          <form onSubmit={handleStart} className="space-y-4 border-t border-slate-100 pt-4">
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-slate-900">
                Target Finish Date <span className="text-slate-400 font-normal">(optional — helps pace your work)</span>
              </label>
              <div className="relative max-w-xs">
                <Calendar className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <span className="block text-sm font-semibold text-slate-900">
                Do you already have a Merit Badge Counselor?
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setHasCounselor(true)}
                  className={`rounded-xl border py-2.5 text-sm font-semibold transition ${
                    hasCounselor
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  Yes, enter info
                </button>
                <button
                  type="button"
                  onClick={() => setHasCounselor(false)}
                  className={`rounded-xl border py-2.5 text-sm font-semibold transition ${
                    !hasCounselor
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  Add later
                </button>
              </div>
            </div>

            {hasCounselor && (
              <div className="space-y-3 rounded-xl bg-slate-50 p-4 border border-slate-200">
                <input
                  type="text"
                  required
                  placeholder="Counselor full name"
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="email"
                    placeholder="Counselor email (optional)"
                    value={cEmail}
                    onChange={(e) => setCEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                  />
                  <input
                    type="tel"
                    placeholder="Counselor phone (optional)"
                    value={cPhone}
                    onChange={(e) => setCPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  Youth Protection Reminder: Always copy a parent/guardian or second registered adult when messaging your counselor.
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-emerald-700 py-3.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {submitting ? 'Creating Workbook…' : `Start ${selectedBadge.name} Workbook`}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
