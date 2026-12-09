import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeNoteNum,
  sanitizeNoteMemo,
  createEmptyNotebookState,
  mergeNotebookStates,
  loadDualNotebook,
  saveDualNotebook,
  type DualStorageAdapters
} from '../src/utils/notesStorage.ts';
import type { NotebookState } from '../src/types/notes.ts';

function createMemoryAdapters(): {
  adapters: DualStorageAdapters;
  lsMap: Map<string, string>;
  idbMap: Map<string, string>;
} {
  const lsMap = new Map<string, string>();
  const idbMap = new Map<string, string>();
  return {
    lsMap,
    idbMap,
    adapters: {
      readLocalStorage: (key) => lsMap.get(key) ?? null,
      writeLocalStorage: (key, val) => {
        lsMap.set(key, val);
      },
      readIndexedDb: async (key) => idbMap.get(key) ?? null,
      writeIndexedDb: async (key, val) => {
        idbMap.set(key, val);
      }
    }
  };
}

describe('notesStorage', () => {
  it('normalizeNoteNum keeps digits only and caps at 4 chars', () => {
    assert.equal(normalizeNoteNum('a12b345'), '1234');
    assert.equal(normalizeNoteNum('008'), '008');
    assert.equal(normalizeNoteNum('xyz'), '');
  });

  it('sanitizeNoteMemo trims and caps memo length at 500 chars', () => {
    assert.equal(sanitizeNoteMemo('  Car plate  '), 'Car plate');
    assert.equal(sanitizeNoteMemo('x'.repeat(600)).length, 500);
  });

  it('mergeNotebookStates keeps newer updatedAt, honors deletedIds tombstones, and preserves both backup backends', () => {
    const now = Date.now();
    const local: NotebookState = {
      v: 1,
      notes: [
        { id: 'n1', num: '1234', note: 'Newer local', boxEnabled: true, createdAt: now - 5000, updatedAt: now - 1000 },
        { id: 'n3', num: '8888', note: 'Local only', boxEnabled: false, createdAt: now - 4000, updatedAt: now - 4000 }
      ],
      deletedIds: { n2: now - 2000 },
      meta: {
        backupAcked: true,
        vault: { vaultId: 'a'.repeat(32), vaultKeyB64: 'key123' }
      }
    };
    const remote: NotebookState = {
      v: 1,
      notes: [
        { id: 'n1', num: '1234', note: 'Older remote', boxEnabled: false, createdAt: now - 5000, updatedAt: now - 3000 },
        { id: 'n2', num: '5678', note: 'Should stay deleted', boxEnabled: true, createdAt: now - 5000, updatedAt: now - 3000 },
        { id: 'n4', num: '9999', note: 'Remote only', boxEnabled: true, createdAt: now - 4500, updatedAt: now - 2500 }
      ],
      deletedIds: {},
      meta: {
        backupAcked: false,
        google: { uid: 'u1', email: 'test@example.com' }
      }
    };

    const merged = mergeNotebookStates(local, remote, now);
    assert.deepEqual(
      merged.notes.map((n) => n.id),
      ['n1', 'n4', 'n3']
    );
    assert.equal(merged.notes[0].note, 'Newer local');
    assert.equal(merged.meta.backupAcked, true);
    assert.equal(merged.meta.vault?.vaultId, 'a'.repeat(32));
    assert.equal(merged.meta.google?.uid, 'u1');
    assert.equal(merged.deletedIds.n2, now - 2000);
  });

  it('mergeNotebookStates caps active notes at 200', () => {
    const many = createEmptyNotebookState();
    for (let i = 0; i < 210; i++) {
      many.notes.push({
        id: `id-${i}`,
        num: String(i).padStart(4, '0'),
        note: `m${i}`,
        boxEnabled: true,
        createdAt: i,
        updatedAt: i
      });
    }
    const merged = mergeNotebookStates(many, createEmptyNotebookState());
    assert.equal(merged.notes.length, 200);
    assert.equal(merged.notes[0].id, 'id-209');
  });

  it('loadDualNotebook recovers from IndexedDB if localStorage is wiped and re-mirrors', async () => {
    const { adapters, lsMap, idbMap } = createMemoryAdapters();
    const state = createEmptyNotebookState();
    state.notes.push({
      id: 'n1',
      num: '8842',
      note: 'Car plate',
      boxEnabled: true,
      createdAt: 1000,
      updatedAt: 1000
    });
    state.meta.backupAcked = true;

    await saveDualNotebook(state, adapters);
    assert.ok(lsMap.size > 0);
    assert.ok(idbMap.size > 0);

    // Simulate localStorage wipe (e.g. Safari/user clear)
    lsMap.clear();
    const recoveredFromIdb = await loadDualNotebook(adapters);
    assert.equal(recoveredFromIdb.notes.length, 1);
    assert.equal(recoveredFromIdb.notes[0].num, '8842');
    assert.equal(recoveredFromIdb.meta.backupAcked, true);
    assert.ok(lsMap.size > 0, 'should re-mirror into localStorage');

    // Simulate IndexedDB wipe
    idbMap.clear();
    const recoveredFromLs = await loadDualNotebook(adapters);
    assert.equal(recoveredFromLs.notes.length, 1);
    assert.ok(idbMap.size > 0, 'should re-mirror into IndexedDB');
  });
});
