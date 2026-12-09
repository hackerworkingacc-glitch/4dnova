import type {
  DualStorageAdapters,
  NoteItem,
  NoteReminder,
  NotebookMeta,
  NotebookState
} from '../types/notes.ts';

export type { DualStorageAdapters };

export const MAX_NOTES_COUNT = 200;
export const MAX_MEMO_LENGTH = 500;
const TOMBSTONE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const LS_STATE_KEY = '4dnova_notes_state_v1';
const IDB_DB_NAME = '4dnova_notes_db';
const IDB_STORE_NAME = 'notebook';
const IDB_KEY = 'state_v1';

/** Keep digits only and cap at 4 characters. */
export function normalizeNoteNum(raw: string): string {
  return String(raw || '').replace(/\D+/g, '').slice(0, 4);
}

/** Trim outer whitespace and cap memo length at 500 characters. */
export function sanitizeNoteMemo(raw: string): string {
  return String(raw || '').trim().slice(0, MAX_MEMO_LENGTH);
}

export function createEmptyNotebookState(): NotebookState {
  return {
    v: 1,
    notes: [],
    deletedIds: {},
    meta: {
      backupAcked: false
    }
  };
}

function sanitizeReminder(raw: unknown): NoteReminder | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const remindTime = typeof r.remindTime === 'string' ? r.remindTime.trim() : '';
  if (!/^\d{2}:\d{2}$/.test(remindTime)) return undefined;
  const [hh, mm] = remindTime.split(':').map(Number);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return undefined;

  const rawList: string[] = Array.isArray(r.drawDates)
    ? r.drawDates.filter((d): d is string => typeof d === 'string')
    : typeof r.drawDate === 'string'
      ? [r.drawDate]
      : [];
  const drawDates = Array.from(
    new Set(rawList.map((d) => d.trim()).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))
  ).slice(0, 8);
  if (drawDates.length === 0) return undefined;

  return {
    drawDates,
    remindTime,
    enabled: typeof r.enabled === 'boolean' ? r.enabled : true
  };
}

function sanitizeNoteItem(raw: unknown): NoteItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : null;
  if (!id) return null;
  const createdAt = typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : Date.now();
  const updatedAt = typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : createdAt;
  const reminder = sanitizeReminder(item.reminder);
  return {
    id,
    num: normalizeNoteNum(typeof item.num === 'string' ? item.num : ''),
    note: sanitizeNoteMemo(typeof item.note === 'string' ? item.note : ''),
    boxEnabled: typeof item.boxEnabled === 'boolean' ? item.boxEnabled : true,
    alertEnabled: typeof item.alertEnabled === 'boolean' ? item.alertEnabled : true,
    ...(reminder ? { reminder } : {}),
    createdAt,
    updatedAt
  };
}

export function parseNotebookState(rawJson: string | null | undefined): NotebookState | null {
  if (!rawJson) return null;
  try {
    const parsed = JSON.parse(rawJson) as Partial<NotebookState>;
    if (!parsed || typeof parsed !== 'object') return null;
    const notes = Array.isArray(parsed.notes)
      ? parsed.notes.map(sanitizeNoteItem).filter((n): n is NoteItem => n !== null)
      : [];
    const deletedIds: Record<string, number> = {};
    if (parsed.deletedIds && typeof parsed.deletedIds === 'object') {
      for (const [k, v] of Object.entries(parsed.deletedIds)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          deletedIds[k] = v;
        }
      }
    }
    const rawMeta: Partial<NotebookMeta> =
      parsed.meta && typeof parsed.meta === 'object' ? parsed.meta : {};
    const meta: NotebookMeta = {
      backupAcked: Boolean(rawMeta.backupAcked),
      ...(rawMeta.vault?.vaultId && rawMeta.vault?.vaultKeyB64
        ? { vault: { vaultId: rawMeta.vault.vaultId, vaultKeyB64: rawMeta.vault.vaultKeyB64 } }
        : {}),
      ...(rawMeta.google?.uid
        ? {
            google: {
              uid: rawMeta.google.uid,
              ...(rawMeta.google.email ? { email: rawMeta.google.email } : {})
            }
          }
        : {}),
      ...(typeof rawMeta.lastSyncedAt === 'number' ? { lastSyncedAt: rawMeta.lastSyncedAt } : {})
    };
    return { v: 1, notes, deletedIds, meta };
  } catch {
    return null;
  }
}

