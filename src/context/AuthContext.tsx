'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signOut as firebaseSignOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { User } from '@/types';

interface AuthContextValue {
  /** The currently authenticated kitchen user, or null if unauthenticated. */
  user: User | null;
  /** True while the initial Firebase auth state is being resolved. */
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // browserLocalPersistence (Firebase's web default) already persists the
    // session across reloads, so no manual caching layer is needed here —
    // unlike the mobile app, which caches the profile in AsyncStorage.
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
        if (!userDoc.exists() || userDoc.data().role !== 'kitchen') {
          // Not a merchant account — this dashboard is kitchen-only.
          await firebaseSignOut(auth);
          setUser(null);
          setLoading(false);
          return;
        }

        const data = userDoc.data();
        setUser({
          id: firebaseUser.uid,
          name: data.name ?? firebaseUser.displayName ?? 'User',
          email: firebaseUser.email ?? '',
          role: data.role,
          avatarUrl: data.avatarUrl ?? undefined,
          createdAt: data.createdAt?.toDate?.()?.toISOString() ?? new Date().toISOString(),
        });
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    });

    return unsubscribe;
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, loading, signOut }}>{children}</AuthContext.Provider>;
}

/** Access the authenticated user, loading state, and signOut function. Must be used inside <AuthProvider>. */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an <AuthProvider>');
  }
  return ctx;
}
