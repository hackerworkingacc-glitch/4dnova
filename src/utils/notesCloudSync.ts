import type { NotebookState } from '../types/notes.ts';
import { parseNotebookState } from './notesStorage.ts';
import { decryptVaultPayload, encryptVaultPayload } from './vaultCrypto.ts';

export interface CloudSyncWriters {
  pushVault: (vaultId: string, vaultKeyB64: string, state: NotebookState) => Promise<void>;
  pushGoogle: (uid: string, state: NotebookState) => Promise<void>;
}

export async function pushVaultState(
  vaultId: string,
  vaultKeyB64: string,
  state: NotebookState
): Promise<void> {
  const [{ doc, setDoc }, { getFirebaseDb }] = await Promise.all([
    import('firebase/firestore'),
    import('../lib/firebase.ts')
  ]);
  const { ciphertext, iv } = await encryptVaultPayload(vaultKeyB64, state);
  const db = getFirebaseDb();
  await setDoc(doc(db, 'note_vaults', vaultId), {
    ciphertext,
    iv,
    updatedAt: Date.now(),
    v: 1
  });
}

export async function pullVaultState(
  vaultId: string,
  vaultKeyB64: string
): Promise<NotebookState | null> {
  const [{ doc, getDoc }, { getFirebaseDb }] = await Promise.all([
    import('firebase/firestore'),
    import('../lib/firebase.ts')
  ]);
  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, 'note_vaults', vaultId));
  if (!snap.exists()) return null;
  const data = snap.data() as { ciphertext?: string; iv?: string };
  if (typeof data.ciphertext !== 'string' || typeof data.iv !== 'string') {
    throw new Error('Malformed cloud vault snapshot');
  }
  const decrypted = await decryptVaultPayload(vaultKeyB64, data.ciphertext, data.iv);
  decrypted.meta.vault = { vaultId, vaultKeyB64 };
  decrypted.meta.backupAcked = true;
  return decrypted;
}

export async function pushGoogleUserState(uid: string, state: NotebookState): Promise<void> {
  const [{ doc, setDoc }, { getFirebaseDb }] = await Promise.all([
    import('firebase/firestore'),
    import('../lib/firebase.ts')
  ]);
  const db = getFirebaseDb();
  await setDoc(doc(db, 'users', uid), {
    notes: state.notes,
    deletedIds: state.deletedIds,
    backupAcked: Boolean(state.meta.backupAcked),
    updatedAt: Date.now(),
    v: 1
  });
}

export async function pullGoogleUserState(uid: string): Promise<NotebookState | null> {
  const [{ doc, getDoc }, { getFirebaseDb }] = await Promise.all([
    import('firebase/firestore'),
    import('../lib/firebase.ts')
  ]);
  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const data = snap.data() as Record<string, unknown>;
  const parsed = parseNotebookState(
    JSON.stringify({
      v: 1,
      notes: data.notes ?? [],
      deletedIds: data.deletedIds ?? {},
      meta: {
        backupAcked: Boolean(data.backupAcked),
        google: { uid }
      }
    })
  );
  return parsed;
}

const defaultWriters: CloudSyncWriters = {
  pushVault: pushVaultState,
  pushGoogle: pushGoogleUserState
};

/**
 * Dual-writes to both `note_vaults/{vaultId}` and `users/{uid}` when both exist
 * so neither a saved Album QR Card nor Google Sign-In ever holds stale notes.
 */
export async function syncNotebookToCloud(
  state: NotebookState,
  writers: CloudSyncWriters = defaultWriters
): Promise<number> {
  const tasks: Promise<void>[] = [];
  if (state.meta.vault?.vaultId && state.meta.vault?.vaultKeyB64) {
    tasks.push(writers.pushVault(state.meta.vault.vaultId, state.meta.vault.vaultKeyB64, state));
  }
  if (state.meta.google?.uid) {
    tasks.push(writers.pushGoogle(state.meta.google.uid, state));
  }
  if (tasks.length === 0) return 0;
  await Promise.all(tasks);
  return Date.now();
}
