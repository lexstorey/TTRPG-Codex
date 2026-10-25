/*
  00-config.js
  Global configuration, local-storage keys, and cloud defaults.
*/

const APP_VERSION = 'web-v45.1.1';

// Optional: paste your Supabase details here before hosting so friends do not need to configure it manually.
// Use the anon/public key only. Never use a service-role/secret key in a browser file.
const PRODUCTION_CLOUD_URL = 'https://zoaoavxefcuwrmvlipyc.supabase.co';
const PRODUCTION_CLOUD_KEY = 'sb_publishable_eLhwKi5BcF3Iumf9GDS08A_KhrB1FLl';

// v42.58: localhost never reaches the real campaign by accident. The checks in
// tools/ run on localhost and replace `state` with fixtures; several save, and
// on a normal connection those saves went to the production row. Now:
//   · the deployed site is unchanged — always production
//   · localhost is local-only, unless the address carries ?cloud=live
//   · localhost uses a test project only when the harness injects
//     window.__SHACKLES_TEST_CLOUD__ = { url, key } before the app loads,
//     and refuses one that is really production (it falls back to local)
const CLOUD_ON_LOCALHOST = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const CLOUD_TEST_PROJECT = (() => {
  const t = CLOUD_ON_LOCALHOST ? window.__SHACKLES_TEST_CLOUD__ : null;
  if (!t || !t.url || !t.key) return null;
  const url = String(t.url).trim().replace(/\/+$/, '');
  if (url === PRODUCTION_CLOUD_URL || t.key === PRODUCTION_CLOUD_KEY) {
    console.error('Refused: the test cloud is the production project. Running local-only.');
    return { url: '', key: '' };
  }
  return { url, key: String(t.key).trim() };
})();
const CLOUD_LIVE_ON_LOCALHOST = CLOUD_ON_LOCALHOST && /[?&]cloud=live(?:&|$)/.test(location.search);
const DEFAULT_CLOUD_URL = CLOUD_TEST_PROJECT ? CLOUD_TEST_PROJECT.url
  : CLOUD_ON_LOCALHOST && !CLOUD_LIVE_ON_LOCALHOST ? '' : PRODUCTION_CLOUD_URL;
const DEFAULT_CLOUD_KEY = CLOUD_TEST_PROJECT ? CLOUD_TEST_PROJECT.key
  : CLOUD_ON_LOCALHOST && !CLOUD_LIVE_ON_LOCALHOST ? '' : PRODUCTION_CLOUD_KEY;
// Locked on localhost too, so a stored setting can't quietly re-point it.
const CLOUD_CONFIG_LOCKED = !!(DEFAULT_CLOUD_URL && DEFAULT_CLOUD_KEY) || CLOUD_ON_LOCALHOST;
// v35.3: Supabase Storage bucket that map/NPC/PC photos are uploaded to.
// The cloud campaign row stores a short URL into this bucket instead of the
// full photo, so saves/pulls stay small no matter how many photos exist.
// The browser still keeps the full photo locally (base64) for instant,
// offline-capable viewing and for Export/Import — see Cloud.syncImagesToStorage
// / Cloud.hydrateImages in 04-store-cloud.js.
// v39.27: object paths use <campaign>/<category>/..., including place-gallery —
// one deterministic object per record (see Cloud.uploadImageIfNeeded), so a
// replaced photo overwrites the same object instead of leaving an orphan.
// v41.3: the <campaign> segment comes from Campaign.storagePath() in
// 00b-campaign.js, never from a literal.
const CLOUD_IMAGE_BUCKET = 'shackles-images';

