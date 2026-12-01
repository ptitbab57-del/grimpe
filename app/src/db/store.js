// Stockage local (IndexedDB) : tout reste sur le téléphone.
import { DEFAULT_GEMINI_MODEL } from '../core/gemini.js';

const VERSION = 1;
const STORES = ['gyms', 'routes', 'photos', 'attempts', 'videos', 'settings'];
const SETTINGS_ID = 'settings';
export const DEFAULT_SETTINGS = Object.freeze({
  heightCm: 175, armSpanCm: 175, geminiKey: '', geminiModel: DEFAULT_GEMINI_MODEL, geminiConsent: false, currentGymId: null,
});

export class StoreError extends Error {
  constructor(code, cause) {
    super(code === 'plein' ? 'Le stockage du téléphone est plein' : 'Erreur de stockage');
    this.name = 'StoreError';
    this.code = code;
    this.cause = cause;
  }
}

const req = (r) => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});

function toStoreError(e) {
  if (e instanceof StoreError) return e;
  return new StoreError(e?.name === 'QuotaExceededError' ? 'plein' : 'inconnu', e);
}

class Store {
  constructor(db) { this.db = db; }

  // Exécute fn(tx) dans une seule transaction ; tout ou rien.
  _tx(names, mode, fn) {
    return new Promise((resolve, reject) => {
      let tx, result, failure = null;
      try {
        tx = this.db.transaction(names, mode);
      } catch (e) { reject(toStoreError(e)); return; }
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(toStoreError(failure ?? tx.error));
      tx.onerror = (ev) => { failure = failure ?? ev.target.error; };
      Promise.resolve()
        .then(() => fn(tx))
        .then((r) => { result = r; })
        .catch((e) => {
          failure = e;
          try { tx.abort(); } catch { reject(toStoreError(e)); }
        });
    });
  }

  get(store, id) { return this._tx([store], 'readonly', (tx) => req(tx.objectStore(store).get(id))); }
  all(store) { return this._tx([store], 'readonly', (tx) => req(tx.objectStore(store).getAll())); }
  byIndex(store, index, value) {
    return this._tx([store], 'readonly', (tx) => req(tx.objectStore(store).index(index).getAll(value)));
  }
  put(store, obj) { return this._tx([store], 'readwrite', (tx) => req(tx.objectStore(store).put(obj))); }
  delete(store, id) { return this._tx([store], 'readwrite', (tx) => req(tx.objectStore(store).delete(id))); }

  saveRouteBundle({ route, photos }) {
    return this._tx(['routes', 'photos'], 'readwrite', async (tx) => {
      await req(tx.objectStore('routes').put(route));
      for (const p of photos) await req(tx.objectStore('photos').put(p));
    });
  }

  // Point d'accroche pour l'écriture d'une vidéo (remplaçable dans les tests).
  _putVideo(objectStore, video) { return req(objectStore.put(video)); }

  saveAttempt({ attempt, video = null }) {
    return this._tx(['attempts', 'videos'], 'readwrite', async (tx) => {
      if (video) await this._putVideo(tx.objectStore('videos'), video);
      await req(tx.objectStore('attempts').put(attempt));
    });
  }

  deleteRoute(id) {
    return this._tx(['routes', 'photos', 'attempts', 'videos'], 'readwrite', async (tx) => {
      const photos = await req(tx.objectStore('photos').index('routeId').getAllKeys(id));
      for (const k of photos) await req(tx.objectStore('photos').delete(k));
      const attempts = await req(tx.objectStore('attempts').index('routeId').getAll(id));
      for (const a of attempts) {
        if (a.videoId) await req(tx.objectStore('videos').delete(a.videoId));
        await req(tx.objectStore('attempts').delete(a.id));
      }
      await req(tx.objectStore('routes').delete(id));
    });
  }

  async getSettings() {
    const s = await this.get('settings', SETTINGS_ID);
    const { id, ...rest } = s ?? {};
    return { ...DEFAULT_SETTINGS, ...rest };
  }

  async setSettings(partial) {
    const next = { ...(await this.getSettings()), ...partial };
    await this.put('settings', { id: SETTINGS_ID, ...next });
    return next;
  }

  async exportAll({ withVideos }) {
    const [gyms, routes, photos, attempts, videos, settings] = await Promise.all([
      this.all('gyms'), this.all('routes'), this.all('photos'), this.all('attempts'),
      withVideos ? this.all('videos') : Promise.resolve([]), this.getSettings(),
    ]);
    // Les Blobs sont passés tels quels : rien n'est copié en mémoire.
    const blobs = new Map();
    for (const p of photos) blobs.set(`photo:${p.id}`, p.blob);
    for (const v of videos) blobs.set(`video:${v.id}`, v.blob);
    const { geminiKey, ...safeSettings } = settings;
    const strip = ({ blob, ...rest }) => rest;
    return {
      data: { gyms, routes, photos: photos.map(strip), attempts, videos: videos.map(strip), settings: safeSettings },
      blobs,
    };
  }

  async replaceAll({ data, blobs }) {
    const keepKey = (await this.getSettings()).geminiKey;
    const photos = (data.photos ?? []).map((p) => ({
      ...p, blob: new Blob([blobs.get(`photo:${p.id}`) ?? new Blob([])], { type: 'image/jpeg' }),
    }));
    const videos = (data.videos ?? []).filter((v) => blobs.has(`video:${v.id}`)).map((v) => ({
      ...v, blob: new Blob([blobs.get(`video:${v.id}`)], { type: v.mimeType }),
    }));
    const settings = { id: SETTINGS_ID, ...DEFAULT_SETTINGS, ...(data.settings ?? {}), geminiKey: keepKey };
    await this._tx(STORES, 'readwrite', async (tx) => {
      for (const s of STORES) await req(tx.objectStore(s).clear());
      const putAll = async (name, list) => { for (const o of list) await req(tx.objectStore(name).put(o)); };
      await putAll('gyms', data.gyms ?? []);
      await putAll('routes', data.routes ?? []);
      await putAll('photos', photos);
      await putAll('attempts', data.attempts ?? []);
      await putAll('videos', videos);
      await req(tx.objectStore('settings').put(settings));
    });
  }

  async requestPersistence() {
    try {
      return navigator.storage?.persist ? await navigator.storage.persist() : false;
    } catch {
      return false;
    }
  }
}

export function openStore(name = 'grimpe') {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(name, VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      db.createObjectStore('gyms', { keyPath: 'id' });
      db.createObjectStore('routes', { keyPath: 'id' }).createIndex('gymId', 'gymId');
      db.createObjectStore('photos', { keyPath: 'id' }).createIndex('routeId', 'routeId');
      db.createObjectStore('attempts', { keyPath: 'id' }).createIndex('routeId', 'routeId');
      db.createObjectStore('videos', { keyPath: 'id' });
      db.createObjectStore('settings', { keyPath: 'id' });
    };
    r.onsuccess = () => resolve(new Store(r.result));
    r.onerror = () => reject(toStoreError(r.error));
  });
}
