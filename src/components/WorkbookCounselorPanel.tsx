import React, { useEffect, useState } from 'react';
import {
  ConnectionRequest,
  sendCounselorBadgeRequest,
  submitWorkbookForReview,
  subscribeToUserRequests,
} from '../lib/connections';

interface WorkbookCounselorPanelProps {
  scoutUid: string;
  scoutName: string;
  scoutEmail?: string;
  scoutMemberId?: string;
  badgeId: string;
  badgeName: string;
}

export const WorkbookCounselorPanel: React.FC<WorkbookCounselorPanelProps> = ({
  scoutUid,
  scoutName,
  scoutEmail,
  scoutMemberId,
  badgeId,
  badgeName,
}) => {
  const [method, setMethod] = useState<'memberId' | 'email'>('memberId');
  const [counselorName, setCounselorName] = useState('');
  const [counselorMemberId, setCounselorMemberId] = useState('');
  const [counselorEmail, setCounselorEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [reviewNote, setReviewNote] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [badgeRequests, setBadgeRequests] = useState<ConnectionRequest[]>([]);

  useEffect(() => {
    return subscribeToUserRequests(scoutUid, (all) => {
      setBadgeRequests(
        all.filter(
          (r) =>
            r.type === 'counselor_badge_link' &&
            r.scoutUid === scoutUid &&
            r.badgeId === badgeId &&
            ['pending', 'accepted'].includes(r.status)
        )
      );
    });
  }, [scoutUid, badgeId]);

  const handleRequestCounselor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setMsg(null);
    try {
      await sendCounselorBadgeRequest({
        scoutUid,
        scoutName,
        scoutEmail,
        scoutMemberId,
        badgeId,
        badgeName,
        method,
        counselorName,
        counselorMemberId,
        counselorEmail,
      });
      setCounselorName('');
      setCounselorMemberId('');
      setCounselorEmail('');
      setMsg({
        type: 'ok',
        text: `Connection request sent for ${badgeName}! Your counselor will see this badge once they accept.`,
      });
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Could not send counselor request.' });
    } finally {
      setSending(false);
    }
  };

  const handleSubmitForReview = async () => {
    setSubmittingReview(true);
    setMsg(null);
    try {
      await submitWorkbookForReview({
        scoutUid,
        scoutName,
        badgeId,
        badgeName,
        note: reviewNote,
      });
      setReviewNote('');
      setMsg({
        type: 'ok',
        text: `Submitted ${badgeName} workbook changes for counselor review!`,
      });
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Unable to submit for review.' });
    } finally {
      setSubmittingReview(false);
    }
  };

  const acceptedCounselors = badgeRequests.filter((r) => r.status === 'accepted');
  const pendingCounselors = badgeRequests.filter((r) => r.status === 'pending');

  return (
    <div className="my-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Merit Badge Counselor — {badgeName}
          </h3>
          <p className="text-xs text-slate-600">
            Counselors can only view this merit badge workbook after you link them here and they accept your request.
          </p>
        </div>
      </div>

      {/* Connected & Pending Counselors for this badge */}
      {(acceptedCounselors.length > 0 || pendingCounselors.length > 0) && (
        <div className="mt-3 space-y-2">
          {acceptedCounselors.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-sm"
            >
              <div>
                <span className="font-semibold text-emerald-950">{c.counselorName}</span>
                <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                  Linked Counselor
                </span>
              </div>
            </div>
          ))}
          {pendingCounselors.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-sm"
            >
              <div>
                <span className="font-semibold text-amber-950">{c.counselorName}</span>
                <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                  Request Pending
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Submit changes for review when at least one counselor is linked */}
      {acceptedCounselors.length > 0 && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <label className="block text-xs font-semibold text-slate-700">
            Submit Workbook Changes for Counselor Review
          </label>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder="Optional note (e.g., Completed Requirements 1–3)"
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSubmitForReview}
              disabled={submittingReview}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {submittingReview ? 'Submitting...' : 'Submit Changes for Review'}
            </button>
          </div>
        </div>
      )}

      {/* Add / Link Merit Badge Counselor Form */}
      <form onSubmit={handleRequestCounselor} className="mt-4 border-t border-slate-100 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700">Link a Merit Badge Counselor</span>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMethod('memberId')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                method === 'memberId' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              Name + Member ID
            </button>
            <button
              type="button"
              onClick={() => setMethod('email')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                method === 'email' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              Name + Email
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="text"
            required
            value={counselorName}
            onChange={(e) => setCounselorName(e.target.value)}
            placeholder="Counselor Full Name *"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
          />
          {method === 'memberId' ? (
            <input
              type="text"
              required
              value={counselorMemberId}
              onChange={(e) => setCounselorMemberId(e.target.value)}
              placeholder="Scouting Member ID *"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          ) : (
            <input
              type="email"
              required
              value={counselorEmail}
              onChange={(e) => setCounselorEmail(e.target.value)}
              placeholder="Counselor Email Address *"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          )}
          <button
            type="submit"
            disabled={sending}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {sending ? 'Sending...' : 'Send Counselor Request'}
          </button>
        </div>
      </form>

      {msg && (
        <p className={`mt-3 text-xs font-medium ${msg.type === 'ok' ? 'text-emerald-700' : 'text-red-600'}`}>
          {msg.text}
        </p>
      )}
    </div>
  );
};
