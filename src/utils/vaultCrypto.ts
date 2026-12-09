import type { NotebookState } from '../types/notes.ts';
import { parseNotebookState } from './notesStorage.ts';

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64u: string): Uint8Array<ArrayBuffer> {
  const padded = b64u.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64u.length + 3) % 4);
  const bin = atob(padded);
  const buf = new ArrayBuffer(bin.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateVaultCredentials(): { vaultId: string; vaultKeyB64: string } {
  const idBytes = new Uint8Array(16);
  const keyBytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(idBytes);
  globalThis.crypto.getRandomValues(keyBytes);
  return {
    vaultId: toHex(idBytes),
    vaultKeyB64: toBase64Url(keyBytes)
  };
}

async function importAesKey(vaultKeyB64: string, usages: KeyUsage[]): Promise<CryptoKey> {
  const keyBytes = fromBase64Url(vaultKeyB64);
  return globalThis.crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, usages);
}

export async function encryptVaultPayload(
  vaultKeyB64: string,
  state: NotebookState
): Promise<{ ciphertext: string; iv: string }> {
  const key = await importAesKey(vaultKeyB64, ['encrypt']);
  const ivBytes = new Uint8Array(new ArrayBuffer(12));
  globalThis.crypto.getRandomValues(ivBytes);
  const payload = JSON.stringify({
    v: 1,
    notes: state.notes,
    deletedIds: state.deletedIds,
    meta: { backupAcked: state.meta.backupAcked }
  });
  const encoded = new TextEncoder().encode(payload);
  const cipherBuf = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: ivBytes },
    key,
    encoded
  );
  return {
    ciphertext: toBase64Url(new Uint8Array(cipherBuf)),
    iv: toBase64Url(ivBytes)
  };
}

export class VaultDecryptError extends Error {
  constructor(message = 'Vault decryption failed') {
    super(message);
    this.name = 'VaultDecryptError';
  }
}

export async function decryptVaultPayload(
  vaultKeyB64: string,
  ciphertext: string,
  iv: string
): Promise<NotebookState> {
  try {
    const key = await importAesKey(vaultKeyB64, ['decrypt']);
    const plainBuf = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64Url(iv) },
      key,
      fromBase64Url(ciphertext)
    );
    const json = new TextDecoder().decode(plainBuf);
    const parsed = parseNotebookState(json);
    if (!parsed) throw new VaultDecryptError('Invalid decrypted notebook payload');
    return parsed;
  } catch (err) {
    if (err instanceof VaultDecryptError) throw err;
    throw new VaultDecryptError('Recovery key mismatch or corrupted vault data');
  }
}

export function formatRestoreToken(vaultId: string, vaultKeyB64: string): string {
  return `${vaultId}.${vaultKeyB64}`;
}

export function parseRestoreToken(input: string): { vaultId: string; vaultKeyB64: string } | null {
  const trimmed = String(input || '').trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  const hashIdx = trimmed.indexOf('#restore=');
  if (hashIdx !== -1) {
    candidate = trimmed.slice(hashIdx + '#restore='.length).split(/[&#?\s]/)[0] || '';
  }

  const dotIdx = candidate.indexOf('.');
  if (dotIdx <= 0) return null;
  const vaultId = candidate.slice(0, dotIdx).toLowerCase();
  const vaultKeyB64 = candidate.slice(dotIdx + 1);
  if (!/^[a-f0-9]{32}$/.test(vaultId)) return null;
  if (!/^[A-Za-z0-9_-]{20,32}$/.test(vaultKeyB64)) return null;
  return { vaultId, vaultKeyB64 };
}
