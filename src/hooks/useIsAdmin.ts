import { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase/config';

const PRIMARY_ADMIN_EMAIL = 'admin@mb-buddy.web.app';

export function useIsAdmin() {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [isAdmin, setIsAdmin] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let unsubProfile: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);

      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      if (!firebaseUser) {
        setIsAdmin(false);
        setChecking(false);
        return;
      }

      const isPrimaryAdminEmail =
        (firebaseUser.email ?? '').toLowerCase() === PRIMARY_ADMIN_EMAIL;

      let hasAdminClaim = false;
      try {
        const token = await firebaseUser.getIdTokenResult();
        hasAdminClaim =
          token.claims?.admin === true || token.claims?.role === 'admin';
      } catch {
        hasAdminClaim = false;
      }

      if (isPrimaryAdminEmail || hasAdminClaim) {
        setIsAdmin(true);
        setChecking(false);
      }

      unsubProfile = onSnapshot(
        doc(db, 'users', firebaseUser.uid),
        (snap) => {
          const data = snap.exists() ? snap.data() : null;
          if (
            isPrimaryAdminEmail &&
            (!data || data.role !== 'admin' || data.isAdmin !== true)
          ) {
            void setDoc(
              doc(db, 'users', firebaseUser.uid),
              {
                role: 'admin',
                isAdmin: true,
                email: firebaseUser.email ?? PRIMARY_ADMIN_EMAIL,
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            ).catch(() => {});
          }
          const hasProfileAdmin =
            data?.role === 'admin' ||
            data?.isAdmin === true ||
            data?.isHiddenAdmin === true;
          setIsAdmin(Boolean(isPrimaryAdminEmail || hasAdminClaim || hasProfileAdmin));
          setChecking(false);
        },
        () => {
          setIsAdmin(Boolean(isPrimaryAdminEmail || hasAdminClaim));
          setChecking(false);
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
    };
  }, []);

  return { user, isAdmin, checking, loading: checking };
}
