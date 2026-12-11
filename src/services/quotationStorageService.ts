import {
  QuotationData,
  QuotationImage,
  QuotationMediaPayload,
  SavedQuotation,
} from '../types/costing';

const DB_NAME = 'embroidery_quotations_media_v1';
const DB_VERSION = 1;
const MEDIA_STORE = 'quotationMedia';
const LOCAL_QUOTATIONS_STORE = 'localQuotations';

interface StoredMediaRecord extends QuotationMediaPayload {
  id: string;
  updatedAt: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openMediaDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is unavailable in this environment.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MEDIA_STORE)) {
        db.createObjectStore(MEDIA_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(LOCAL_QUOTATIONS_STORE)) {
        db.createObjectStore(LOCAL_QUOTATIONS_STORE, { keyPath: 'id' });
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open quotation IndexedDB.'));
    };
  });

  return dbPromise;
}

function txDone<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB request failed.'));
  });
}

function cloneImage(img: QuotationImage): QuotationImage {
  return {
    id: String(img.id || ''),
    dataUrl: String(img.dataUrl || ''),
    name: String(img.name || ''),
    caption: String(img.caption || ''),
  };
}

export function stripMediaFromQuotation(q: QuotationData): QuotationData {
  return {
    ...q,
    sampleImage: null,
    images: [],
  };
}

export async function saveQuotationMediaToIdb(
  id: string,
  sampleImage: QuotationImage | null | undefined,
  images: QuotationImage[]
): Promise<void> {
  try {
    const db = await openMediaDb();
    const tx = db.transaction(MEDIA_STORE, 'readwrite');
    const store = tx.objectStore(MEDIA_STORE);
    const record: StoredMediaRecord = {
      id,
      sampleImage: sampleImage ? cloneImage(sampleImage) : null,
      images: (images || []).map(cloneImage),
      updatedAt: new Date().toISOString(),
    };
    await txDone(store.put(record));
  } catch {
    // Graceful no-op if browser blocks IndexedDB
  }
}

export async function getQuotationMediaFromIdb(id: string): Promise<QuotationMediaPayload> {
  try {
    const db = await openMediaDb();
    const tx = db.transaction(MEDIA_STORE, 'readonly');
    const store = tx.objectStore(MEDIA_STORE);
    const result = (await txDone(store.get(id))) as StoredMediaRecord | undefined;
    if (!result) {
      return { sampleImage: null, images: [] };
    }
    return {
      sampleImage: result.sampleImage ? cloneImage(result.sampleImage) : null,
      images: Array.isArray(result.images) ? result.images.map(cloneImage) : [],
    };
  } catch {
    return { sampleImage: null, images: [] };
  }
}

export async function deleteQuotationMediaFromIdb(id: string): Promise<void> {
  try {
    const db = await openMediaDb();
    const tx = db.transaction(MEDIA_STORE, 'readwrite');
    await txDone(tx.objectStore(MEDIA_STORE).delete(id));
  } catch {
    // Ignore storage error
  }
}

export async function clearQuotationMediaInIdb(ids?: string[]): Promise<void> {
  try {
    const db = await openMediaDb();
    const tx = db.transaction(MEDIA_STORE, 'readwrite');
    const store = tx.objectStore(MEDIA_STORE);
    if (!ids) {
      await txDone(store.clear());
    } else {
      await Promise.all(ids.map((id) => txDone(store.delete(id))));
    }
  } catch {
    // Ignore storage error
  }
}

export async function getAllLocalQuotationsFromIdb(): Promise<SavedQuotation[]> {
  try {
    const db = await openMediaDb();
    const tx = db.transaction(LOCAL_QUOTATIONS_STORE, 'readonly');
    const list = (await txDone(tx.objectStore(LOCAL_QUOTATIONS_STORE).getAll())) as SavedQuotation[];
    if (!Array.isArray(list)) return [];
    return list.sort((a, b) => {
      const ta = new Date(a.savedAt).getTime();
      const tb = new Date(b.savedAt).getTime();
      return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
    });
  } catch {
    return [];
  }
}

export async function saveLocalQuotationToIdb(entry: SavedQuotation): Promise<void> {
  try {
    const db = await openMediaDb();
    await saveQuotationMediaToIdb(
      entry.id,
      entry.quotation.sampleImage,
      entry.quotation.images || []
    );
    const metadataEntry: SavedQuotation = {
      ...entry,
      quotation: stripMediaFromQuotation(entry.quotation),
    };
    const tx = db.transaction(LOCAL_QUOTATIONS_STORE, 'readwrite');
    await txDone(tx.objectStore(LOCAL_QUOTATIONS_STORE).put(metadataEntry));
  } catch {
    // Ignore storage error
  }
}

export async function deleteLocalQuotationFromIdb(id: string): Promise<void> {
  try {
    const db = await openMediaDb();
    const tx = db.transaction([LOCAL_QUOTATIONS_STORE, MEDIA_STORE], 'readwrite');
    await Promise.all([
      txDone(tx.objectStore(LOCAL_QUOTATIONS_STORE).delete(id)),
      txDone(tx.objectStore(MEDIA_STORE).delete(id)),
    ]);
  } catch {
    // Ignore storage error
  }
}

export async function clearLocalQuotationsInIdb(): Promise<void> {
  try {
    const db = await openMediaDb();
    const existing = await getAllLocalQuotationsFromIdb();
    const tx = db.transaction([LOCAL_QUOTATIONS_STORE, MEDIA_STORE], 'readwrite');
    const qStore = tx.objectStore(LOCAL_QUOTATIONS_STORE);
    const mStore = tx.objectStore(MEDIA_STORE);
    await txDone(qStore.clear());
    await Promise.all(existing.map((item) => txDone(mStore.delete(item.id))));
  } catch {
    // Ignore storage error
  }
}

export async function hydrateSavedQuotationWithMedia(
  entry: SavedQuotation
): Promise<QuotationData> {
  const media = await getQuotationMediaFromIdb(entry.id);
  return {
    ...entry.quotation,
    sampleImage: media.sampleImage ?? entry.quotation.sampleImage ?? null,
    images:
      media.images.length > 0
        ? media.images
        : Array.isArray(entry.quotation.images)
        ? entry.quotation.images
        : [],
  };
}
