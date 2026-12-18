// Personal reading state stays scoped to an account, resource and EPUB revision.
export function readerStorageKey(owner, slug, resource) {
  return `epub-reader-state:v1:${encodeURIComponent(owner)}:${encodeURIComponent(slug)}:${resource.id}:${resource.fileHash || 'unversioned'}`;
}

export function readReaderState(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value && typeof value === 'object' ? value : {};
  } catch { return {}; }
}

export function writeReaderState(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
}

export function normalizeReaderPlace(value) {
  if (!value || typeof value.cfi !== 'string' || value.cfi.length > 4096 || !value.cfi.startsWith('epubcfi(') || !value.cfi.endsWith(')')) return null;
  const percentage = Number(value.percentage);
  return { cfi:value.cfi, href:String(value.href || '').slice(0, 1024), chapterTitle:String(value.chapterTitle || '').slice(0, 200), excerpt:String(value.excerpt || '').slice(0, 160), percentage:Number.isFinite(percentage) ? Math.max(0, Math.min(100, percentage)) : 0 };
}

export function readReaderSession(key) {
  try { return JSON.parse(sessionStorage.getItem(key) || 'null'); }
  catch { return null; }
}

export function writeReaderSession(key, value) {
  try { sessionStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
}

const CACHE_VERSION = 'locations-1600-v1';
const MAX_INDEXES = 10;
const MAX_CACHE_BYTES = 24 * 1024 * 1024;
let databasePromise;

function database() {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise(resolve => {
    if (!globalThis.indexedDB) return resolve(null);
    let settled = false;
    const finish = value => { if (settled) { value?.close(); return; } settled = true; clearTimeout(timer); resolve(value); };
    const timer = setTimeout(() => finish(null), 1200);
    try {
      const request = indexedDB.open('digital-study-epub-cache', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('locations', { keyPath:'key' });
      request.onerror = () => finish(null);
      request.onblocked = () => finish(null);
      request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); databasePromise = null; }; finish(request.result); };
    } catch { finish(null); }
  });
  return databasePromise;
}

export function locationsCacheKey(resource) {
  return resource.fileHash ? `${CACHE_VERSION}:${resource.fileHash}` : null;
}

export async function readLocationsCache(key) {
  if (!key) return null;
  const db = await database();
  if (!db) return null;
  return new Promise(resolve => {
    let settled = false;
    const finish = value => { if (!settled) { settled = true; clearTimeout(timer); resolve(value); } };
    const timer = setTimeout(() => finish(null), 1200);
    try {
      const transaction = db.transaction('locations', 'readonly');
      const request = transaction.objectStore('locations').get(key);
      request.onsuccess = () => {
        const value = request.result;
        finish(typeof value?.data === 'string' && value.data.length < MAX_CACHE_BYTES / 2 ? value.data : null);
      };
      request.onerror = () => finish(null);
      transaction.onabort = () => finish(null);
    } catch { finish(null); }
  });
}

export async function writeLocationsCache(key, data) {
  if (!key || typeof data !== 'string' || data.length * 2 > MAX_CACHE_BYTES) return false;
  const db = await database();
  if (!db) return false;
  return new Promise(resolve => {
    try {
      const transaction = db.transaction('locations', 'readwrite');
      const store = transaction.objectStore('locations');
      const now = Date.now();
      store.put({ key, data, accessedAt:now, bytes:data.length * 2 });
      const request = store.getAll();
      request.onsuccess = () => {
        const records = request.result.sort((a, b) => b.accessedAt - a.accessedAt);
        let bytes = 0;
        records.forEach((record, index) => {
          bytes += record.bytes || record.data.length * 2;
          if (index >= MAX_INDEXES || bytes > MAX_CACHE_BYTES) store.delete(record.key);
        });
      };
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = transaction.onabort = () => resolve(false);
    } catch { resolve(false); }
  });
}
