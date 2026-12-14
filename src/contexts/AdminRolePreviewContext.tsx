import React, { createContext, useContext, useState } from 'react';

export type PreviewRole = 'admin' | 'scout' | 'counselor' | 'parent' | 'other';

interface AdminRolePreviewContextValue {
  previewRole: PreviewRole;
  setPreviewRole: (role: PreviewRole) => void;
}

const STORAGE_KEY = 'mb_buddy_admin_preview_role';

const AdminRolePreviewContext = createContext<AdminRolePreviewContextValue>({
  previewRole: 'admin',
  setPreviewRole: () => {},
});

export const AdminRolePreviewProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [previewRole, setPreviewRoleState] = useState<PreviewRole>(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY) as PreviewRole | null;
      if (saved && ['admin', 'scout', 'counselor', 'parent', 'other'].includes(saved)) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'admin';
  });

  const setPreviewRole = (role: PreviewRole) => {
    setPreviewRoleState(role);
    try {
      sessionStorage.setItem(STORAGE_KEY, role);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <AdminRolePreviewContext.Provider value={{ previewRole, setPreviewRole }}>
      {children}
    </AdminRolePreviewContext.Provider>
  );
};

export function useAdminRolePreview() {
  return useContext(AdminRolePreviewContext);
}
