/*
  03b-image-cache.js
  Local photo cache backed by IndexedDB instead of localStorage.

  Why: localStorage is small (~5-10MB per browser), synchronous, and
  text-only. Every storage-related bug we've chased in this app (quota
  crashes, the undo-history duplication, base64 bloat) traces back to one
  root cause: cramming binary image data into a tool that was only ever
  meant for small text settings. IndexedDB is the browser's actual database
  for binary data, with a quota that scales with free disk space (typically
  hundreds of MB to GBs) instead of a hard ~5MB wall.

  Model:
  - state.<npcs|ships|pcs|maps>[].imageUrl (and ship.flagImageUrl) is ALWAYS a short string: either the
    Supabase Storage URL (once uploaded) or '' (not uploaded yet). It is
    NEVER a big base64 string anymore, so it's cheap to keep in localStorage
    no matter how many photos exist.
  - The actual photo bytes live only in IndexedDB, keyed by "<kind>:<id>"
    (see cacheKey), and are exposed to render code as an in-memory Map of
    already-created object URLs (this._urls) for synchronous lookup — no
    render function needs to become async to use this.
  - ImageCache.resolve(kind, rec) is what render code should call: it
    prefers the local cached copy (instant, works offline) and falls back to
    rec.imageUrl (a network fetch) if nothing's cached yet.
*/

// v49.6: a kept picture gets its address the first time something asks for it. Making one for
// every picture took a phone longer than reading them all, and a screen draws a dozen.
class PictureUrls extends Map {
  get(key) {
    const kept = super.get(key);
    if (!(kept instanceof Blob)) return kept;
    const url = URL.createObjectURL(kept);
    this.set(key, url);
    return url;
  }
}

