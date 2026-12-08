import { LocalTrackMeta, StoredMediaItem } from '../types';
import { extractAudioTags, stripAudioExtension } from './audioTags';

const DB_NAME = 'focusnest_media_db';
const DB_VERSION = 2;
const STORE_MEDIA = 'media_items';
const STORE_HANDLES = 'fs_handles';
const STORE_AUDIO_META = 'audio_track_meta';

export interface StoredDirHandleRecord {
  id: string;
  name: string;
  handle: FileSystemDirectoryHandle;
  addedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        const store = db.createObjectStore(STORE_MEDIA, { keyPath: 'id' });
        store.createIndex('kind', 'kind', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_HANDLES)) {
        db.createObjectStore(STORE_HANDLES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_AUDIO_META)) {
        db.createObjectStore(STORE_AUDIO_META, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// Automatically compress oversized images to max viewport resolution (1920x1080) to conserve local storage
export async function compressImageFile(file: File): Promise<{ blob: Blob; mimeType: string }> {
  const maxW = 1920;
  const maxH = 1080;

  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxW || height > maxH) {
        const ratio = Math.min(maxW / width, maxH / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ blob: file, mimeType: file.type });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve({ blob, mimeType: 'image/webp' });
          } else {
            resolve({ blob: file, mimeType: file.type });
          }
        },
        'image/webp',
        0.84
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file.'));
    };
    img.src = url;
  });
}

export async function saveMediaItem(item: StoredMediaItem): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readwrite');
    tx.objectStore(STORE_MEDIA).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listMediaItems(kind?: 'image' | 'video' | 'audio'): Promise<StoredMediaItem[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readonly');
    const store = tx.objectStore(STORE_MEDIA);
    const req = kind ? store.index('kind').getAll(kind) : store.getAll();
    req.onsuccess = () => {
      const items = (req.result as StoredMediaItem[]) || [];
      items.sort((a, b) => b.createdAt - a.createdAt);
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getMediaItem(id: string): Promise<StoredMediaItem | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readonly');
    const req = tx.objectStore(STORE_MEDIA).get(id);
    req.onsuccess = () => resolve((req.result as StoredMediaItem) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteMediaItem(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_MEDIA, STORE_AUDIO_META], 'readwrite');
    tx.objectStore(STORE_MEDIA).delete(id);
    tx.objectStore(STORE_AUDIO_META).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllMediaItems(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_MEDIA, STORE_HANDLES, STORE_AUDIO_META], 'readwrite');
    tx.objectStore(STORE_MEDIA).clear();
    tx.objectStore(STORE_HANDLES).clear();
    tx.objectStore(STORE_AUDIO_META).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getMediaStorageUsageBytes(): Promise<number> {
  const all = await listMediaItems();
  return all.reduce((sum, item) => sum + (item.sizeBytes || item.blob?.size || 0), 0);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// Track metadata cache (ID3 tags & album art for uploaded IndexedDB audio files)
export async function saveAudioTrackMeta(meta: LocalTrackMeta): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_AUDIO_META, 'readwrite');
    tx.objectStore(STORE_AUDIO_META).put(meta);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listAudioTrackMeta(): Promise<LocalTrackMeta[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_AUDIO_META, 'readonly');
    const req = tx.objectStore(STORE_AUDIO_META).getAll();
    req.onsuccess = () => resolve((req.result as LocalTrackMeta[]) || []);
    req.onerror = () => reject(req.error);
  });
}

// File System Access API directory handles (desktop Chrome/Edge)
export async function saveDirHandle(handle: FileSystemDirectoryHandle): Promise<StoredDirHandleRecord> {
  const db = await openDb();
  const record: StoredDirHandleRecord = {
    id: `dir-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: handle.name,
    handle,
    addedAt: Date.now(),
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_HANDLES, 'readwrite');
    tx.objectStore(STORE_HANDLES).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return record;
}

export async function listDirHandles(): Promise<StoredDirHandleRecord[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_HANDLES, 'readonly');
    const req = tx.objectStore(STORE_HANDLES).getAll();
    req.onsuccess = () => resolve((req.result as StoredDirHandleRecord[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteDirHandle(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_HANDLES, 'readwrite');
    tx.objectStore(STORE_HANDLES).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

type PermissionCapableHandle = FileSystemDirectoryHandle & {
  queryPermission?: (opts: { mode: 'read' }) => Promise<PermissionState>;
  requestPermission?: (opts: { mode: 'read' }) => Promise<PermissionState>;
  entries?: () => AsyncIterable<[string, FileSystemHandle]>;
};

export async function checkDirPermission(handle: FileSystemDirectoryHandle): Promise<PermissionState> {
  try {
    const h = handle as PermissionCapableHandle;
    if (typeof h.queryPermission === 'function') {
      return await h.queryPermission({ mode: 'read' });
    }
    return 'granted';
  } catch {
    return 'prompt';
  }
}

export async function requestDirPermission(handle: FileSystemDirectoryHandle): Promise<boolean> {
  try {
    const h = handle as PermissionCapableHandle;
    if (typeof h.requestPermission === 'function') {
      const state = await h.requestPermission({ mode: 'read' });
      return state === 'granted';
    }
    return true;
  } catch {
    return false;
  }
}

const AUDIO_EXT_RE = /\.(mp3|wav|ogg|m4a|flac|aac|opus|webm)$/i;

export async function scanAudioDirectory(
  record: StoredDirHandleRecord
): Promise<{ tracks: LocalTrackMeta[]; fileMap: Map<string, FileSystemFileHandle> }> {
  const tracks: LocalTrackMeta[] = [];
  const fileMap = new Map<string, FileSystemFileHandle>();

  const walk = async (dir: FileSystemDirectoryHandle, prefix: string, depth: number) => {
    if (depth > 4 || tracks.length >= 2000) return;
    const iterable = (dir as PermissionCapableHandle).entries?.();
    if (!iterable) return;
    for await (const [name, entry] of iterable) {
      if (tracks.length >= 2000) break;
      const relPath = prefix ? `${prefix}/${name}` : name;
      if (entry.kind === 'directory') {
        await walk(entry as FileSystemDirectoryHandle, relPath, depth + 1);
      } else if (entry.kind === 'file' && AUDIO_EXT_RE.test(name)) {
        const fileHandle = entry as FileSystemFileHandle;
        const id = `fs-${record.id}-${relPath}`;
        fileMap.set(id, fileHandle);
        // Fast initial entry using filename; tags can be parsed lazily or for first batch
        let meta: LocalTrackMeta = {
          id,
          sourceKind: 'fs-handle',
          name,
          title: stripAudioExtension(name),
          artist: record.name,
          album: prefix || record.name,
          folderHandleId: record.id,
          filePath: relPath,
        };
        if (tracks.length < 40) {
          try {
            const f = await fileHandle.getFile();
            const tags = await extractAudioTags(f, name);
            meta = {
              ...meta,
              title: tags.title,
              artist: tags.artist,
              album: tags.album || meta.album,
              coverDataUrl: tags.coverDataUrl,
              sizeBytes: f.size,
              mimeType: f.type,
            };
          } catch {
            // Skip unreadable metadata, keep filename fallback
          }
        }
        tracks.push(meta);
      }
    }
  };

  await walk(record.handle, '', 0);
  return { tracks, fileMap };
}
