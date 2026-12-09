import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getFirestore, doc, onSnapshot, type Firestore, type Unsubscribe } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyAQo6cmYgiIFJTh9hVhIiRqqY9oDWSN77E',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'dresults-4f6ef.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'dresults-4f6ef',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'dresults-4f6ef.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '993010304018',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:993010304018:web:e57d7c1aa20f61e9b9c4cb'
};

let cachedApp: FirebaseApp | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  return cachedApp;
}

export function getFirebaseDb(): Firestore {
  if (!cachedDb) {
    cachedDb = getFirestore(getFirebaseApp());
  }
  return cachedDb;
}

export interface GoogleUserBasic {
  uid: string;
  email?: string;
}

export async function signInWithGooglePopupOrRedirect(): Promise<GoogleUserBasic | null> {
  const { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect } = await import(
    'firebase/auth'
  );
  const auth = getAuth(getFirebaseApp());
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const res = await signInWithPopup(auth, provider);
    return {
      uid: res.user.uid,
      ...(res.user.email ? { email: res.user.email } : {})
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-browser'
    ) {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  }
}

export async function signOutGoogleUser(): Promise<void> {
  const { getAuth, signOut } = await import('firebase/auth');
  const auth = getAuth(getFirebaseApp());
  await signOut(auth);
}

export async function subscribeGoogleAuth(
  onUser: (user: GoogleUserBasic | null) => void
): Promise<() => void> {
  const { getAuth, onAuthStateChanged } = await import('firebase/auth');
  const auth = getAuth(getFirebaseApp());
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      onUser(null);
      return;
    }
    onUser({
      uid: user.uid,
      ...(user.email ? { email: user.email } : {})
    });
  });
}

export type LiveRegion = 'west' | 'east' | 'sg' | 'cambodia';

export interface LiveDrawFirestoreDoc {
  region?: LiveRegion;
  payloadEn?: string;
  payloadZh?: string;
  updatedAt?: string;
  hash?: string;
  isLive?: boolean;
}

/**
 * Real-time WebSocket push subscription to `live_draws/{region}` (Scorecast / Asiaboba architecture).
 * Zero polling traffic hits Apps Script — all online viewers share Firestore's persistent push stream!
 */
export function subscribeLiveDraw(
  region: LiveRegion,
  onUpdate: (docData: LiveDrawFirestoreDoc | null) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const ref = doc(db, 'live_draws', region);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(snap.data() as LiveDrawFirestoreDoc);
    },
    (err) => {
      onError(err);
    }
  );
}
