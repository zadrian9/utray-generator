import type { SavedProfile } from '../types/config';

export type StorageMode = 'browser' | 'folder';

export interface StorageEstimateInfo {
  usage: number;
  quota: number;
  supported: boolean;
}

export interface PersistenceInfo {
  supported: boolean;
  persisted: boolean;
}

export interface FolderSyncResult {
  profiles: SavedProfile[];
  folderName: string | null;
  needsReconnect: boolean;
  staleFallback: boolean;
}

const APP_SLUG = 'slotbit';
const DB_NAME = 'slotbit-finity-generator-db';
const DB_VERSION = 1;
const STORE_PROFILES = 'profiles';
const STORE_SETTINGS = 'settings';
const STORAGE_MODE_KEY = 'slotbit-finity-generator:storage_mode';
const ACTIVE_PROFILE_KEY = 'slotbit-finity-generator:active_profile';
const CHANNEL_NAME = 'slotbit-finity-generator-sync';
export const SCHEMA_VERSION = 1;

// TypeScript declarations for File System Access API
interface FsDirHandle extends FileSystemDirectoryHandle {
  queryPermission(desc?: { mode?: 'read' | 'readwrite' }): Promise<PermissionState>;
  requestPermission(desc?: { mode?: 'read' | 'readwrite' }): Promise<PermissionState>;
  values(): AsyncIterableIterator<FileSystemHandle>;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PROFILES)) {
          db.createObjectStore(STORE_PROFILES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
          db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
        }
      };
      req.onerror = () => {
        dbPromise = null;
        reject(req.error);
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          dbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
    });
  }
  return dbPromise;
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getSetting<T>(key: string): Promise<T | null> {
  const db = await openDB();
  const tx = db.transaction(STORE_SETTINGS, 'readonly');
  const rec = await idbReq<{ key: string; value: T } | undefined>(
    tx.objectStore(STORE_SETTINGS).get(key),
  );
  return rec ? rec.value : null;
}

async function setSetting<T>(key: string, value: T): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_SETTINGS, 'readwrite');
  await idbReq(tx.objectStore(STORE_SETTINGS).put({ key, value }));
}

async function deleteSetting(key: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_SETTINGS, 'readwrite');
  await idbReq(tx.objectStore(STORE_SETTINGS).delete(key));
}

export function getStorageMode(): StorageMode {
  try {
    const v = localStorage.getItem(STORAGE_MODE_KEY);
    return v === 'folder' ? 'folder' : 'browser';
  } catch {
    return 'browser';
  }
}

export function setStorageMode(mode: StorageMode): void {
  try {
    localStorage.setItem(STORAGE_MODE_KEY, mode);
  } catch {
    // ignore in restricted contexts
  }
}

export function getActiveProfileId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_PROFILE_KEY);
  } catch {
    return null;
  }
}

export function setActiveProfileId(id: string | null): void {
  try {
    if (id) {
      localStorage.setItem(ACTIVE_PROFILE_KEY, id);
    } else {
      localStorage.removeItem(ACTIVE_PROFILE_KEY);
    }
  } catch {
    // ignore
  }
}

export function isFolderApiSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

// Serialized per-ID disk write queue
const writeQueues = new Map<string, Promise<void>>();

function sanitizeId(id: string): string {
  return String(id).replace(/[/\\:*?"<>|]/g, '_');
}

function writeProfileFile(
  dirHandle: FsDirHandle,
  profile: SavedProfile,
): Promise<void> {
  const safeId = sanitizeId(profile.id);
  const prev = writeQueues.get(safeId) || Promise.resolve();
  const next = prev.then(async () => {
    const fh = await dirHandle.getFileHandle(`${safeId}.${APP_SLUG}.json`, {
      create: true,
    });
    const writable = await fh.createWritable();
    try {
      await writable.write(JSON.stringify(profile, null, 2));
      await writable.close();
    } catch (err) {
      await writable.abort().catch(() => {});
      throw err;
    }
  });
  const tail = next
    .catch(() => {})
    .finally(() => {
      if (writeQueues.get(safeId) === tail) writeQueues.delete(safeId);
    });
  writeQueues.set(safeId, tail);
  return next;
}

export async function getAllIdbProfiles(): Promise<SavedProfile[]> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_PROFILES, 'readonly');
    const items = await idbReq<SavedProfile[]>(
      tx.objectStore(STORE_PROFILES).getAll(),
    );
    return (items || []).sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

async function putIdbProfile(profile: SavedProfile): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_PROFILES, 'readwrite');
  await idbReq(tx.objectStore(STORE_PROFILES).put(profile));
}

async function deleteIdbProfile(id: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_PROFILES, 'readwrite');
  await idbReq(tx.objectStore(STORE_PROFILES).delete(id));
}

// Multi-tab BroadcastChannel
let channel: BroadcastChannel | null = null;
export function getSyncChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME);
  }
  return channel;
}

