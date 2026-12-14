import { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from '../firebase/config';

export function useIsAdmin() {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [isAdmin, setIsAdmin] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setIsAdmin(false);
        setChecking(false);
        return;
      }
      try {
        let tokenResult = await currentUser.getIdTokenResult();
        if (tokenResult.claims.admin !== true && currentUser.email === 'admin@mb-buddy.web.app') {
          tokenResult = await currentUser.getIdTokenResult(true);
        }
        setIsAdmin(tokenResult.claims.admin === true);
      } catch {
        setIsAdmin(false);
      } finally {
        setChecking(false);
      }
    });
    return () => unsub();
  }, []);

  return { user, isAdmin, checking };
}
