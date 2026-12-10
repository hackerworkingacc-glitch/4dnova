import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { NoteItem, NotebookMeta, NotebookState } from '../types/notes.ts';
import {
  createEmptyNotebookState,
  loadDualNotebook,
  mergeNotebookStates,
  normalizeNoteNum,
  requestPersistentStorageOnce,
  sanitizeNoteMemo,
  saveDualNotebook
} from '../utils/notesStorage.ts';
import { generateVaultCredentials, parseRestoreToken, VaultDecryptError } from '../utils/vaultCrypto.ts';
import {
  pullGoogleUserState,
  pullVaultState,
  syncNotebookToCloud
} from '../utils/notesCloudSync.ts';
import type { LiveDrawFirestoreDoc, LiveRegion } from '../lib/firebase.ts';
import {
  formatNeutralMatchMessage,
  matchNotesAgainstLiveDoc,
  type LiveNoteMatch
} from '../utils/liveNoteMatcher.ts';
import { useLanguage } from './LanguageContext';

const TOAST_SEEN_KEY = '4dnova_note_toast_seen_v1';
const MATCH_DISMISSED_KEY = '4dnova_note_dismissed_v1';
const NOTIFY_PREF_KEY = '4dnova_note_notify_pref_v1';
const REGIONS: LiveRegion[] = ['west', 'east', 'sg', 'cambodia'];

function readStringSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function writeStringSet(key: string, set: Set<string>, limit = 250): void {
  try {
    const arr = Array.from(set).slice(-limit);
    localStorage.setItem(key, JSON.stringify(arr));
  } catch {
    // Ignore storage errors
  }
}

function makeNoteId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

interface NotesContextValue {
  notes: NoteItem[];
  meta: NotebookMeta;
  loaded: boolean;
  syncing: boolean;
  syncError: string | null;
  restoreNotice: { type: 'ok' | 'err'; text: string } | null;
  unackedMatches: LiveNoteMatch[];
  browserNotifyOn: boolean;
  createNote: (initial?: { num?: string; note?: string }) => string;
  updateNote: (
    id: string,
    patch: Partial<Pick<NoteItem, 'num' | 'note' | 'boxEnabled' | 'alertEnabled' | 'reminder'>>
  ) => void;
  deleteNote: (id: string) => void;
  ensureVaultCreated: () => Promise<{ vaultId: string; vaultKeyB64: string }>;
  markBackupAcked: () => Promise<void>;
  restoreFromToken: (rawInput: string) => Promise<number>;
  linkGoogle: () => Promise<void>;
  unlinkGoogle: () => Promise<void>;
  acknowledgeMatch: (matchKey: string) => void;
  acknowledgeMatchesForNote: (noteId: string) => void;
  dismissAllMatches: () => void;
  clearRestoreNotice: () => void;
  toggleBrowserNotifications: () => Promise<boolean>;
}

const NotesContext = createContext<NotesContextValue | null>(null);

