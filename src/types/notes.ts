export interface NoteItem {
  id: string;
  num: string;
  note: string;
  boxEnabled: boolean;
  alertEnabled?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface VaultBackupInfo {
  vaultId: string;
  vaultKeyB64: string;
}

export interface GoogleBackupInfo {
  uid: string;
  email?: string;
}

export interface NotebookMeta {
  backupAcked: boolean;
  vault?: VaultBackupInfo;
  google?: GoogleBackupInfo;
  lastSyncedAt?: number;
}

export interface NotebookState {
  v: 1;
  notes: NoteItem[];
  deletedIds: Record<string, number>;
  meta: NotebookMeta;
}

export interface DualStorageAdapters {
  readLocalStorage: (key: string) => string | null;
  writeLocalStorage: (key: string, value: string) => void;
  readIndexedDb: (key: string) => Promise<string | null>;
  writeIndexedDb: (key: string, value: string) => Promise<void>;
}
