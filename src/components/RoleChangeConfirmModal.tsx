import React from 'react';

interface RoleChangeConfirmModalProps {
  open: boolean;
  oldRoleLabel: string;
  newRoleLabel: string;
  saving?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const RoleChangeConfirmModal: React.FC<RoleChangeConfirmModalProps> = ({
  open,
  oldRoleLabel,
  newRoleLabel,
  saving = false,
  onCancel,
  onConfirm,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="role-change-title"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="mb-3 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M10.29 3.86l-7.5 13A1 1 0 003.65 18.5h16.7a1 1 0 00.86-1.5l-7.5-13a1 1 0 00-1.72 0z" />
            </svg>
          </div>
          <h3 id="role-change-title" className="text-lg font-semibold text-slate-900">
            Confirm Account Type Change
          </h3>
        </div>

        <p className="text-sm text-slate-600">
          Are you sure you want to change your account type from{' '}
          <span className="font-semibold text-slate-900">{oldRoleLabel}</span> to{' '}
          <span className="font-semibold text-emerald-700">{newRoleLabel}</span>?
        </p>

        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
          Your dashboard navigation, available tools, and connection permissions will update to match your new account type once saved.
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onConfirm}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Confirm & Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
};
