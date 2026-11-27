/*
  02-runtime-state.js
  Runtime-only UI state such as active screen, filters, timers, and cloud handles.
*/

let state = null;
let activeScreen = 'codex';   // v46.30: a new visit opens on Codex › All (was Ship › Helm); a refresh keeps the tab's last screen
let supabaseClient = null;
let cloudReady = false;
let pollHandle = null;
let realtimeChannel = null;
let syncState = {
  saving: false,
  modalOpen: false,
  hasUnsavedEdit: false,
  remoteUpdateWaiting: false,
  queuedRemote: null,
  queuedAt: '',
  lastAppliedRemoteAt: '',
  lastRemoteNoticeAt: 0,
  // v42.11: updated_at values this device wrote, so its own realtime echo is
  // not mistaken for somebody else's change.
  ownWrites: new Map()
};
let npcLocationFilter = 'All';
let npcAttitudeFilter = 'All';
let npcSearchFilter = '';
let npcSortMode = 'name-asc';
let npcSearchNotes = false;
let shipStatusFilter = 'Active';   // v41.82: open on the ships still afloat
let shipRelationFilter = 'All';
let shipSearchFilter = '';
let questLocationFilter = 'All';
let questSearchFilter = '';
let questStatusFilter = 'Active';  // v41.82: open on the quests in play
let questSortMode = 'default';
let questSearchNotes = false;
let lootSearchFilter = '';
let lootRarityFilter = 'All';
let lootTypeFilter = 'All';
let lootSortMode = 'default';
let lootSearchNotes = false;
let lootSearchTimer = null;
// Player Items (Treasure › Player Items pane, v37.7)
let pitemSearchFilter = '';
let pitemOwnerFilter = 'All';
let pitemRarityFilter = 'All';
let pitemTypeFilter = 'All';
let pitemSortMode = 'default';
// v41.70: 'All' | 'yes' | 'no', set from the Filter & sort sheet.
let pitemConsumableFilter = 'All';
let pitemAttuneFilter = 'All';
let pitemSearchTimer = null;
let npcSearchTimer = null;
let shipSearchTimer = null;
let questSearchTimer = null;
// Maps screen (v39.18): 'places' (gazetteer) or 'charts' (map images).
let mapsSegment = 'charts';
let placeSearchFilter = '';
let placeRegionFilter = 'All';
let placeSearchTimer = null;
let boardOpenState = JSON.parse(sessionStorage.getItem('shacklesBoardOpenStateV13') || '{}');
// Dev mode: hidden by default. Unlocked by tapping the sync pill 5 times
// quickly. Gates destructive/sync actions (Backup & Restore import, Pull
// Latest, Force Push, Reset Local) so casual users can't break the shared
// campaign. Export stays available to everyone.
let devMode = sessionStorage.getItem('shacklesDevModeV1') === '1';
let devTapCount = 0;
let devTapTimer = null;
// Local UI easter eggs are per-device cosmetic overlays only. They are never
// saved to state or cloud. Manual modes are intentionally runtime-only so a
// simple refresh clears them. Keep this as a single active mode string so UI
// easter eggs cannot stack on top of each other.
let activeUiEasterEgg = '';
try {
  localStorage.removeItem(UI_EASTER_EGG_KEY);
  localStorage.removeItem(GAY_MODE_KEY);
} catch (e) { /* ignore storage failures */ }
let gayMode = false;
let flumphMode = false;
let daddyProblemMode = false;
let skuttlesMode = false;
let gayTapCount = 0;
let gayTapTimer = null;
let flumphTapCount = 0;
let flumphTapTimer = null;
// Tracks the currently rendered cosmetic overlay. Mutiny Mode is automatic and
// takes priority when morale drops below the mutiny threshold, so it cannot
// stack with Gay Mode or any future local UI easter egg.
let appliedUiOverlay = '';
// Local display preference for whether the top app bar sticks while scrolling.
// Stores original text nodes while a cosmetic overlay is active, so toggling or
// switching modes restores static UI such as the bottom navigation buttons.
let uiOverlayOriginalText = new WeakMap();
// Legacy alias kept so older wrapper code does not error if referenced.
let gayModeOriginalText = uiOverlayOriginalText;