/** Merge two notebook snapshots using latest updatedAt per ID and soft-delete tombstones. */
export function mergeNotebookStates(
  local: NotebookState,
  remote: NotebookState,
  nowMs: number = Date.now()
): NotebookState {
  const mergedDeleted: Record<string, number> = {};
  const addTombstone = (id: string, ts: number) => {
    if (nowMs - ts > TOMBSTONE_TTL_MS) return;
    const prev = mergedDeleted[id];
    if (!prev || ts > prev) mergedDeleted[id] = ts;
  };
  for (const [id, ts] of Object.entries(local.deletedIds || {})) addTombstone(id, ts);
  for (const [id, ts] of Object.entries(remote.deletedIds || {})) addTombstone(id, ts);

  const byId = new Map<string, NoteItem>();
  const ingest = (item: NoteItem) => {
    const deletedAt = mergedDeleted[item.id];
    if (deletedAt && deletedAt >= item.updatedAt) return;
    const existing = byId.get(item.id);
    if (!existing || item.updatedAt > existing.updatedAt) {
      byId.set(item.id, item);
    }
  };
  for (const item of local.notes || []) ingest(item);
  for (const item of remote.notes || []) ingest(item);

  const notes = Array.from(byId.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_NOTES_COUNT);

  const meta: NotebookMeta = {
    backupAcked: Boolean(local.meta?.backupAcked || remote.meta?.backupAcked),
    ...(local.meta?.vault || remote.meta?.vault
      ? { vault: local.meta?.vault || remote.meta?.vault }
      : {}),
    ...(local.meta?.google || remote.meta?.google
      ? { google: local.meta?.google || remote.meta?.google }
      : {}),
    ...(local.meta?.lastSyncedAt || remote.meta?.lastSyncedAt
      ? {
          lastSyncedAt: Math.max(
            local.meta?.lastSyncedAt || 0,
            remote.meta?.lastSyncedAt || 0
          )
        }
      : {})
  };

  return { v: 1, notes, deletedIds: mergedDeleted, meta };
}

function openNotesIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function getBrowserAdapters(): DualStorageAdapters {
  return {
    readLocalStorage: (key) => {
      try {
        return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
      } catch {
        return null;
      }
    },
    writeLocalStorage: (key, value) => {
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
      } catch {
        // Ignore quota/private-mode storage errors
      }
    },
    readIndexedDb: async (key) => {
      const db = await openNotesIdb();
      if (!db) return null;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(IDB_STORE_NAME, 'readonly');
          const store = tx.objectStore(IDB_STORE_NAME);
          const req = store.get(key);
          req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
    },
    writeIndexedDb: async (key, value) => {
      const db = await openNotesIdb();
      if (!db) return;
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
          tx.objectStore(IDB_STORE_NAME).put(value, key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }
  };
}

let persistRequested = false;

export async function requestPersistentStorageOnce(): Promise<void> {
  if (persistRequested) return;
  persistRequested = true;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      await navigator.storage.persist();
    }
  } catch {
    // Ignore unsupported browsers
  }
}

export async function saveDualNotebook(
  state: NotebookState,
  adapters: DualStorageAdapters = getBrowserAdapters()
): Promise<void> {
  const serialized = JSON.stringify(state);
  adapters.writeLocalStorage(LS_STATE_KEY, serialized);
  await adapters.writeIndexedDb(IDB_KEY, serialized);
}

export async function loadDualNotebook(
  adapters: DualStorageAdapters = getBrowserAdapters()
): Promise<NotebookState> {
  const rawLs = adapters.readLocalStorage(LS_STATE_KEY);
  const rawIdb = await adapters.readIndexedDb(IDB_KEY);
  const lsState = parseNotebookState(rawLs);
  const idbState = parseNotebookState(rawIdb);

  if (lsState && idbState) {
    const merged = mergeNotebookStates(lsState, idbState);
    if (rawLs !== JSON.stringify(merged) || rawIdb !== JSON.stringify(merged)) {
      await saveDualNotebook(merged, adapters);
    }
    return merged;
  }

  if (idbState) {
    await saveDualNotebook(idbState, adapters);
    return idbState;
  }

  if (lsState) {
    await saveDualNotebook(lsState, adapters);
    return lsState;
  }

  return createEmptyNotebookState();
}

export function isInAppWebView(ua?: string): boolean {
  const str =
    ua ?? (typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent : '');
  return /(MicroMessenger|WhatsApp|FBAN|FBAV|Line\/|Instagram)/i.test(str);
}
