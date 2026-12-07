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

export function getFirebaseDb(): Firestore {
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  if (!cachedDb) {
    cachedDb = getFirestore(cachedApp);
  }
  return cachedDb;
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
