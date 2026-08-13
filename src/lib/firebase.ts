import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth, Auth } from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';
import { getStorage, FirebaseStorage } from 'firebase/storage';

// Same Firebase project as the mobile app (foods/src/lib/firebase.ts) — the
// dashboard and the mobile app share one backend, one set of kitchen accounts,
// and live data.
const firebaseConfig = {
  apiKey: 'AIzaSyBDpuwF_zas28nDilvw7cIT7XHrBkNmsrI',
  authDomain: 'nemah-40a34.firebaseapp.com',
  projectId: 'nemah-40a34',
  storageBucket: 'nemah-40a34.firebasestorage.app',
  messagingSenderId: '76314938020',
  appId: '1:76314938020:web:339741ee93b260b915f431',
  measurementId: 'G-QVQX85PRKB',
};

const app: FirebaseApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// getAuth() defaults to browserLocalPersistence on web — no AsyncStorage
// wiring needed like the React Native app requires.
export const auth: Auth = getAuth(app);
export const db: Firestore = getFirestore(app);
export const storage: FirebaseStorage = getStorage(app);
