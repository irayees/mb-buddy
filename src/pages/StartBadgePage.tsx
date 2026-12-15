import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Search,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { BADGE_CATALOG, BADGE_CATEGORIES, BADGE_LIST } from '../data/badges';
import { db } from '../firebase/config';
import { useAuth } from '../hooks/useAuth';
import { createEnrollment } from '../services/enrollmentService';
import { BadgeDefinition } from '../types/badge';
import { BadgeArtwork } from '../components/BadgeArtwork';
import { normalizeBadgeId } from '../utils/badgeMatching';

interface ConnectedCounselorOption {
  id: string;
  counselorUid: string;
  counselorName: string;
  counselorEmail?: string;
  counselorMemberId?: string;
  assignedBadgeIds: string[];
  taughtBadges: string[];
}

export function StartBadgePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [step, setStep] = useState<'pick' | 'detail'>('pick');
  const [selectedBadge, setSelectedBadge] = useState<BadgeDefinition | null>(null);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [startedBadgeIds, setStartedBadgeIds] = useState<Set<string>>(new Set());

  const [connectedCounselors, setConnectedCounselors] = useState<ConnectedCounselorOption[]>([]);
  const [counselorMode, setCounselorMode] = useState<'connected' | 'manual' | 'later'>('later');
  const [selectedConnId, setSelectedConnId] = useState<string>('');
  const [cName, setCName] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Subscribe to Scout's existing started workbooks to prevent duplicates
  useEffect(() => {
    if (!user?.uid) {
      setStartedBadgeIds(new Set());
      return;
    }
    const unsub = onSnapshot(
      collection(db, 'users', user.uid, 'enrollments'),
      (snap) => {
        const next = new Set<string>();
        snap.docs.forEach((d) => {
          const raw = d.data() as { badgeId?: string };
          const norm = normalizeBadgeId(raw.badgeId || d.id);
          if (norm) next.add(norm);
        });
        setStartedBadgeIds(next);
      },
      () => {}
    );
    return () => unsub();
  }, [user?.uid]);

  // Support direct link /badges/start?badge=<slug>
  useEffect(() => {
    const paramBadge = searchParams.get('badge');
    if (!paramBadge) return;
    const norm = normalizeBadgeId(paramBadge);
    const found = BADGE_CATALOG[norm];
    if (found) {
      setSelectedBadge(found);
      setStep('detail');
    }
  }, [searchParams]);

  // Subscribe to Scout's active connected counselors and fetch their taughtBadges
  useEffect(() => {
    if (!user?.uid) return;
    const q = query(
      collection(db, 'counselorConnections'),
      where('scoutUid', '==', user.uid)
    );
    const unsub = onSnapshot(
      q,
      async (snap) => {
        const activeDocs = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) }))
          .filter((c) => c.status === 'active' && c.counselorUid);

        const enriched = await Promise.all(
          activeDocs.map(async (c) => {
            let taughtBadges: string[] = [];
            try {
              const uSnap = await getDoc(doc(db, 'users', c.counselorUid));
              if (uSnap.exists()) {
                const uData = uSnap.data() as any;
                if (Array.isArray(uData.taughtBadges)) {
                  taughtBadges = uData.taughtBadges;
                }
              }
            } catch {
              // Ignore
            }
            const assignedSet = new Set<string>([
              ...(Array.isArray(c.assignedBadgeIds) ? c.assignedBadgeIds : []),
              ...(Array.isArray(c.badgeIds) ? c.badgeIds : []),
              ...(typeof c.badgeId === 'string' && c.badgeId ? [c.badgeId] : []),
            ]);
            return {
              id: c.id,
              counselorUid: c.counselorUid,
              counselorName: c.counselorName || 'Merit Badge Counselor',
              counselorEmail: c.counselorEmail || undefined,
              counselorMemberId: c.counselorMemberId || undefined,
              assignedBadgeIds: Array.from(assignedSet),
              taughtBadges,
            } as ConnectedCounselorOption;
          })
        );
        setConnectedCounselors(enriched);
      },
      () => {}
    );
    return () => unsub();
  }, [user?.uid]);

  // Sort connected counselors so ones registered for the selected badge appear first
  const sortedCounselors = useMemo(() => {
    if (!selectedBadge) return connectedCounselors;
    return [...connectedCounselors].sort((a, b) => {
      const aReg = a.taughtBadges.includes(selectedBadge.id) ? 1 : 0;
      const bReg = b.taughtBadges.includes(selectedBadge.id) ? 1 : 0;
      if (aReg !== bReg) return bReg - aReg;
      return a.counselorName.localeCompare(b.counselorName);
    });
  }, [connectedCounselors, selectedBadge]);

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

  const isSelectedBadgeAlreadyStarted = Boolean(
    selectedBadge && startedBadgeIds.has(normalizeBadgeId(selectedBadge.id))
  );

  const handleSelectBadge = (badge: BadgeDefinition) => {
    setSelectedBadge(badge);
    setStep('detail');
    if (connectedCounselors.length > 0) {
      const prelinked = connectedCounselors.find((c) => c.assignedBadgeIds.includes(badge.id));
      const registered = connectedCounselors.find((c) => c.taughtBadges.includes(badge.id));
      const pick = prelinked || registered;
      if (pick) {
        setCounselorMode('connected');
        setSelectedConnId(pick.id);
      } else {
        setCounselorMode('later');
        setSelectedConnId('');
      }
    } else {
      setCounselorMode('later');
      setSelectedConnId('');
    }
  };

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedBadge) return;
    if (startedBadgeIds.has(normalizeBadgeId(selectedBadge.id))) {
      navigate(`/badges/${selectedBadge.id}`);
      return;
    }
    setSubmitting(true);
    try {
      const chosenConn =
        counselorMode === 'connected'
          ? connectedCounselors.find((c) => c.id === selectedConnId) || null
          : null;

      const counselorPayload = chosenConn
        ? {
            hasCounselor: true,
            name: chosenConn.counselorName,
            email: chosenConn.counselorEmail,
          }
        : counselorMode === 'manual' && cName.trim()
        ? {
            hasCounselor: true,
            name: cName.trim(),
            email: cEmail.trim() || undefined,
            phone: cPhone.trim() || undefined,
          }
        : { hasCounselor: false, name: '' };

      await createEnrollment({
        uid: user.uid,
        badgeId: selectedBadge.id,
        requirementVersion: selectedBadge.activeVersion,
        counselor: counselorPayload,
        targetCompletionDate: targetDate || undefined,
      });

      if (chosenConn) {
        const nextIds = Array.from(new Set([...chosenConn.assignedBadgeIds, selectedBadge.id]));
        const nextNames = nextIds.map(
          (id) => BADGE_LIST.find((b) => b.id === id)?.name || id
        );
        await setDoc(
          doc(db, 'counselorConnections', chosenConn.id),
          {
            assignedBadgeIds: nextIds,
            assignedBadgeNames: nextNames,
            badgeIds: nextIds,
            badgeNames: nextNames,
            badgeId: selectedBadge.id,
            badgeName: selectedBadge.name,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});

        await setDoc(
          doc(db, 'users', user.uid, 'badges', selectedBadge.id),
          {
            badgeId: selectedBadge.id,
            badgeName: selectedBadge.name,
            counselorUid: chosenConn.counselorUid,
            counselorName: chosenConn.counselorName,
            counselorConnectionId: chosenConn.id,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});

        await addDoc(collection(db, 'notifications'), {
          recipientUid: chosenConn.counselorUid,
          type: 'badge_assigned',
          title: 'Scout Started Merit Badge',
          message: `${user.displayName || 'A Scout'} started ${selectedBadge.name} and assigned you as their Merit Badge Counselor.`,
          badgeId: selectedBadge.id,
          badgeName: selectedBadge.name,
          scoutUid: user.uid,
          counselorUid: chosenConn.counselorUid,
          targetUrl: `/counselor/scout/${user.uid}/badge/${selectedBadge.id}`,
          read: false,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }

      navigate(`/badges/${selectedBadge.id}`);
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
              Browse all {BADGE_LIST.length} merit badges—filter by Eagle Required, category, or search by keyword.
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
              <p className="text-sm font-semibold text-slate-800">No merit badges matched &quot;{search}&quot;</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelectedCategory('All');
                }}
                className="text-xs font-semibold text-emerald-700 underline"
              >
                Reset search &amp; filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
              {filteredBadges.map((badge) => {
                const alreadyStarted = startedBadgeIds.has(normalizeBadgeId(badge.id));
                return (
                  <button
                    key={badge.id}
                    type="button"
                    onClick={() => handleSelectBadge(badge)}
                    className={`flex flex-col items-center text-center rounded-2xl border p-4 shadow-xs transition relative ${
                      alreadyStarted
                        ? 'border-emerald-300 bg-emerald-50/30 hover:border-emerald-600'
                        : 'border-slate-200 bg-white hover:border-emerald-600'
                    }`}
                  >
                    {alreadyStarted && (
                      <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-0.5 rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        <CheckCircle2 className="h-2.5 w-2.5" /> Started
                      </span>
                    )}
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
                );
              })}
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
                <span className="font-bold">Counselor Supervision &amp; Safety Note: </span>
                {selectedBadge.safetyNotice}
              </div>
            </div>
          )}

          {isSelectedBadgeAlreadyStarted ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-5 space-y-3">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-emerald-950">Workbook Already Started</h2>
                  <p className="text-xs sm:text-sm text-emerald-900 leading-relaxed">
                    You already have a workbook started for{' '}
                    <span className="font-semibold">{selectedBadge.name}</span>. Only one workbook
                    can be active per merit badge.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Link
                  to={`/badges/${selectedBadge.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 transition"
                >
                  <span>Open Existing Workbook</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => setStep('pick')}
                  className="rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 transition"
                >
                  Choose Another Badge
                </button>
              </div>
            </div>
          ) : (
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

            <div className="space-y-2.5 pt-1">
              <span className="block text-sm font-semibold text-slate-900">
                Assign a Merit Badge Counselor
              </span>

              {sortedCounselors.length > 0 && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                    <UserCheck className="h-4 w-4 text-emerald-700" />
                    <span>Your Connected Merit Badge Counselors ({sortedCounselors.length})</span>
                  </div>
                  <div className="space-y-2">
                    {sortedCounselors.map((conn) => {
                      const isRegistered = conn.taughtBadges.includes(selectedBadge.id);
                      const isSelected = counselorMode === 'connected' && selectedConnId === conn.id;
                      return (
                        <button
                          key={conn.id}
                          type="button"
                          onClick={() => {
                            if (isSelected) {
                              setCounselorMode('later');
                              setSelectedConnId('');
                            } else {
                              setCounselorMode('connected');
                              setSelectedConnId(conn.id);
                            }
                          }}
                          className={`w-full flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-left transition ${
                            isSelected
                              ? 'border-emerald-700 bg-white ring-2 ring-emerald-600/20'
                              : 'border-slate-200 bg-white hover:border-emerald-400'
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold text-slate-900">
                                {conn.counselorName}
                              </span>
                              {isRegistered && (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                  Registered for {selectedBadge.name}
                                </span>
                              )}
                            </div>
                            {conn.counselorMemberId && (
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                Member ID #{conn.counselorMemberId}
                              </div>
                            )}
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                              isSelected
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {isSelected ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" /> Assigned
                              </>
                            ) : (
                              'Assign to This Badge'
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setCounselorMode('manual');
                    setSelectedConnId('');
                  }}
                  className={`rounded-xl border py-2.5 text-xs sm:text-sm font-semibold transition ${
                    counselorMode === 'manual'
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Enter contact manually
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCounselorMode('later');
                    setSelectedConnId('');
                  }}
                  className={`rounded-xl border py-2.5 text-xs sm:text-sm font-semibold transition ${
                    counselorMode === 'later'
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Add counselor later
                </button>
              </div>
            </div>

            {counselorMode === 'manual' && (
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
          )}
        </div>
      )}
    </div>
  );
}
