import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ConnectionRequest,
  respondToConnectionRequest,
  sendParentLinkRequest,
  subscribeToUserRequests,
} from '../lib/connections';

interface ParentDashboardSectionProps {
  uid: string;
  parentName: string;
  parentEmail?: string;
  parentMemberId?: string;
}

export const ParentDashboardSection: React.FC<ParentDashboardSectionProps> = ({
  uid,
  parentName,
  parentEmail,
  parentMemberId,
}) => {
  const [childMemberId, setChildMemberId] = useState('');
  const [childNameHint, setChildNameHint] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [requests, setRequests] = useState<ConnectionRequest[]>([]);

  useEffect(() => {
    return subscribeToUserRequests(uid, (all) => {
      setRequests(all.filter((r) => r.type === 'parent_child_link'));
    });
  }, [uid]);

  const handleLinkChild = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setFeedback(null);
    try {
      await sendParentLinkRequest({
        parentUid: uid,
        parentName,
        parentEmail,
        parentMemberId,
        childMemberId,
        childNameHint,
      });
      setChildMemberId('');
      setChildNameHint('');
      setFeedback({
        type: 'ok',
        text: 'Link request sent! Your child must accept the connection request in their Inbox before accounts are linked.',
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Unable to send link request.' });
    } finally {
      setSending(false);
    }
  };

  const linkedChildren = requests.filter((r) => r.status === 'accepted');
  const pendingRequests = requests.filter((r) => r.status === 'pending');

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <span className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
          Parent / Guardian Workspace
        </span>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Parent &amp; Guardian Portal</h1>
        <p className="mt-1 text-sm text-slate-600">
          Link your child’s Scout account using their Scouting America Member ID so you can stay copied on Two-Deep Leadership merit badge threads and follow their progress.
        </p>
      </div>

      <form onSubmit={handleLinkChild} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-lg font-semibold text-slate-900">Link Child</h2>
        <p className="mt-1 text-sm text-slate-600">
          Enter your child’s Scouting America Member ID to send a parent link request. Your child must accept the request from their Inbox to complete the connection.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Child’s Scouting America Member ID *
            </label>
            <input
              type="text"
              required
              value={childMemberId}
              onChange={(e) => setChildMemberId(e.target.value)}
              placeholder="e.g., 137482910"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Child’s Name (Optional)
            </label>
            <input
              type="text"
              value={childNameHint}
              onChange={(e) => setChildNameHint(e.target.value)}
              placeholder="e.g., Jordan Smith"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>

        {feedback && (
          <p className={`mt-3 text-sm font-medium ${feedback.type === 'ok' ? 'text-emerald-700' : 'text-red-600'}`}>
            {feedback.text}
          </p>
        )}

        <div className="mt-4 flex items-center justify-between gap-3">
          <Link to="/inbox?tab=requests" className="text-sm font-medium text-emerald-700 hover:underline">
            View all requests in Inbox →
          </Link>
          <button
            type="submit"
            disabled={sending}
            className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {sending ? 'Sending Request...' : 'Send Link Child Request'}
          </button>
        </div>
      </form>

      {pendingRequests.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
          <h3 className="text-sm font-semibold text-amber-950">
            Pending Child Link Requests ({pendingRequests.length})
          </h3>
          <div className="mt-3 space-y-2">
            {pendingRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white px-4 py-3 text-sm"
              >
                <div>
                  <span className="font-semibold text-slate-900">{req.toName}</span>{' '}
                  <span className="text-slate-500">(Member ID: {req.toMemberId || '—'})</span>
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                    Awaiting Scout Acceptance
                  </span>
                </div>
                {req.fromUid === uid && (
                  <button
                    type="button"
                    onClick={() => respondToConnectionRequest(req, 'cancelled')}
                    className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel Request
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h3 className="text-lg font-semibold text-slate-900">Linked Children ({linkedChildren.length})</h3>
        {linkedChildren.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            No children linked yet. Use the Link Child form above and have your child accept the request in their Inbox.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100">
            {linkedChildren.map((child) => {
              const childUid = child.fromUid === uid ? child.toUid : child.fromUid;
              const childName = child.fromUid === uid ? child.toName : child.fromName;
              const memberId = child.fromUid === uid ? child.toMemberId : child.fromMemberId;
              return (
                <div key={child.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="font-semibold text-slate-900">{childName}</p>
                    <p className="text-xs text-slate-500">Member ID: {memberId || 'Verified'}</p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                    Linked ({childUid.slice(0, 6)}…)
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