function broadcastChange(type: string): void {
  try {
    getSyncChannel()?.postMessage({ type, ts: Date.now() });
  } catch {
    // ignore
  }
}

export async function saveProfile(
  profile: SavedProfile,
): Promise<{ wroteToDisk: boolean; needsReconnect: boolean }> {
  await putIdbProfile(profile);
  let wroteToDisk = false;
  let needsReconnect = false;

  if (getStorageMode() === 'folder' && isFolderApiSupported()) {
    const dirHandle = await getSetting<FsDirHandle>('dirHandle');
    if (dirHandle) {
      try {
        const perm = await dirHandle.queryPermission({ mode: 'readwrite' });
        if (perm === 'granted') {
          await writeProfileFile(dirHandle, profile);
          wroteToDisk = true;
        } else {
          needsReconnect = true;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'NotFoundError') {
          await deleteSetting('dirHandle');
          setStorageMode('browser');
          broadcastChange('storage-mode-changed');
        } else {
          throw err;
        }
      }
    }
  }

  broadcastChange('profiles-updated');
  return { wroteToDisk, needsReconnect };
}

export async function deleteProfile(id: string): Promise<void> {
  await deleteIdbProfile(id);

  if (getStorageMode() === 'folder' && isFolderApiSupported()) {
    const dirHandle = await getSetting<FsDirHandle>('dirHandle');
    if (dirHandle) {
      try {
        const perm = await dirHandle.queryPermission({ mode: 'readwrite' });
        if (perm === 'granted') {
          const safeId = sanitizeId(id);
          await dirHandle.removeEntry(`${safeId}.${APP_SLUG}.json`);
        }
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'NotFoundError')) {
          throw err;
        }
      }
    }
  }

  broadcastChange('profiles-updated');
}

async function readFolderProfiles(dirHandle: FsDirHandle): Promise<SavedProfile[]> {
  const folderProfiles: SavedProfile[] = [];
  for await (const entry of dirHandle.values()) {
    if (entry.kind === 'file' && entry.name.endsWith(`.${APP_SLUG}.json`)) {
      try {
        const fileHandle = entry as FileSystemFileHandle;
        const file = await fileHandle.getFile();
        const text = await file.text();
        const parsed = JSON.parse(text) as SavedProfile;
        if (parsed && typeof parsed.id === 'string' && parsed.config) {
          folderProfiles.push(parsed);
        }
      } catch {
        // Corrupted-file resilience: skip malformed JSON files
      }
    }
  }
  return folderProfiles;
}

async function reconcileProfiles(
  dirHandle: FsDirHandle,
  idbProfiles: SavedProfile[],
): Promise<SavedProfile[]> {
  const diskProfiles = await readFolderProfiles(dirHandle);
  const byId = new Map<string, SavedProfile>();

  for (const p of idbProfiles) {
    byId.set(p.id, p);
  }

  const toWriteToDisk: SavedProfile[] = [];
  const toWriteToIdb: SavedProfile[] = [];

  for (const disk of diskProfiles) {
    const local = byId.get(disk.id);
    if (!local || disk.updatedAt > local.updatedAt) {
      byId.set(disk.id, disk);
      toWriteToIdb.push(disk);
    }
  }

  for (const local of idbProfiles) {
    const onDisk = diskProfiles.find((d) => d.id === local.id);
    if (!onDisk || local.updatedAt > onDisk.updatedAt) {
      toWriteToDisk.push(local);
    }
  }

  for (const p of toWriteToIdb) {
    await putIdbProfile(p);
  }
  for (const p of toWriteToDisk) {
    await writeProfileFile(dirHandle, p);
  }

  return Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function initializeStorage(): Promise<FolderSyncResult> {
  const idbProfiles = await getAllIdbProfiles();
  if (getStorageMode() !== 'folder' || !isFolderApiSupported()) {
    return {
      profiles: idbProfiles,
      folderName: null,
      needsReconnect: false,
      staleFallback: false,
    };
  }

  const dirHandle = await getSetting<FsDirHandle>('dirHandle');
  if (!dirHandle) {
    setStorageMode('browser');
    return {
      profiles: idbProfiles,
      folderName: null,
      needsReconnect: false,
      staleFallback: false,
    };
  }

  try {
    const perm = await dirHandle.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted') {
      return {
        profiles: idbProfiles,
        folderName: dirHandle.name,
        needsReconnect: true,
        staleFallback: false,
      };
    }
    const merged = await reconcileProfiles(dirHandle, idbProfiles);
    return {
      profiles: merged,
      folderName: dirHandle.name,
      needsReconnect: false,
      staleFallback: false,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'NotFoundError') {
      await deleteSetting('dirHandle');
      setStorageMode('browser');
      return {
        profiles: idbProfiles,
        folderName: null,
        needsReconnect: false,
        staleFallback: true,
      };
    }
    return {
      profiles: idbProfiles,
      folderName: dirHandle.name,
      needsReconnect: true,
      staleFallback: false,
    };
  }
}

