import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateVaultCredentials,
  encryptVaultPayload,
  decryptVaultPayload,
  VaultDecryptError,
  formatRestoreToken,
  parseRestoreToken
} from '../src/utils/vaultCrypto.ts';
import { syncNotebookToCloud, type CloudSyncWriters } from '../src/utils/notesCloudSync.ts';
import { createEmptyNotebookState } from '../src/utils/notesStorage.ts';

describe('vaultCrypto & notesCloudSync', () => {
  it('generateVaultCredentials produces 32-char lowercase hex vaultId and valid base64url key', () => {
    const creds = generateVaultCredentials();
    assert.match(creds.vaultId, /^[a-f0-9]{32}$/);
    assert.ok(creds.vaultKeyB64.length >= 20);
    assert.ok(!/[+/=]/.test(creds.vaultKeyB64), 'key must be base64url');
  });

  it('encryptVaultPayload and decryptVaultPayload round-trip NotebookState and reject tampered ciphertext', async () => {
    const { vaultKeyB64 } = generateVaultCredentials();
    const state = createEmptyNotebookState();
    state.notes.push({
      id: 'n1',
      num: '8842',
      note: 'Dreamt of golden dragon',
      boxEnabled: true,
      createdAt: 1700000000000,
      updatedAt: 1700000001000
    });
    state.deletedIds = { old1: 1700000000500 };

    const encrypted = await encryptVaultPayload(vaultKeyB64, state);
    assert.ok(encrypted.ciphertext.length > 0);
    assert.ok(encrypted.iv.length > 0);
    assert.ok(!encrypted.ciphertext.includes('8842'));

    const decrypted = await decryptVaultPayload(vaultKeyB64, encrypted.ciphertext, encrypted.iv);
    assert.equal(decrypted.notes.length, 1);
    assert.equal(decrypted.notes[0].num, '8842');
    assert.equal(decrypted.notes[0].note, 'Dreamt of golden dragon');
    assert.equal(decrypted.deletedIds.old1, 1700000000500);

    const other = generateVaultCredentials();
    await assert.rejects(
      () => decryptVaultPayload(other.vaultKeyB64, encrypted.ciphertext, encrypted.iv),
      (err: unknown) => err instanceof VaultDecryptError
    );
  });

  it('parseRestoreToken parses full URLs and raw codes and rejects malformed strings', () => {
    const { vaultId, vaultKeyB64 } = generateVaultCredentials();
    const raw = formatRestoreToken(vaultId, vaultKeyB64);

    assert.deepEqual(parseRestoreToken(raw), { vaultId, vaultKeyB64 });
    assert.deepEqual(
      parseRestoreToken(`https://dresults-4f6ef.web.app/zh-cn/notes#restore=${raw}`),
      { vaultId, vaultKeyB64 }
    );
    assert.equal(parseRestoreToken(''), null);
    assert.equal(parseRestoreToken('not-a-valid-token'), null);
    assert.equal(parseRestoreToken('zzzz.key'), null);
  });

  it('syncNotebookToCloud dual-writes to both vault and google when both exist', async () => {
    const calls: string[] = [];
    const mockWriters: CloudSyncWriters = {
      pushVault: async (vaultId) => {
        calls.push(`vault:${vaultId}`);
      },
      pushGoogle: async (uid) => {
        calls.push(`google:${uid}`);
      }
    };

    const creds = generateVaultCredentials();
    const state = createEmptyNotebookState();
    state.meta.backupAcked = true;
    state.meta.vault = creds;
    state.meta.google = { uid: 'user-123', email: 'u@example.com' };

    const syncedAt = await syncNotebookToCloud(state, mockWriters);
    assert.ok(syncedAt > 0);
    assert.deepEqual(calls, [`vault:${creds.vaultId}`, 'google:user-123']);
  });
});
