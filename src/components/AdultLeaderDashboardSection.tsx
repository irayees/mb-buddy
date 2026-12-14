import React from 'react';
import { Link } from 'react-router-dom';

export const AdultLeaderDashboardSection: React.FC = () => {
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <span className="inline-flex items-center rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          Unit / Adult Leader Workspace
        </span>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Adult Leader Portal</h1>
        <p className="mt-1 text-sm text-slate-600">
          As a Unit Leader (Scoutmaster, Assistant Scoutmaster, or Committee Member), you participate in Two-Deep Leadership threads when copied by Scouts or Merit Badge Counselors.
        </p>
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          Only registered Merit Badge Counselors linked by a Scout inside a specific merit badge workbook can counsel and sign off on that merit badge. If you also serve as a Merit Badge Counselor, update your account type in your Profile.
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            to="/inbox"
            className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            Open Inbox &amp; Two-Deep Threads
          </Link>
        </div>
      </div>
    </div>
  );
};