const ImageCache = {
  _db: null,
  _opening: null,
  _urls: new PictureUrls(),    // cacheKey -> object URL (synchronous lookup for render)
  _hashes: new Map(),  // cacheKey -> content hash of what's currently cached
  DB_NAME: 'shackles-image-cache-v1',
  STORE: 'blobs',

  // v41.3: keys are campaign-scoped via Campaign.imageCacheKey(). Record ids
  // are only unique within a campaign (roster ids are lowercased first names;
  // seeded records use fixed ids like "barnabas"), so two campaigns sharing a
  // browser would otherwise show each other's photos. The legacy campaign
  // keeps the bare "<kind>:<id>" key, so no device re-downloads anything.
  cacheKey(kind, id) { return Campaign.imageCacheKey(kind, id); },

  open() {
    if (this._db) return Promise.resolve(this._db);
    if (this._opening) return this._opening;
    this._opening = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('IndexedDB unavailable')); return; }
      const req = indexedDB.open(this.DB_NAME, 1);
      req.onupgradeneeded = () => { req.result.createObjectStore(this.STORE); };
      req.onsuccess = () => { this._db = req.result; resolve(this._db); };
      req.onerror = () => reject(req.error);
    });
    return this._opening;
  },

  // Content hash of a Blob's actual bytes (used for change detection and for
  // content-addressed Storage paths — see Cloud.uploadImageIfNeeded). Real
  // hash (SHA-256), not the cheap string hash used elsewhere, since this has
  // to work on raw bytes, not text.
  async hashBlob(blob) {
    const buf = await blob.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
  },

  // Stores a blob under key and immediately makes it available via urlFor().
  // hash is whatever the caller already computed (or will compute) for this
  // blob — stored alongside so a later hydrate pass can tell "is this the
  // same photo I already have cached" without re-hashing.
  async set(key, blob, hash) {
    try {
      const db = await this.open();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(this.STORE, 'readwrite');
        tx.objectStore(this.STORE).put({ hash, blob }, key);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    } catch (e) { console.warn(`ImageCache.set failed for ${key}:`, e); }
    const old = this._urls.get(key);
    if (old) URL.revokeObjectURL(old);
    this._urls.set(key, URL.createObjectURL(blob));
    this._hashes.set(key, hash);
    this._weigh(key, blob);
    const copy = this.smallKey(key);   // the old picture's small copy goes with it
    if (this._urls.has(copy) && (!hash || this._hashes.get(copy) !== hash)) await this.delete(copy);
  },

  async getBlob(key) {
    try {
      const db = await this.open();
      const rec = await new Promise((resolve, reject) => {
        const tx = db.transaction(this.STORE, 'readonly');
        const req = tx.objectStore(this.STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
      return rec?.blob || null;
    } catch (e) { console.warn(`ImageCache.getBlob failed for ${key}:`, e); return null; }
  },

  async delete(key) {
    try {
      const db = await this.open();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(this.STORE, 'readwrite');
        tx.objectStore(this.STORE).delete(key);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    } catch (e) { console.warn(`ImageCache.delete failed for ${key}:`, e); }
    const old = this._urls.get(key);
    if (old) { URL.revokeObjectURL(old); this._urls.delete(key); }
    this._hashes.delete(key);
    this._big.delete(key);
    if (this._urls.has(this.smallKey(key))) await this.delete(this.smallKey(key));
  },

  // --- small copies (v49.6) ------------------------------------------------
  // A portrait or a chart can be 2–4 MB and still be shown as a 40px face or a card. The phone
  // has to open the whole of it for that, once for every one on the screen. So the device makes
  // itself a small copy, when it has nothing else to do, and draws that wherever the picture is
  // small. The original is never touched, and is what opens when a picture is tapped.
  BIG: 150000,                             // bytes; anything lighter is drawn as it is
  SMALL_EDGE: { maps: 900, mapLevels: 900 },   // longest side in px; 400 for everything else
  _big: new Set(),
  _toShrink: new Map(),
  smallKey(key) { return `small|${key}`; },
  _weigh(key, blob) { if (!key.startsWith('small|')) this._big[blob.size > this.BIG ? 'add' : 'delete'](key); },
  small(kind, rec) {
    let from = kind, id = rec?.id;
    if (kind === 'maps' && rec && typeof Utils !== 'undefined' && Utils.mapPrimaryLevel) {
      const level = Utils.mapPrimaryLevel(rec);
      if (level && String(level.id) !== String(rec.id) && (level.imageUrl || this._urls.has(this.cacheKey('mapLevels', level.id)))) { from = 'mapLevels'; id = level.id; }
    }
    const key = this.cacheKey(from, id);
    if (!this._big.has(key)) return this.resolve(kind, rec);
    const copy = this.smallKey(key);
    if (this._urls.has(copy) && this._hashes.get(copy) === this._hashes.get(key)) return this._urls.get(copy);
    this._toShrink.set(key, this.SMALL_EDGE[from] || 400);
    this._shrinkSoon();
    return this.resolve(kind, rec);
  },
  _shrinkSoon() {
    if (this._shrinking) return;
    this._shrinking = true;
    const idle = window.requestIdleCallback || (go => setTimeout(go, 200));
    const next = () => {
      const [key, edge] = this._toShrink.entries().next().value || [];
      if (!key) { this._shrinking = false; return; }
      this._toShrink.delete(key);
      this._shrink(key, edge).catch(e => console.warn(`No small copy of ${key}:`, e)).then(() => setTimeout(() => idle(next), 250));
    };
    setTimeout(() => idle(next), 3000);    // the screen first
  },
  async _shrink(key, edge) {
    const hash = this._hashes.get(key), blob = await this.getBlob(key);
    if (!blob || !window.createImageBitmap) return;
    const full = await createImageBitmap(blob), k = Math.min(1, edge / Math.max(full.width, full.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(full.width * k));
    canvas.height = Math.max(1, Math.round(full.height * k));
    const pen = canvas.getContext('2d');
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(full, 0, 0, canvas.width, canvas.height);
    full.close?.();
    const copy = await new Promise(done => canvas.toBlob(done, 'image/webp', 0.86));
    canvas.width = canvas.height = 0;
    if (this._hashes.get(key) !== hash) return;       // the picture changed meanwhile
    if (copy && copy.size < blob.size * (k < 1 ? 1 : 0.6)) return this.set(this.smallKey(key), copy, hash);
    // Already about as small as it goes: drawn as it is, and remembered so it isn't tried again next visit.
    this._big.delete(key);
    const db = await this.open();
    db.transaction(this.STORE, 'readwrite').objectStore(this.STORE).put({ hash, asItIs: true }, this.smallKey(key));
  },

  // Synchronous. This is what render code actually calls: use the local
  // cached copy if we have one (instant, offline-capable), else fall back to
  // the record's own Storage URL (a normal network image load), else ''.
  resolve(kind, rec) {
    // v41.44: a chart may have several levels (ground floor, upstairs…). Its
    // cover image — the Charts card, Codex thumbnail, Gazetteer fallback,
    // everything outside the chart viewer — is whichever level is the default.
    // Doing that here rather than at each of the ~14 call sites keeps a single
    // source of truth. The base level is the map record's own image, so the
    // common single-level case falls straight through to the line below.
    if (kind === 'maps' && rec && typeof Utils !== 'undefined' && Utils.mapPrimaryLevel) {
      const level = Utils.mapPrimaryLevel(rec);
      if (level && String(level.id) !== String(rec.id)) {
        return this._urls.get(this.cacheKey('mapLevels', level.id)) || level.imageUrl
          || this._urls.get(this.cacheKey('maps', rec.id)) || rec.imageUrl || '';
      }
    }
    return this._urls.get(this.cacheKey(kind, rec?.id)) || rec?.imageUrl || '';
  },

  // Secondary images (currently ship flags) use their own cache namespace and
  // URL field while remaining attached to the same record id.
  resolveAlt(kind, rec, urlField) {
    return this._urls.get(this.cacheKey(kind, rec?.id)) || rec?.[urlField] || '';
  },

  // Loads every cached blob into the in-memory maps. Call once at boot,
  // before the first render, so photos appear instantly with no network
  // wait on repeat visits. Safe to call again later (additive/idempotent).
  async loadAll() {
    try {
      const db = await this.open();
      const entries = await new Promise((resolve, reject) => {
        const tx = db.transaction(this.STORE, 'readonly');
        const store = tx.objectStore(this.STORE);
        // v49.6: asked for in two goes, not one picture at a time; the first screen waits for this.
        const keys = store.getAllKeys(), recs = store.getAll();
        tx.oncomplete = () => resolve(keys.result.map((k, i) => [k, recs.result[i]]));
        tx.onerror = () => reject(tx.error);
      });
      const asItIs = [];
      entries.forEach(([key, rec]) => {
        if (rec?.asItIs) asItIs.push([String(key).slice(6), rec.hash]);
        if (!rec?.blob) return;
        this._urls.set(key, rec.blob);
        this._hashes.set(key, rec.hash);
        this._weigh(String(key), rec.blob);
      });
      asItIs.forEach(([key, hash]) => { if (this._hashes.get(key) === hash) this._big.delete(key); });
      return entries.length;
    } catch (e) { console.warn('ImageCache.loadAll failed (IndexedDB unavailable?):', e); return 0; }
  }
};