export async function pickLocalFolder(
  migrateExisting: boolean,
): Promise<FolderSyncResult> {
  if (!isFolderApiSupported()) {
    throw new Error('File System Access API is not supported in this browser.');
  }
  const picker = window as unknown as {
    showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FsDirHandle>;
  };
  const dirHandle = await picker.showDirectoryPicker({ mode: 'readwrite' });
  await setSetting('dirHandle', dirHandle);
  setStorageMode('folder');

  const idbProfiles = await getAllIdbProfiles();
  let profiles: SavedProfile[];
  if (migrateExisting) {
    profiles = await reconcileProfiles(dirHandle, idbProfiles);
  } else {
    profiles = await readFolderProfiles(dirHandle);
    for (const p of profiles) {
      await putIdbProfile(p);
    }
  }
  broadcastChange('storage-mode-changed');
  return {
    profiles: profiles.sort((a, b) => b.updatedAt - a.updatedAt),
    folderName: dirHandle.name,
    needsReconnect: false,
    staleFallback: false,
  };
}

export async function reconnectLocalFolder(): Promise<FolderSyncResult> {
  const dirHandle = await getSetting<FsDirHandle>('dirHandle');
  const idbProfiles = await getAllIdbProfiles();
  if (!dirHandle) {
    setStorageMode('browser');
    return {
      profiles: idbProfiles,
      folderName: null,
      needsReconnect: false,
      staleFallback: true,
    };
  }
  try {
    const perm = await dirHandle.requestPermission({ mode: 'readwrite' });
    if (perm !== 'granted') {
      return {
        profiles: idbProfiles,
        folderName: dirHandle.name,
        needsReconnect: true,
        staleFallback: false,
      };
    }
    const merged = await reconcileProfiles(dirHandle, idbProfiles);
    broadcastChange('profiles-updated');
    return {
      profiles: merged,
      folderName: dirHandle.name,
      needsReconnect: false,
      staleFallback: false,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'NotFoundError') {
      await deleteSetting('dirHandle');
      setStorageMode('browser');
      return {
        profiles: idbProfiles,
        folderName: null,
        needsReconnect: false,
        staleFallback: true,
      };
    }
    throw err;
  }
}

export async function reloadFromFolder(): Promise<FolderSyncResult> {
  return reconnectLocalFolder();
}

export async function switchToBrowserCache(): Promise<void> {
  setStorageMode('browser');
  broadcastChange('storage-mode-changed');
}

export async function clearBrowserCacheOnly(): Promise<void> {
  const db = await openDB();
  const tx = db.transaction([STORE_PROFILES, STORE_SETTINGS], 'readwrite');
  await idbReq(tx.objectStore(STORE_PROFILES).clear());
  await idbReq(tx.objectStore(STORE_SETTINGS).clear());
  setStorageMode('browser');
  setActiveProfileId(null);
  broadcastChange('profiles-updated');
}

export async function importProfilesBackup(
  incoming: SavedProfile[],
  strategy: 'merge' | 'replace',
): Promise<SavedProfile[]> {
  if (strategy === 'replace') {
    const db = await openDB();
    const tx = db.transaction(STORE_PROFILES, 'readwrite');
    await idbReq(tx.objectStore(STORE_PROFILES).clear());
  }
  for (const p of incoming) {
    if (p && typeof p.id === 'string' && p.config) {
      await saveProfile({
        ...p,
        schemaVersion: SCHEMA_VERSION,
        updatedAt: p.updatedAt || Date.now(),
      });
    }
  }
  return getAllIdbProfiles();
}

export async function getStorageEstimate(): Promise<StorageEstimateInfo> {
  try {
    if (!navigator.storage || !navigator.storage.estimate) {
      return { usage: 0, quota: 0, supported: false };
    }
    const est = await navigator.storage.estimate();
    return {
      usage: est.usage ?? 0,
      quota: est.quota ?? 0,
      supported: true,
    };
  } catch {
    return { usage: 0, quota: 0, supported: false };
  }
}

export async function getPersistenceStatus(): Promise<PersistenceInfo> {
  try {
    if (
      !navigator.storage ||
      !navigator.storage.persist ||
      !navigator.storage.persisted
    ) {
      return { supported: false, persisted: false };
    }
    const persisted = await navigator.storage.persisted();
    return { supported: true, persisted };
  } catch {
    return { supported: false, persisted: false };
  }
}

export async function requestPersistentStorage(): Promise<PersistenceInfo> {
  if (!navigator.storage || !navigator.storage.persist) {
    return { supported: false, persisted: false };
  }
  const granted = await navigator.storage.persist();
  return { supported: true, persisted: granted };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
