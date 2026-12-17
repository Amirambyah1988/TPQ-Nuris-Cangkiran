import React, { useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_TPQ_PROFILE,
  TpqProfile,
  UserAccount,
} from './types';
import { AuthScreen } from './components/AuthScreen';
import { AsatidzDashboard } from './components/asatidz/AsatidzDashboard';
import { SantriDashboard } from './components/santri/SantriDashboard';
import { ToastBanner, ToastState } from './components/Modal';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [tpqProfile, setTpqProfile] = useState<TpqProfile>(DEFAULT_TPQ_PROFILE);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback(
    (type: 'success' | 'error' | 'info', message: string) => {
      const id = Date.now();
      setToast({ id, type, message });
      window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 4500);
    },
    []
  );

  // Listen to public TPQ Profile (used on Login screen + both Dashboards)
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'tpqProfile', 'main'),
      (snap) => {
        if (snap.exists()) {
          setTpqProfile({
            ...DEFAULT_TPQ_PROFILE,
            ...(snap.data() as Partial<TpqProfile>),
          });
        }
      },
      (err) => {
        // Only log quietly if offline; rules permit public `get` on tpqProfile/main
        console.warn('Gagal memuat profil TPQ:', err);
      }
    );
    return () => unsub();
  }, []);

  // Listen to Firebase Auth state & resolve user role cleanly without race conditions
  useEffect(() => {
    let unsubUserDoc: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (unsubUserDoc) {
        unsubUserDoc();
        unsubUserDoc = null;
      }

      setFirebaseUser(fbUser);
      if (!fbUser) {
        setUserAccount(null);
        setAuthReady(true);
        return;
      }

      const email = (fbUser.email || '').toLowerCase();
      const isSantriEmail = email.endsWith('@tpq.com');

      if (isSantriEmail) {
        setUserAccount({
          uid: fbUser.uid,
          email,
          name: fbUser.displayName || email.split('@')[0] || 'Santri TPQ',
          role: 'santri',
          nik: email.replace('@tpq.com', ''),
        });
        setAuthReady(true);
        return;
      }

      const userRef = doc(db, 'users', fbUser.uid);
      unsubUserDoc = onSnapshot(
        userRef,
        async (snap) => {
          if (snap.exists()) {
            setUserAccount(snap.data() as UserAccount);
            setAuthReady(true);
          } else {
            const newAccount: UserAccount = {
              uid: fbUser.uid,
              email,
              name: fbUser.displayName || email.split('@')[0] || 'Asatidz TPQ',
              role: 'asatidz',
            };
            try {
              await setDoc(userRef, {
                ...newAccount,
                createdAt: serverTimestamp(),
              });
            } catch (writeErr) {
              handleFirestoreError(writeErr, OperationType.WRITE, `users/${fbUser.uid}`);
            }
          }
        },
        (err) => {
          console.error('Auth user doc listener error:', err);
          setAuthReady(true);
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubUserDoc) unsubUserDoc();
    };
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-emerald-200 border-t-emerald-700 rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">Memuat aplikasi TPQ...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      {!firebaseUser || !userAccount ? (
        <AuthScreen tpqProfile={tpqProfile} onShowToast={showToast} />
      ) : userAccount.role === 'santri' ? (
        <SantriDashboard
          userAccount={userAccount}
          tpqProfile={tpqProfile}
          onShowToast={showToast}
        />
      ) : (
        <AsatidzDashboard
          userAccount={userAccount}
          tpqProfile={tpqProfile}
          onShowToast={showToast}
        />
      )}
    </>
  );
}
