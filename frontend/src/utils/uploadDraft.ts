export type UploadDraft = {
  title: string;
  description: string;
  ageRating: 'unrated' | '0+' | '12+' | '16+' | '18+';
  visibility: 'public' | 'unlisted' | 'private';
  seriesTitle: string;
  seasonNumber: number;
  episodeNumber: number;
  duration: string;
  fileName: string;
  fileSize: number;
  videoUrl: string;
  processing: boolean;
  updatedAt: number;
};

export const UPLOAD_DRAFT_CHANGED_EVENT = 'kiq-upload-draft-changed';
export const UPLOAD_MODAL_VISIBILITY_EVENT = 'kiq-upload-modal-visibility';

const STORAGE_KEY = 'kiq-upload-draft-v1';
const DB_NAME = 'kiq-upload-draft-files';
const STORE_NAME = 'files';
const DB_VERSION = 1;

type UploadDraftFileKey = 'video' | 'thumbnail';

type StoredDraftFile = {
  blob: Blob;
  name: string;
  type: string;
  lastModified: number;
};

const notifyDraftChanged = () => {
  window.dispatchEvent(new Event(UPLOAD_DRAFT_CHANGED_EVENT));
};

export const readUploadDraft = (): UploadDraft | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const draft = JSON.parse(raw) as Partial<UploadDraft>;
    if (!draft.fileName || typeof draft.updatedAt !== 'number') return null;

    return {
      title: typeof draft.title === 'string' ? draft.title : '',
      description: typeof draft.description === 'string' ? draft.description : '',
      ageRating: ['0+', '12+', '16+', '18+'].includes(draft.ageRating || '') ? draft.ageRating! : 'unrated',
      visibility: ['public', 'unlisted', 'private'].includes(draft.visibility || '') ? draft.visibility! : 'public',
      seriesTitle: typeof draft.seriesTitle === 'string' ? draft.seriesTitle : '',
      seasonNumber: Number.isInteger(draft.seasonNumber) && (draft.seasonNumber ?? 0) >= 0 ? draft.seasonNumber! : 0,
      episodeNumber: Number.isInteger(draft.episodeNumber) && (draft.episodeNumber ?? 0) >= 0 ? draft.episodeNumber! : 0,
      duration: typeof draft.duration === 'string' ? draft.duration : '00:00',
      fileName: draft.fileName,
      fileSize: typeof draft.fileSize === 'number' ? draft.fileSize : 0,
      videoUrl: typeof draft.videoUrl === 'string' ? draft.videoUrl : '',
      processing: Boolean(draft.processing),
      updatedAt: draft.updatedAt,
    };
  } catch {
    return null;
  }
};

export const saveUploadDraft = (draft: UploadDraft) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    notifyDraftChanged();
  } catch {
    // Keep the draft in memory if persistent storage is unavailable.
  }
};

const openDraftDb = (): Promise<IDBDatabase | null> => {
  if (!('indexedDB' in window)) return Promise.resolve(null);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

export const saveUploadDraftFile = async (key: UploadDraftFileKey, file: File) => {
  const db = await openDraftDb();
  if (!db) return;

  const stored: StoredDraftFile = {
    blob: file.slice(0, file.size, file.type),
    name: file.name,
    type: file.type,
    lastModified: file.lastModified,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(stored, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  db.close();
};

export const readUploadDraftFile = async (key: UploadDraftFileKey): Promise<File | null> => {
  const db = await openDraftDb();
  if (!db) return null;

  const result = await new Promise<unknown>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const request = tx.objectStore(STORE_NAME).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  db.close();

  if (result instanceof File) return result;

  if (
    result
    && typeof result === 'object'
    && 'blob' in result
    && (result as StoredDraftFile).blob instanceof Blob
  ) {
    const stored = result as StoredDraftFile;
    return new File(
      [stored.blob],
      stored.name || (key === 'video' ? 'draft-video' : 'draft-thumbnail'),
      {
        type: stored.type || stored.blob.type,
        lastModified: stored.lastModified || Date.now(),
      },
    );
  }

  if (result instanceof Blob) {
    return new File(
      [result],
      key === 'video' ? 'draft-video' : 'draft-thumbnail',
      { type: result.type, lastModified: Date.now() },
    );
  }

  return null;
};

export const deleteUploadDraftFile = async (key: UploadDraftFileKey) => {
  const db = await openDraftDb();
  if (!db) return;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  db.close();
};

const clearUploadDraftFiles = async () => {
  const db = await openDraftDb();
  if (!db) return;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  db.close();
};

export const clearUploadDraft = () => {
  localStorage.removeItem(STORAGE_KEY);
  void clearUploadDraftFiles().catch(() => undefined);
  notifyDraftChanged();
};