export const NotesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isZh, t } = useLanguage();
  const [state, setState] = useState<NotebookState>(createEmptyNotebookState);
  const [loaded, setLoaded] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [restoreNotice, setRestoreNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [unackedMatches, setUnackedMatches] = useState<LiveNoteMatch[]>([]);
  const [browserNotifyOn, setBrowserNotifyOn] = useState<boolean>(() => {
    try {
      return (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted' &&
        localStorage.getItem(NOTIFY_PREF_KEY) === '1'
      );
    } catch {
      return false;
    }
  });

  const stateRef = useRef<NotebookState>(state);
  stateRef.current = state;
  const isZhRef = useRef(isZh);
  isZhRef.current = isZh;
  const notifyOnRef = useRef(browserNotifyOn);
  notifyOnRef.current = browserNotifyOn;

  const cloudSyncTimerRef = useRef<number | null>(null);
  const docsByRegionRef = useRef<Partial<Record<LiveRegion, LiveDrawFirestoreDoc | null>>>({});
  const localLoadPromiseRef = useRef<Promise<NotebookState> | null>(null);
  const linkingGoogleRef = useRef(false);

  const scheduleCloudSync = useCallback((nextState: NotebookState) => {
    if (!nextState.meta.vault && !nextState.meta.google) return;
    if (cloudSyncTimerRef.current) window.clearTimeout(cloudSyncTimerRef.current);
    cloudSyncTimerRef.current = window.setTimeout(async () => {
      setSyncing(true);
      setSyncError(null);
      try {
        const syncedAt = await syncNotebookToCloud(stateRef.current);
        if (syncedAt > 0) {
          const updated: NotebookState = {
            ...stateRef.current,
            meta: { ...stateRef.current.meta, lastSyncedAt: syncedAt }
          };
          stateRef.current = updated;
          setState(updated);
          await saveDualNotebook(updated);
        }
      } catch {
        setSyncError('sync_failed');
      } finally {
        setSyncing(false);
      }
    }, 1500);
  }, []);

  const commitState = useCallback(
    (updater: (prev: NotebookState) => NotebookState, syncCloud = true) => {
      const next = updater(stateRef.current);
      stateRef.current = next;
      setState(next);
      void saveDualNotebook(next);
      if (next.notes.length > 0) void requestPersistentStorageOnce();
      if (syncCloud) scheduleCloudSync(next);
    },
    [scheduleCloudSync]
  );

  // Initial load + #restore= hash handling + background cloud pull
  useEffect(() => {
    let active = true;
    const localPromise = loadDualNotebook();
    localLoadPromiseRef.current = localPromise;

    (async () => {
      const initial = await localPromise;
      if (!active) return;
      stateRef.current = initial;
      setState(initial);
      setLoaded(true);

      // Handle #restore=<vaultId>.<key> URL if present
      if (typeof window !== 'undefined' && window.location.hash.includes('restore=')) {
        const parsed = parseRestoreToken(window.location.hash);
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
        if (!parsed) {
          setRestoreNotice({
            type: 'err',
            text: isZhRef.current
              ? '恢复链接格式无效，本机现有笔记保持不变。'
              : 'Invalid recovery link; existing local notes were kept.'
          });
        } else {
          try {
            const remote = await pullVaultState(parsed.vaultId, parsed.vaultKeyB64);
            if (!active) return;
            if (remote) {
              // Merge against latest stateRef.current so edits made during fetch are preserved
              const merged = mergeNotebookStates(stateRef.current, remote);
              merged.meta.vault = parsed;
              merged.meta.backupAcked = true;
              stateRef.current = merged;
              setState(merged);
              await saveDualNotebook(merged);
              setRestoreNotice({
                type: 'ok',
                text: isZhRef.current
                  ? `已恢复并同步 ${merged.notes.length} 条心水笔记。`
                  : `Restored and synced ${merged.notes.length} notes.`
              });
            } else {
              setRestoreNotice({
                type: 'err',
                text: isZhRef.current
                  ? '未找到对应的云端恢复仓库，请确认恢复卡是否有效。'
                  : 'Cloud vault not found for this recovery card.'
              });
            }
          } catch (err) {
            if (active) {
              setRestoreNotice({
                type: 'err',
                text:
                  err instanceof VaultDecryptError
                    ? isZhRef.current
                      ? '恢复密钥不匹配或云端数据异常，本机笔记保持不变。'
                      : 'Recovery key mismatch or corrupted cloud vault; local notes were kept.'
                    : isZhRef.current
                      ? '恢复云端笔记失败，请稍后重试。'
                      : 'Failed to restore notes from cloud. Please try again.'
              });
            }
          }
        }
      } else if (initial.meta.vault || initial.meta.google) {
        // Silent background reconciliation from cloud
        try {
          const vRemote = initial.meta.vault
            ? await pullVaultState(initial.meta.vault.vaultId, initial.meta.vault.vaultKeyB64)
            : null;
          const gRemote = initial.meta.google
            ? await pullGoogleUserState(initial.meta.google.uid)
            : null;
          if (!active) return;

          // Merge against the latest stateRef.current after awaits
          let merged = stateRef.current;
          let changed = false;
          if (vRemote) {
            merged = mergeNotebookStates(merged, vRemote);
            changed = true;
          }
          if (gRemote) {
            merged = mergeNotebookStates(merged, gRemote);
            changed = true;
          }
          if (changed) {
            stateRef.current = merged;
            setState(merged);
            await saveDualNotebook(merged);
          }
        } catch {
          // Offline or transient network error; local copy remains authoritative
        }
      }
    })();

    return () => {
      active = false;
      if (cloudSyncTimerRef.current) window.clearTimeout(cloudSyncTimerRef.current);
    };
  }, []);

  // Keep Google auth metadata synced if user completed signInWithRedirect
  useEffect(() => {
    let unsub: (() => void) | null = null;
    let cancelled = false;
    void import('../lib/firebase.ts').then(({ subscribeGoogleAuth }) => {
      if (cancelled) return;
      void subscribeGoogleAuth(async (user) => {
        if (cancelled || !user || linkingGoogleRef.current) return;
        if (localLoadPromiseRef.current) {
          await localLoadPromiseRef.current;
        }
        if (cancelled || linkingGoogleRef.current) return;
        if (stateRef.current.meta.google?.uid === user.uid) return;
        try {
          const gRemote = await pullGoogleUserState(user.uid);
          if (cancelled || linkingGoogleRef.current) return;
          const latest = stateRef.current;
          let next = gRemote ? mergeNotebookStates(latest, gRemote) : { ...latest };
          next = {
            ...next,
            meta: {
              ...next.meta,
              backupAcked: true,
              google: user
            }
          };
          stateRef.current = next;
          setState(next);
          await saveDualNotebook(next);
          await syncNotebookToCloud(next);
        } catch {
          setSyncError('sync_failed');
        }
      }).then((fn) => {
        if (cancelled) fn();
        else unsub = fn;
      });
    });

    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, []);

  const recomputeMatches = useCallback(() => {
    const validNotes = stateRef.current.notes.filter(
      (n) => /^\d{4}$/.test(n.num) && n.alertEnabled !== false
    );
    if (validNotes.length === 0) {
      setUnackedMatches([]);
      return;
    }

    const dismissed = readStringSet(MATCH_DISMISSED_KEY);
    const toastSeen = readStringSet(TOAST_SEEN_KEY);
    const collected: LiveNoteMatch[] = [];
    const seenKeys = new Set<string>();

    for (const region of REGIONS) {
      const docData = docsByRegionRef.current[region] ?? null;
      const hits = matchNotesAgainstLiveDoc(validNotes, region, docData);
      for (const hit of hits) {
        if (seenKeys.has(hit.matchKey)) continue;
        seenKeys.add(hit.matchKey);
        if (!dismissed.has(hit.matchKey)) {
          collected.push(hit);
        }
        if (!toastSeen.has(hit.matchKey)) {
          toastSeen.add(hit.matchKey);
          if (
            notifyOnRef.current &&
            typeof Notification !== 'undefined' &&
            Notification.permission === 'granted'
          ) {
            try {
              const body = formatNeutralMatchMessage(hit, isZhRef.current);
              new Notification('4DNova', { body, tag: hit.matchKey });
            } catch {
              // Ignore Notification failure on mobile WebViews
            }
          }
        }
      }
    }

    writeStringSet(TOAST_SEEN_KEY, toastSeen, 250);
    setUnackedMatches(collected);
  }, []);

  const hasFourDigitNote = useMemo(
    () => state.notes.some((n) => /^\d{4}$/.test(n.num) && n.alertEnabled !== false),
    [state.notes]
  );

  // Lazy-subscribe to live_draws ONLY when user actually has >= 1 valid 4D note
  useEffect(() => {
    if (!hasFourDigitNote) {
      setUnackedMatches([]);
      return;
    }
    let cancelled = false;
    let unsubs: (() => void)[] = [];
    void import('../lib/firebase.ts').then(({ subscribeLiveDraw }) => {
      if (cancelled) return;
      unsubs = REGIONS.map((region) =>
        subscribeLiveDraw(
          region,
          (docData) => {
            docsByRegionRef.current[region] = docData;
            recomputeMatches();
          },
          () => {
            // Non-fatal: match silently waits for next successful connection
          }
        )
      );
      recomputeMatches();
    });
    return () => {
      cancelled = true;
      for (const u of unsubs) u();
    };
  }, [hasFourDigitNote, recomputeMatches]);

  // Re-evaluate immediately when note digits or Box toggle change
  useEffect(() => {
    if (hasFourDigitNote) recomputeMatches();
  }, [state.notes, hasFourDigitNote, recomputeMatches]);

  const createNote = useCallback(
    (initial?: { num?: string; note?: string }) => {
      const now = Date.now();
      const id = makeNoteId();
      const item: NoteItem = {
        id,
        num: normalizeNoteNum(initial?.num || ''),
        note: sanitizeNoteMemo(initial?.note || ''),
        boxEnabled: true,
        alertEnabled: true,
        createdAt: now,
        updatedAt: now
      };
      commitState((prev) => ({
        ...prev,
        notes: [item, ...prev.notes].slice(0, 200)
      }));
      return id;
    },
    [commitState]
  );

  const updateNote = useCallback(
    (
      id: string,
      patch: Partial<Pick<NoteItem, 'num' | 'note' | 'boxEnabled' | 'alertEnabled' | 'reminder'>>
    ) => {
      commitState((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.id === id
            ? {
                ...n,
                ...(patch.num !== undefined ? { num: normalizeNoteNum(patch.num) } : {}),
                ...(patch.note !== undefined ? { note: sanitizeNoteMemo(patch.note) } : {}),
                ...(patch.boxEnabled !== undefined ? { boxEnabled: patch.boxEnabled } : {}),
                ...(patch.alertEnabled !== undefined ? { alertEnabled: patch.alertEnabled } : {}),
                ...('reminder' in patch
                  ? patch.reminder
                    ? { reminder: patch.reminder }
                    : {}
                  : n.reminder
                    ? { reminder: n.reminder }
                    : {}),
                updatedAt: Date.now()
              }
            : n
        )
      }));
    },
    [commitState]
  );

  const deleteNote = useCallback(
    (id: string) => {
      commitState((prev) => ({
        ...prev,
        notes: prev.notes.filter((n) => n.id !== id),
        deletedIds: { ...prev.deletedIds, [id]: Date.now() }
      }));
      setUnackedMatches((prev) => prev.filter((m) => m.noteId !== id));
    },
    [commitState]
  );

  const ensureVaultCreated = useCallback(async () => {
    const existing = stateRef.current.meta.vault;
    if (existing) {
      await syncNotebookToCloud(stateRef.current);
      return existing;
    }
    const creds = generateVaultCredentials();
    const next: NotebookState = {
      ...stateRef.current,
      meta: {
        ...stateRef.current.meta,
        vault: creds
      }
    };
    stateRef.current = next;
    setState(next);
    await saveDualNotebook(next);
    setSyncing(true);
    try {
      const syncedAt = await syncNotebookToCloud(next);
      if (syncedAt > 0) {
        const withTs: NotebookState = {
          ...stateRef.current,
          meta: { ...stateRef.current.meta, lastSyncedAt: syncedAt }
        };
        stateRef.current = withTs;
        setState(withTs);
        await saveDualNotebook(withTs);
      }
    } finally {
      setSyncing(false);
    }
    return creds;
  }, []);

  const markBackupAcked = useCallback(async () => {
    const next: NotebookState = {
      ...stateRef.current,
      meta: { ...stateRef.current.meta, backupAcked: true }
    };
    stateRef.current = next;
    setState(next);
    await saveDualNotebook(next);
    if (next.meta.vault || next.meta.google) {
      setSyncing(true);
      setSyncError(null);
      try {
        const syncedAt = await syncNotebookToCloud(next);
        if (syncedAt > 0) {
          const updated: NotebookState = {
            ...stateRef.current,
            meta: { ...stateRef.current.meta, lastSyncedAt: syncedAt }
          };
          stateRef.current = updated;
          setState(updated);
          await saveDualNotebook(updated);
        }
      } catch {
        setSyncError('sync_failed');
      } finally {
        setSyncing(false);
      }
    }
  }, []);

  const restoreFromToken = useCallback(async (rawInput: string) => {
    const parsed = parseRestoreToken(rawInput);
    if (!parsed) {
      throw new Error(
        isZhRef.current ? '无效的恢复卡二维码或备份代码' : 'Invalid recovery card QR or code'
      );
    }
    let remote: NotebookState | null = null;
    try {
      remote = await pullVaultState(parsed.vaultId, parsed.vaultKeyB64);
    } catch (err) {
      if (err instanceof VaultDecryptError) {
        throw new Error(
          isZhRef.current
            ? '恢复密钥不匹配或云端数据异常，请确认恢复卡是否正确。'
            : 'Recovery card key does not match or cloud data is corrupted.'
        );
      }
      throw new Error(
        isZhRef.current ? '连接云端恢复失败，请检查网络后重试。' : 'Failed to reach cloud backup.'
      );
    }
    if (!remote) {
      throw new Error(
        isZhRef.current ? '找不到对应的云端备份记录' : 'No cloud backup found for this card'
      );
    }
    const merged = mergeNotebookStates(stateRef.current, remote);
    merged.meta.vault = parsed;
    merged.meta.backupAcked = true;
    stateRef.current = merged;
    setState(merged);
    await saveDualNotebook(merged);
    try {
      await syncNotebookToCloud(merged);
      setSyncError(null);
    } catch {
      setSyncError('sync_failed');
    }
    return merged.notes.length;
  }, []);

  const linkGoogle = useCallback(async () => {
    linkingGoogleRef.current = true;
    setSyncing(true);
    setSyncError(null);
    try {
      const { signInWithGooglePopupOrRedirect } = await import('../lib/firebase.ts');
      const user = await signInWithGooglePopupOrRedirect();
      if (!user) return;
      let remote: NotebookState | null = null;
      try {
        remote = await pullGoogleUserState(user.uid);
      } catch {
        // Proceed with local state if remote doc cannot be read yet; cloud sync below will retry
      }
      const latest = stateRef.current;
      let next = remote ? mergeNotebookStates(latest, remote) : { ...latest };
      next = {
        ...next,
        meta: {
          ...next.meta,
          backupAcked: true,
          google: user
        }
      };
      stateRef.current = next;
      setState(next);
      await saveDualNotebook(next);
      try {
        const syncedAt = await syncNotebookToCloud(next);
        if (syncedAt > 0) {
          const withTs: NotebookState = {
            ...stateRef.current,
            meta: { ...stateRef.current.meta, lastSyncedAt: syncedAt }
          };
          stateRef.current = withTs;
          setState(withTs);
          await saveDualNotebook(withTs);
        }
      } catch {
        setSyncError('sync_failed');
      }
    } finally {
      linkingGoogleRef.current = false;
      setSyncing(false);
    }
  }, []);

  const unlinkGoogle = useCallback(async () => {
    const { signOutGoogleUser } = await import('../lib/firebase.ts');
    await signOutGoogleUser();
    const { google: _removed, ...restMeta } = stateRef.current.meta;
    const next: NotebookState = {
      ...stateRef.current,
      meta: restMeta
    };
    stateRef.current = next;
    setState(next);
    await saveDualNotebook(next);
  }, []);

  const acknowledgeMatch = useCallback((matchKey: string) => {
    const dismissed = readStringSet(MATCH_DISMISSED_KEY);
    dismissed.add(matchKey);
    writeStringSet(MATCH_DISMISSED_KEY, dismissed, 300);
    setUnackedMatches((prev) => prev.filter((m) => m.matchKey !== matchKey));
  }, []);

  const acknowledgeMatchesForNote = useCallback((noteId: string) => {
    setUnackedMatches((prev) => {
      const targetKeys = prev.filter((m) => m.noteId === noteId).map((m) => m.matchKey);
      if (targetKeys.length === 0) return prev;
      const dismissed = readStringSet(MATCH_DISMISSED_KEY);
      for (const k of targetKeys) dismissed.add(k);
      writeStringSet(MATCH_DISMISSED_KEY, dismissed, 300);
      return prev.filter((m) => m.noteId !== noteId);
    });
  }, []);

  const dismissAllMatches = useCallback(() => {
    setUnackedMatches((prev) => {
      if (prev.length === 0) return prev;
      const dismissed = readStringSet(MATCH_DISMISSED_KEY);
      for (const m of prev) dismissed.add(m.matchKey);
      writeStringSet(MATCH_DISMISSED_KEY, dismissed, 300);
      return [];
    });
  }, []);

  const clearRestoreNotice = useCallback(() => setRestoreNotice(null), []);

  const toggleBrowserNotifications = useCallback(async () => {
    if (typeof Notification === 'undefined') return false;
    if (browserNotifyOn) {
      try {
        localStorage.setItem(NOTIFY_PREF_KEY, '0');
      } catch {
        // Ignore
      }
      setBrowserNotifyOn(false);
      return false;
    }
    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }
    const enabled = perm === 'granted';
    try {
      localStorage.setItem(NOTIFY_PREF_KEY, enabled ? '1' : '0');
    } catch {
      // Ignore
    }
    setBrowserNotifyOn(enabled);
    return enabled;
  }, [browserNotifyOn]);

  const value = useMemo<NotesContextValue>(
    () => ({
      notes: state.notes,
      meta: state.meta,
      loaded,
      syncing,
      syncError,
      restoreNotice,
      unackedMatches,
      browserNotifyOn,
      createNote,
      updateNote,
      deleteNote,
      ensureVaultCreated,
      markBackupAcked,
      restoreFromToken,
      linkGoogle,
      unlinkGoogle,
      acknowledgeMatch,
      acknowledgeMatchesForNote,
      dismissAllMatches,
      clearRestoreNotice,
      toggleBrowserNotifications
    }),
    [
      state.notes,
      state.meta,
      loaded,
      syncing,
      syncError,
      restoreNotice,
      unackedMatches,
      browserNotifyOn,
      createNote,
      updateNote,
      deleteNote,
      ensureVaultCreated,
      markBackupAcked,
      restoreFromToken,
      linkGoogle,
      unlinkGoogle,
      acknowledgeMatch,
      acknowledgeMatchesForNote,
      dismissAllMatches,
      clearRestoreNotice,
      toggleBrowserNotifications
    ]
  );

  void t;
  return <NotesContext.Provider value={value}>{children}</NotesContext.Provider>;
};

export function useNotes(): NotesContextValue {
  const ctx = useContext(NotesContext);
  if (!ctx) throw new Error('useNotes must be used within NotesProvider');
  return ctx;
}