// v41.3: these are BASE key names. Anything reading or writing them must go
// through Campaign.localKey() (00b-campaign.js) so a second campaign on the
// same device gets its own save instead of overwriting this one. The legacy
// campaign resolves back to the bare name, so existing devices are untouched.
const STORAGE_KEY = 'shacklesWebStateV15';
const CONFIG_KEY = 'shacklesWebConfigV1';
// Local-only undo history (per browser, not synced to the shared cloud row).
// Stores a bounded list of state snapshots taken before each committed change
// so a mistaken action can be rolled back. Kept local so it never bloats the
// shared Supabase row or fights the optimistic conflict guard.
const UNDO_KEY = 'shacklesWebUndoV1';
const UNDO_HISTORY_LIMIT = 10;
// Local-only UI overlay modes. These never enter the shared campaign state or Supabase row.
// Only one user-facing UI mode may render at a time. Manual modes are runtime-only:
// refresh the tab to clear them. The legacy storage key is only cleared on load.
const UI_EASTER_EGG_KEY = 'shacklesUiEasterEggModeV1';
const UI_EASTER_EGG_GAY = 'gay';
const UI_EASTER_EGG_FLUMPH = 'flumph';
const UI_EASTER_EGG_DADDY = 'daddy';
const UI_EASTER_EGG_SKUTTLES = 'skuttles';
const UI_EASTER_EGG_CHRISTMAS = 'christmas';
// Automatic UI overlay used when morale drops below the mutiny threshold.
// It is state-triggered, visual-only, and overrides local easter eggs while active.
const UI_EASTER_EGG_MUTINY = 'mutiny';
const MUTINY_MORALE_THRESHOLD = 5;
// Legacy key from v34.41-v34.44. Kept only to migrate existing devices cleanly.
const GAY_MODE_KEY = 'shacklesGayModeV1';
// Player selection is remembered on this device for PLAYER_TTL_HOURS via a
// cookie (same mechanism as the access password). These legacy localStorage
// keys are no longer used and are cleared on load.
const PLAYER_KEY = 'shacklesCrewProfileV15';
const PLAYER_CONFIRMED_KEY = 'shacklesCrewProfileConfirmedV15';
// Base name — scoped via Campaign.localKey(). Which player you are is a
// per-campaign fact, so two campaigns must not share the remembered profile.
const PLAYER_COOKIE = 'shacklesPlayerV1';
const PLAYER_TTL_HOURS = 168;
// v41.3: the campaign state row id now comes from Campaign.rowId().

// --- Shared access password (soft gate) ---
// A single shared password keeps casual passers-by and bots from editing the
// campaign. This is a deterrent, not real security: anyone who can read this
// file could recover access, so don't store anything truly sensitive here.
// The value below is the SHA-256 hash of the password, so the plaintext isn't
// sitting in the source. A passing session is remembered for ACCESS_TTL_HOURS.
const ACCESS_HASH = 'dbb569fbf60c3ebbf028419d32ed608b14b62b91764bb9114c2bfed4aad4a853';
const ACCESS_COOKIE = 'shacklesAccessV1';
const ACCESS_TTL_HOURS = 168;

// --- Map marker label importance (per-device preference) ---
// Decides which marker label stays solid and which fades to transparent when
// two labels would overlap on the map (lower index = more important = stays
// solid). Stored in a cookie like the access password, so it persists on this
// device for MARKER_ORDER_TTL_HOURS and never bloats the shared cloud row.
const MARKER_ORDER_COOKIE = 'shacklesMarkerOrderV1';
const MARKER_ORDER_TTL_HOURS = 48;
// v39.28: marker kinds are split by chart scale. World charts gain Region;
// Place charts keep a compact local set with Shop / Inn as one category.
// Settlement is shared by both scales and ranks above Region by default.
// Old saved orders are normalised by
// App._normalizeMarkerOrder(), so removed kinds quietly fall away.
const WORLD_MARKER_KINDS = ['quest', 'danger', 'port', 'region', 'poi', 'holding'];
const PLACE_MARKER_KINDS = ['shop'];
const DEFAULT_MARKER_ORDER = WORLD_MARKER_KINDS.concat(PLACE_MARKER_KINDS);

// Gazetteer Place types are narrative record categories, not chart-marker
// types. Keeping this list separate prevents a Place such as a Fort from
// accidentally presenting itself as a legacy map-marker category.
const PLACE_RECORD_KINDS = ['', 'Settlement', 'Island', 'Fort', 'Landmark', 'Dungeon', 'Wilds', 'Other'];

// --- Pathfinder / Golarion calendar (Absalom Reckoning) ---
// Skull & Shackles begins in 4712 AR. The app tracks an internal campaign day
// counter (campaign day 1, 2, 3 ...). We anchor that counter to a real AR date
// so events can be entered/read as Pathfinder dates. The group's own anchor was
// "campaign day 23 = 14 Sarenith 4712", which puts campaign day 1 at 23 Desnus
// 4712. Change CAMPAIGN_EPOCH_* below if your table re-bases the day counter.
const CAMPAIGN_EPOCH_YEAR = 4712;        // AR year of campaign day 1
const CAMPAIGN_EPOCH_MONTH_INDEX = 4;    // 0=Abadius ... 4=Desnus
const CAMPAIGN_EPOCH_MONTH_DAY = 23;     // day-of-month of campaign day 1


