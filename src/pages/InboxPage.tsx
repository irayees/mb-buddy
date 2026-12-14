import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { auth } from '../firebase/config';
import {
  ConnectionRequest,
  InboxNotification,
  markAllNotificationsRead,
  markNotificationRead,
  respondToConnectionRequest,
  subscribeToUserNotifications,
  subscribeToUserRequests,
} from '../lib/connections';

export const InboxPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'requests' ? 'requests' : 'notifications';
  const [activeTab, setActiveTab] = useState<'notifications' | 'requests'>(initialTab);
  const [notifFilter, setNotifFilter] = useState<'all' | 'workbook_review' | 'new_comment'>('all');
  const [notifications, setNotifications] = useState<InboxNotification[]>([]);
  const [requests, setRequests] = useState<ConnectionRequest[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const uid = auth.currentUser?.uid || '';

  useEffect(() => {
    if (!uid) return;
    const unsubN = subscribeToUserNotifications(uid, setNotifications);
    const unsubR = subscribeToUserRequests(uid, setRequests);
    return () => {
      unsubN();
      unsubR();
    };
  }, [uid]);

  const switchTab = (tab: 'notifications' | 'requests') => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);
  const incomingRequests = useMemo(() => requests.filter((r) => r.toUid === uid), [requests, uid]);
  const outgoingRequests = useMemo(() => requests.filter((r) => r.fromUid === uid), [requests, uid]);
  const pendingIncomingCount = useMemo(
    () => incomingRequests.filter((r) => r.status === 'pending').length,
    [incomingRequests]
  );

  const filteredNotifications = useMemo(() => {
    if (notifFilter === 'all') return notifications;
    return notifications.filter((n) => n.type === notifFilter);
  }, [notifications, notifFilter]);

  const handleDecision = async (req: ConnectionRequest, decision: 'accepted' | 'declined' | 'cancelled') => {
    setBusyId(req.id);
    try {
      await respondToConnectionRequest(req, decision);
    } finally {
      setBusyId(null);
    }
  };

  const renderRequestTypeBadge = (req: ConnectionRequest) => {
    if (req.type === 'counselor_badge_link') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 border border-emerald-200">
          Merit Badge Counselor • {req.badgeName || req.badgeId || 'Merit Badge'}
        </span>
      );
    }
    if (req.type === 'parent_child_link') {
      return (
        <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800 border border-blue-200">
          Parent / Guardian Link
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-800 border border-indigo-200">
        Unit Leader Link
      </span>
    );
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Inbox</h1>
            <p className="mt-1 text-sm text-slate-600">
              Track workbooks submitted for review, new thread comments, and incoming or outgoing connection requests.
            </p>
          </div>
          {activeTab === 'notifications' && unreadCount > 0 && (
            <button
              type="button"
              onClick={() => markAllNotificationsRead(notifications)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Mark all as read ({unreadCount})
            </button>
          )}
        </div>

        {/* Main Inbox Tabs */}
        <div className="mt-5 flex gap-2 border-b border-slate-200">
          <button
            type="button"
            onClick={() => switchTab('notifications')}
            className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === 'notifications'
                ? 'border-emerald-700 text-emerald-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Notifications
            {unreadCount > 0 && (
              <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-xs font-bold text-white">
                {unreadCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => switchTab('requests')}
            className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === 'requests'
                ? 'border-emerald-700 text-emerald-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Requests
            {pendingIncomingCount > 0 && (
              <span className="rounded-full bg-amber-600 px-2 py-0.5 text-xs font-bold text-white">
                {pendingIncomingCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeTab === 'notifications' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: 'All Notifications' },
              { id: 'workbook_review', label: 'Workbooks to Review' },
              { id: 'new_comment', label: 'New Comments' },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setNotifFilter(pill.id as any)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  notifFilter === pill.id
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {filteredNotifications.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              No notifications in this category yet.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredNotifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-2xl border p-4 transition ${
                    n.read
                      ? 'border-slate-200 bg-white'
                      : 'border-emerald-200 bg-emerald-50/40 shadow-2xs'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            n.type === 'workbook_review'
                              ? 'bg-amber-100 text-amber-900'
                              : n.type === 'new_comment'
                              ? 'bg-blue-100 text-blue-900'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {n.type === 'workbook_review'
                            ? 'Workbook to Review'
                            : n.type === 'new_comment'
                            ? 'New Comment'
                            : 'Update'}
                        </span>
                        {n.badgeName && (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
                            {n.badgeName}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900">{n.title}</h3>
                      <p className="text-sm text-slate-600">{n.message}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      {n.link && (
                        <Link
                          to={n.link}
                          onClick={() => !n.read && markNotificationRead(n.id)}
                          className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          Open
                        </Link>
                      )}
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => markNotificationRead(n.id)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Incoming Requests */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-lg font-semibold text-slate-900">
              Incoming Connection Requests ({incomingRequests.length})
            </h2>
            {incomingRequests.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No incoming connection requests.</p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {incomingRequests.map((req) => (
                  <div key={req.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                    <div className="space-y-1">
                      {renderRequestTypeBadge(req)}
                      <p className="text-sm font-semibold text-slate-900">
                        From: {req.fromName}{' '}
                        {req.fromMemberId && (
                          <span className="font-normal text-slate-500">(ID: {req.fromMemberId})</span>
                        )}
                      </p>
                      {req.badgeName && (
                        <p className="text-xs text-slate-600">
                          Merit Badge: <span className="font-semibold text-slate-800">{req.badgeName}</span>
                        </p>
                      )}
                    </div>

                    {req.status === 'pending' ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleDecision(req, 'accepted')}
                          className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleDecision(req, 'declined')}
                          className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Decline
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                          req.status === 'accepted'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {req.status}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Outgoing Requests */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-lg font-semibold text-slate-900">
              Outgoing Connection Requests ({outgoingRequests.length})
            </h2>
            {outgoingRequests.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No outgoing connection requests.</p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {outgoingRequests.map((req) => (
                  <div key={req.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                    <div className="space-y-1">
                      {renderRequestTypeBadge(req)}
                      <p className="text-sm font-semibold text-slate-900">
                        To: {req.toName}{' '}
                        {req.toMemberId && (
                          <span className="font-normal text-slate-500">(ID: {req.toMemberId})</span>
                        )}
                      </p>
                      {req.badgeName && (
                        <p className="text-xs text-slate-600">
                          Merit Badge: <span className="font-semibold text-slate-800">{req.badgeName}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                          req.status === 'accepted'
                            ? 'bg-emerald-50 text-emerald-700'
                            : req.status === 'pending'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {req.status}
                      </span>
                      {req.status === 'pending' && (
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleDecision(req, 'cancelled')}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
export default InboxPage;
