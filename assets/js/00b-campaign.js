/*
  00b-campaign.js
  Campaign identity — the single source of truth for every campaign-scoped key.

  Why this exists
  ---------------
  Until v41.2 the campaign name "the-eternal" appeared as a bare string in a
  dozen unrelated places: Supabase Storage paths, the state row id, the backup
  payload, and several pieces of settings copy. Adding a second campaign meant
  finding all of them by hand, and missing one would silently point a new
  campaign's photos at The Eternal's folders.

  Everything campaign-scoped now derives from Campaign.slug:

    Campaign.rowId()               -> shackles_campaign_state row id
    Campaign.storagePath(kind, id) -> <slug>/<kind>/<id>
    Campaign.storageFolder(kind)   -> <slug>/<kind>
    Campaign.currentStorageFolders() -> every folder this campaign writes to
    Campaign.localKey(base)        -> localStorage / cookie key
    Campaign.imageCacheKey(k, id)  -> IndexedDB photo cache key
    Campaign.realtimeChannel()     -> Supabase realtime channel name

  The legacy-campaign rule
  ------------------------
  The Eternal keeps every key it already has. Storage paths already began with
  "the-eternal/", so those are unchanged by construction. For localStorage and
  the IndexedDB photo cache, localKey()/imageCacheKey() deliberately return the
  UNSUFFIXED key while the active campaign is the legacy one — so no device has
  to migrate its save, its undo history, or re-download its cached photos.
  Only a genuinely new campaign gets suffixed keys, and it starts empty anyway.

  Deliberately NOT scoped (all per-device UI taste, harmless to share):
    - board open state, codex filters, dossier sections (sessionStorage)
    - dev mode (sessionStorage, per tab)
    - shackles-pref-* search-field choices (08b-v37-components.js)
    - sticky-header and marker-importance cookies
  v41.6: the crew password IS per-campaign. Campaign.accessHash() resolves it
  from the registry, falling back to ACCESS_HASH for the original campaign, and
  the access cookie is scoped like every other local key.
*/

// The original campaign. Its keys must never gain a suffix — see above.
const LEGACY_CAMPAIGN_SLUG = 'the-eternal';

// Where the active campaign slug is remembered on this device, and where the
// last-seen campaign list is cached so the picker still works offline. Both are
// device-global on purpose: they are ABOUT campaigns, not inside one.
const CAMPAIGN_SELECTION_KEY = 'shacklesCampaignV1';
const CAMPAIGN_REGISTRY_KEY = 'shacklesCampaignRegistryV1';

// Every Storage folder a campaign writes photos into. Used by the dev-mode
// photo audit and cull tools so they scan the right namespace.
const CAMPAIGN_IMAGE_FOLDERS = Object.freeze([
  'npcs', 'ships', 'flags', 'pcs', 'maps', 'roster', 'locations', 'place-gallery',
  // v41.44: extra chart levels (ground floor / upstairs / cellar). The FIRST
  // level of every chart is the chart's own image and still lives in maps/;
  // only the additional levels land here.
  'map-levels',
  // v41.57: Codex handout pictures.
  'handouts',
  // v46.21: ship modification pictures.
  'fittings'
]);

