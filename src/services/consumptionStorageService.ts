import {
  ConsumptionSheetData,
  QuotationImage,
  SavedConsumption,
} from '../types/costing';

const DB_NAME = 'embroidery_consumptions_v1';
const DB_VERSION = 1;
const MEDIA_STORE = 'consumptionMedia';
const LOCAL_CONSUMPTIONS_STORE = 'localConsumptions';

interface StoredConsumptionMediaRecord {
  id: string;
  imagesByItemId: Record<string, QuotationImage>;
  updatedAt: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openConsumptionDb(): Promise<IDBDatabase> {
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
      if (!db.objectStoreNames.contains(LOCAL_CONSUMPTIONS_STORE)) {
        db.createObjectStore(LOCAL_CONSUMPTIONS_STORE, { keyPath: 'id' });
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
      reject(req.error || new Error('Failed to open consumption IndexedDB.'));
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

export function extractConsumptionMediaMap(
  sheet: ConsumptionSheetData
): Record<string, QuotationImage> {
  const map: Record<string, QuotationImage> = {};
  for (const item of sheet.items || []) {
    if (item.graphicImage && item.graphicImage.dataUrl) {
      map[item.id] = cloneImage(item.graphicImage);
    }
  }
  return map;
}

export function stripMediaFromConsumptionSheet(
  sheet: ConsumptionSheetData
): ConsumptionSheetData {
  return {
    ...sheet,
    items: (sheet.items || []).map((item) => ({
      ...item,
      hasGraphicImage: Boolean(item.graphicImage || item.hasGraphicImage),
      graphicImage: null,
    })),
  };
}

export async function saveConsumptionMediaToIdb(
  id: string,
  imagesByItemId: Record<string, QuotationImage>
): Promise<void> {
  try {
    const db = await openConsumptionDb();
    const tx = db.transaction(MEDIA_STORE, 'readwrite');
    const store = tx.objectStore(MEDIA_STORE);
    const cleanedMap: Record<string, QuotationImage> = {};
    for (const [itemId, img] of Object.entries(imagesByItemId)) {
      if (img && img.dataUrl) {
        cleanedMap[itemId] = cloneImage(img);
      }
    }
    const record: StoredConsumptionMediaRecord = {
      id,
      imagesByItemId: cleanedMap,
      updatedAt: new Date().toISOString(),
    };
    await txDone(store.put(record));
  } catch {
    // Graceful no-op if IndexedDB is unavailable
  }
}

export async function getConsumptionMediaFromIdb(
  id: string
): Promise<Record<string, QuotationImage>> {
  try {
    const db = await openConsumptionDb();
    const tx = db.transaction(MEDIA_STORE, 'readonly');
    const result = (await txDone(tx.objectStore(MEDIA_STORE).get(id))) as
      | StoredConsumptionMediaRecord
      | undefined;
    if (!result || !result.imagesByItemId) return {};
    const out: Record<string, QuotationImage> = {};
    for (const [itemId, img] of Object.entries(result.imagesByItemId)) {
      if (img && img.dataUrl) {
        out[itemId] = cloneImage(img);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export async function deleteConsumptionMediaFromIdb(id: string): Promise<void> {
  try {
    const db = await openConsumptionDb();
    const tx = db.transaction(MEDIA_STORE, 'readwrite');
    await txDone(tx.objectStore(MEDIA_STORE).delete(id));
  } catch {
    // Ignore storage error
  }
}

export async function clearConsumptionMediaInIdb(ids?: string[]): Promise<void> {
  try {
    const db = await openConsumptionDb();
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

export async function getAllLocalConsumptionsFromIdb(): Promise<SavedConsumption[]> {
  try {
    const db = await openConsumptionDb();
    const tx = db.transaction(LOCAL_CONSUMPTIONS_STORE, 'readonly');
    const list = (await txDone(
      tx.objectStore(LOCAL_CONSUMPTIONS_STORE).getAll()
    )) as SavedConsumption[];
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

export async function saveLocalConsumptionToIdb(entry: SavedConsumption): Promise<void> {
  try {
    const db = await openConsumptionDb();
    const mediaMap = extractConsumptionMediaMap(entry.sheet);
    await saveConsumptionMediaToIdb(entry.id, mediaMap);
    const metadataEntry: SavedConsumption = {
      ...entry,
      sheet: stripMediaFromConsumptionSheet(entry.sheet),
    };
    const tx = db.transaction(LOCAL_CONSUMPTIONS_STORE, 'readwrite');
    await txDone(tx.objectStore(LOCAL_CONSUMPTIONS_STORE).put(metadataEntry));
  } catch {
    // Ignore storage error
  }
}

export async function deleteLocalConsumptionFromIdb(id: string): Promise<void> {
  try {
    const db = await openConsumptionDb();
    const tx = db.transaction([LOCAL_CONSUMPTIONS_STORE, MEDIA_STORE], 'readwrite');
    await Promise.all([
      txDone(tx.objectStore(LOCAL_CONSUMPTIONS_STORE).delete(id)),
      txDone(tx.objectStore(MEDIA_STORE).delete(id)),
    ]);
  } catch {
    // Ignore storage error
  }
}

export async function clearLocalConsumptionsInIdb(): Promise<void> {
  try {
    const db = await openConsumptionDb();
    const existing = await getAllLocalConsumptionsFromIdb();
    const tx = db.transaction([LOCAL_CONSUMPTIONS_STORE, MEDIA_STORE], 'readwrite');
    const cStore = tx.objectStore(LOCAL_CONSUMPTIONS_STORE);
    const mStore = tx.objectStore(MEDIA_STORE);
    await txDone(cStore.clear());
    await Promise.all(existing.map((item) => txDone(mStore.delete(item.id))));
  } catch {
    // Ignore storage error
  }
}

export async function hydrateSavedConsumptionWithMedia(
  entry: SavedConsumption
): Promise<ConsumptionSheetData> {
  const mediaMap = await getConsumptionMediaFromIdb(entry.id);
  return {
    ...entry.sheet,
    items: (entry.sheet.items || []).map((item) => ({
      ...item,
      graphicImage: mediaMap[item.id] ?? item.graphicImage ?? null,
      hasGraphicImage: Boolean(mediaMap[item.id] || item.graphicImage || item.hasGraphicImage),
    })),
  };
}
