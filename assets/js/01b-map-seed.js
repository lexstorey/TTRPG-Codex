/*
  01b-map-seed.js
  Starter map: "Isles of the Shackles" (the DM's campaign map).

  v36: the artwork itself now lives in a normal external file
  (assets/img/shackles-map-seed.webp) instead of a base64 data URL baked
  into this script — a ~430KB JS file shipped on every load whether or not
  anyone ever opened the Maps screen. SHACKLES_MAP_SEED is just the path to
  that file now; Cloud.ensureSeedMapCached() (04-store-cloud.js) already
  fetches it as a normal URL and caches the resulting blob into IndexedDB,
  and that call now only runs when the Maps screen is opened (see App.go in
  05-app-shell.js) rather than on every app boot, so the seed artwork is
  only downloaded when it's actually needed.
*/
const SHACKLES_MAP_SEED = 'assets/img/shackles-map-seed.webp';