const Campaign = {
  slug: LEGACY_CAMPAIGN_SLUG,

  // Slugs become Storage path segments and a Postgres row id, so keep them
  // boring: lowercase, alphanumeric, single hyphens, no leading/trailing dash.
  normalizeSlug(raw) {
    const s = String(raw || '').trim().toLowerCase();
    return /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/.test(s) ? s : '';
  },

  // Resolves the active campaign for this device. Falls back to the legacy
  // campaign whenever the stored value is missing or malformed, so a corrupt
  // localStorage entry can never strand someone on a blank campaign.
  init() {
    let stored = '';
    try { stored = localStorage.getItem(CAMPAIGN_SELECTION_KEY) || ''; } catch (e) { /* private mode */ }
    this.slug = this.normalizeSlug(stored) || LEGACY_CAMPAIGN_SLUG;
    return this.slug;
  },

  isLegacy() { return this.slug === LEGACY_CAMPAIGN_SLUG; },

  // --- Supabase -----------------------------------------------------------
  rowId() { return this.slug; },
  realtimeChannel() { return `shackles-campaign-state-${this.slug}`; },

  // --- Supabase Storage ---------------------------------------------------
  // Storage always carries the slug, legacy campaign included: "the-eternal/"
  // is exactly what those paths already said, so nothing moves.
  storageFolder(kind) { return `${this.slug}/${kind}`; },
  storagePath(kind, name) { return `${this.slug}/${kind}/${name}`; },
  currentStorageFolders() { return CAMPAIGN_IMAGE_FOLDERS.map(kind => this.storageFolder(kind)); },

  // --- Device-local keys --------------------------------------------------
  // Legacy campaign keeps the bare key so no existing device migrates.
  localKey(base) { return this.isLegacy() ? base : `${base}::${this.slug}`; },

  // Photo cache keys are "<kind>:<id>". Record ids are only unique WITHIN a
  // campaign — roster ids are lowercased first names, and seeded records use
  // fixed ids like "barnabas" — so a second campaign sharing this browser
  // would otherwise read The Eternal's portraits. Legacy keeps bare keys.
  imageCacheKey(kind, id) {
    return this.isLegacy() ? `${kind}:${id}` : `${this.slug}:${kind}:${id}`;
  },

  // --- Human-facing ------------------------------------------------------
  // For settings copy and export filenames only. Never used as a key.
  backupFilePrefix() { return `${this.slug}-backup`; },

  // --- v41.6 selection ----------------------------------------------------
  // True once this device has committed to a campaign. Until then the picker
  // runs and nothing campaign-scoped has been read or written.
  isSelected() {
    try { return !!this.normalizeSlug(localStorage.getItem(CAMPAIGN_SELECTION_KEY) || ''); }
    catch (e) { return false; }
  },
  // Switching campaigns reloads rather than swapping in place. A campaign owns
  // the state object, the realtime subscription, the IndexedDB photo cache and
  // every open sheet; a reload is one cheap, already-cached round trip through
  // the service worker and leaves no chance of a stale reference surviving.
  select(slug, { reload = true } = {}) {
    const next = this.normalizeSlug(slug);
    if (!next) return false;
    try { localStorage.setItem(CAMPAIGN_SELECTION_KEY, next); } catch (e) { return false; }
    this.slug = next;
    if (typeof DefaultState !== 'undefined' && DefaultState.campaign) DefaultState.campaign.id = next;
    if (reload && typeof location !== 'undefined' && location.reload) location.reload();
    return true;
  },
  forget({ reload = true } = {}) {
    try { localStorage.removeItem(CAMPAIGN_SELECTION_KEY); } catch (e) {}
    if (reload && typeof location !== 'undefined' && location.reload) location.reload();
  },

  // --- v41.6 registry -----------------------------------------------------
  // The list of campaigns, cached on this device so the picker and the
  // password gate both work with no connection. Shape: [{ slug, name,
  // accessHash, createdAt }]. Cloud.fetchCampaignRegistry() refreshes it.
  registry() {
    let cached = [];
    try { cached = JSON.parse(localStorage.getItem(CAMPAIGN_REGISTRY_KEY) || '[]'); } catch (e) { cached = []; }
    if (!Array.isArray(cached)) cached = [];
    const clean = cached
      .filter(row => row && this.normalizeSlug(row.slug))
      .map(row => ({
        slug: this.normalizeSlug(row.slug),
        name: String(row.name || row.slug),
        accessHash: /^[a-f0-9]{64}$/i.test(String(row.accessHash || '')) ? String(row.accessHash).toLowerCase() : '',
        createdAt: String(row.createdAt || ''),
        // v46.0.1: kept after a password change, so devices already in stay in.
        ...(/^[a-f0-9]{64}$/i.test(String(row.previousAccessHash || '')) ? { previousAccessHash: String(row.previousAccessHash).toLowerCase() } : {})
      }));
    // The original campaign is always reachable, even with an empty or
    // unreadable registry, so a bad cache can never lock the table out.
    if (!clean.some(row => row.slug === LEGACY_CAMPAIGN_SLUG)) {
      clean.unshift({ slug: LEGACY_CAMPAIGN_SLUG, name: 'The Shackles', accessHash: '', createdAt: '' });
    }
    return clean;
  },
  cacheRegistry(rows) {
    try { localStorage.setItem(CAMPAIGN_REGISTRY_KEY, JSON.stringify(Array.isArray(rows) ? rows : [])); }
    catch (e) { /* private mode — the built-in fallback still applies */ }
  },
  entry(slug) {
    const key = this.normalizeSlug(slug || this.slug);
    return this.registry().find(row => row.slug === key) || null;
  },
  displayName() {
    const row = this.entry();
    return row ? row.name : this.slug;
  },
  // The crew password for THIS campaign. The original campaign falls back to
  // the ACCESS_HASH baked into 00-config.js, so nobody's password changes.
  accessHash() {
    const row = this.entry();
    if (row && row.accessHash) return row.accessHash;
    return this.isLegacy() && typeof ACCESS_HASH === 'string' ? ACCESS_HASH : '';
  }
};

Campaign.init();
