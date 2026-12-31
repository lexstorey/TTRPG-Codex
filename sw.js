/*
  sw.js — offline support for Shackles Web.

  Strategy:
  - The app shell (HTML/CSS/JS/manifest/icons) is precached on install, so
    the whole tool works with no connection. Campaign state already lives in
    localStorage/IndexedDB, and Supabase sync degrades gracefully (the pill
    shows "Offline"), so a cached shell is all that's needed at a wifi-less
    table.
  - Navigations are network-first (so a deploy is picked up immediately when
    online) with the cached index.html as the fallback, offline or after
    PAGE_WAIT on a slow connection.
  - Versioned static assets (?v=web-vXX.Y) are cache-first: their URL changes
    on every release, so a cache hit is always the right bytes.
  - Same-origin images/audio are cached lazily as they're fetched (map images,
    seed art) so previously viewed maps also work offline.
  - Everything cross-origin (Supabase API + CDN) is left completely alone.

  IMPORTANT: bump VERSION in lockstep with APP_VERSION in 00-config.js and the
  ?v= stamps in index.html. The version bump is what evicts the old cache.
*/

const VERSION = 'web-v50.1.1';
const SHELL_CACHE = `shackles-shell-${VERSION}`;
const MEDIA_CACHE = `shackles-media-${VERSION}`;
const PAGE_WAIT = 1500;   // ms the network has to answer before the copy on the device opens

const SHELL_ASSETS = [
  `assets/vendor/itemsjs/itemsjs.js?v=${VERSION}`,
  `assets/js/80-codex-facets.js?v=${VERSION}`,
  `assets/js/82-record-sheet.js?v=${VERSION}`,
  `assets/js/83-sheet-rules.js?v=${VERSION}`,
  `assets/js/84-editor-rules.js?v=${VERSION}`,
  `assets/js/85-codex-tab-icons.js?v=${VERSION}`,
  `assets/js/86-connection-rows.js?v=${VERSION}`,
  `assets/js/87-codex-rows.js?v=${VERSION}`,
  `assets/js/88-editor-skeleton.js?v=${VERSION}`,
  `assets/js/89-codex-condense.js?v=${VERSION}`,
  `assets/js/90-treasure.js?v=${VERSION}`,
  `assets/js/91-gods.js?v=${VERSION}`,
  `assets/js/92-codex-rename.js?v=${VERSION}`,
  `assets/vendor/leaflet/leaflet.js?v=${VERSION}`,
  `assets/vendor/geoman/leaflet-geoman.min.js?v=${VERSION}`,
  `assets/vendor/polygon-clipping/polygon-clipping.umd.min.js?v=${VERSION}`,
  `assets/js/93-map-geometry.js?v=${VERSION}`,
  `assets/js/94-map-viewer.js?v=${VERSION}`,
  `assets/js/95-map-territories.js?v=${VERSION}`,
  `assets/js/96-map-labels.js?v=${VERSION}`,
  `assets/js/97-map-territories-data.js?v=${VERSION}`,
  `assets/js/98-map-chart.js?v=${VERSION}`,
  `assets/js/99-map-drawing.js?v=${VERSION}`,
  `assets/js/100-dice-rolls.js?v=${VERSION}`,
  `assets/js/101-state-recovery.js?v=${VERSION}`,
  `assets/js/102-connection-refine.js?v=${VERSION}`,
  `assets/js/103-image-alpha.js?v=${VERSION}`,
  `assets/js/104-app-groups.js?v=${VERSION}`,
  `assets/vendor/simple-calendar/calendars.js?v=${VERSION}`,
  `assets/js/105-calendars.js?v=${VERSION}`,
  `assets/js/106-module-rules.js?v=${VERSION}`,
  `assets/js/107-characters.js?v=${VERSION}`,
  `assets/js/108-campaign-vault.js?v=${VERSION}`,
  `assets/vendor/icons/icons.js?v=${VERSION}`,
  `assets/js/109-icons.js?v=${VERSION}`,
  `assets/js/110-campaign-bar.js?v=${VERSION}`,
  `assets/js/111-app-nav.js?v=${VERSION}`,
  `assets/js/112-group-strips.js?v=${VERSION}`,
  `assets/js/113-desktop-shell.js?v=${VERSION}`,
  `assets/js/114-gates.js?v=${VERSION}`,
  `assets/js/115-settings.js?v=${VERSION}`,
  `assets/js/116-new-campaign.js?v=${VERSION}`,
  `assets/js/117-ship.js?v=${VERSION}`,
  `assets/js/118-calendar.js?v=${VERSION}`,
  `assets/js/119-holdings.js?v=${VERSION}`,
  `assets/js/120-table.js?v=${VERSION}`,
  `assets/js/121-popups.js?v=${VERSION}`,
  `assets/js/122-council.js?v=${VERSION}`,
  `assets/js/123-maps-places.js?v=${VERSION}`,
  `assets/js/124-battle.js?v=${VERSION}`,
  `assets/js/125-fleet-screen.js?v=${VERSION}`,
  `assets/js/126-loadout.js?v=${VERSION}`,
  `assets/js/127-view-back.js?v=${VERSION}`,
  `assets/js/128-opening-ready.js?v=${VERSION}`,
  `assets/js/129-codex-home.js?v=${VERSION}`,
  `assets/js/130-secrets.js?v=${VERSION}`,
  `assets/js/131-dm-screen.js?v=${VERSION}`,
  `assets/js/132-ask-bridge.js?v=${VERSION}`,
  `assets/js/133-ask-context.js?v=${VERSION}`,
  `assets/js/134-ask-box.js?v=${VERSION}`,
  `assets/js/135-pending-changes.js?v=${VERSION}`,
  `assets/js/136-ask-log.js?v=${VERSION}`,
  `assets/js/137-ties.js?v=${VERSION}`,
  `assets/js/138-ties-picture.js?v=${VERSION}`,
  `assets/js/139-tidy-notes.js?v=${VERSION}`,
  `assets/js/140-ask-words.js?v=${VERSION}`,
  `assets/js/141-codex-export.js?v=${VERSION}`,
  `assets/js/142-ask-treasure.js?v=${VERSION}`,
  `assets/js/143-dnd-beyond.js?v=${VERSION}`,
  `assets/js/144-dice-count.js?v=${VERSION}`,
  `assets/js/145-book-login.js?v=${VERSION}`,
  `assets/js/146-log-turns.js?v=${VERSION}`,
  `assets/vendor/supabase/supabase.js?v=${VERSION}`,
  `assets/vendor/minisearch/minisearch.umd.js?v=${VERSION}`,
 `assets/vendor/tom-select/tom-select.css?v=${VERSION}`,
 `assets/vendor/tom-select/tom-select.complete.js?v=${VERSION}`,
 `assets/css/42-app-modern-style.css?v=${VERSION}`,
 `assets/css/42-searchable-dropdowns.css?v=${VERSION}`,
 `assets/js/78-searchable-dropdowns.js?v=${VERSION}`,
 `assets/js/79-image-viewer.js?v=${VERSION}`,
 `assets/vendor/photoswipe/photoswipe.umd.min.js?v=${VERSION}`,
 `assets/vendor/photoswipe/photoswipe.css?v=${VERSION}`,
 `assets/css/44-image-viewer.css?v=${VERSION}`, 
  `assets/css/45-record-sheet.css?v=${VERSION}`,
  `assets/css/46-editor-connections.css?v=${VERSION}`,
  `assets/css/47-codex-tabs.css?v=${VERSION}`,
  `assets/css/48-codex-rows.css?v=${VERSION}`,
  `assets/css/49-codex-filters.css?v=${VERSION}`,
  `assets/css/50-editor-skeleton.css?v=${VERSION}`,
  `assets/css/51-treasure.css?v=${VERSION}`,
  `assets/css/52-gods.css?v=${VERSION}`,
  `assets/vendor/leaflet/leaflet.css?v=${VERSION}`,
  `assets/vendor/geoman/leaflet-geoman.css?v=${VERSION}`,
  `assets/css/53-map-viewer.css?v=${VERSION}`,
  `assets/css/54-map-chart.css?v=${VERSION}`,
  `assets/css/55-dice.css?v=${VERSION}`,
  `assets/css/56-campaign-bar.css?v=${VERSION}`,
  `assets/css/57-app-nav.css?v=${VERSION}`,
  `assets/css/58-group-strips.css?v=${VERSION}`,
  `assets/css/59-desktop-shell.css?v=${VERSION}`,
  `assets/css/60-gates.css?v=${VERSION}`,
  `assets/css/61-settings.css?v=${VERSION}`,
  `assets/css/62-new-campaign.css?v=${VERSION}`,
  `assets/css/63-ship.css?v=${VERSION}`,
  `assets/css/64-calendar.css?v=${VERSION}`,
  `assets/css/65-holdings.css?v=${VERSION}`,
  `assets/css/66-table.css?v=${VERSION}`,
  `assets/css/67-popups.css?v=${VERSION}`,
  `assets/css/68-council.css?v=${VERSION}`,
  `assets/css/69-maps-places.css?v=${VERSION}`,
  `assets/css/70-battle.css?v=${VERSION}`,
  `assets/css/71-fleet.css?v=${VERSION}`,
  `assets/css/72-loadout.css?v=${VERSION}`,
  `assets/css/73-codex-home.css?v=${VERSION}`,
  `assets/css/74-secrets.css?v=${VERSION}`,
  `assets/css/75-dm-screen.css?v=${VERSION}`,
  `assets/css/76-ask-box.css?v=${VERSION}`,
  `assets/css/77-pending-changes.css?v=${VERSION}`,
  `assets/css/78-ties.css?v=${VERSION}`,
  `assets/css/79-ties-picture.css?v=${VERSION}`,
  `assets/css/80-tidy-notes.css?v=${VERSION}`,
  `assets/css/81-book-login.css?v=${VERSION}`,
  `assets/css/82-log-turns.css?v=${VERSION}`,
  `assets/js/77-personal-pins-items.js?v=${VERSION}`,
  `assets/js/71-relationship-history.js?v=${VERSION}`,
  `assets/js/72-codex-final-pass.js?v=${VERSION}`,
  `assets/js/73-character-relationship-layout.js?v=${VERSION}`,
  `assets/js/74-relationship-roles.js?v=${VERSION}`,
  `assets/js/75-relationship-edit.js?v=${VERSION}`,
  `assets/js/76-connection-groups.js?v=${VERSION}`,
  `assets/css/41-codex-refinement.css?v=${VERSION}`,
  `assets/js/70-picker-editor-completion.js?v=${VERSION}`,
  `assets/js/68-mobile-editor-rollout.js?v=${VERSION}`,
  `assets/js/69-create-and-link.js?v=${VERSION}`,
  `assets/css/40-editor-rollout.css?v=${VERSION}`,
  `assets/js/60-romance-connections.js?v=${VERSION}`,
  `assets/js/61-quest-givers.js?v=${VERSION}`,
  `assets/js/62-quest-giver-create.js?v=${VERSION}`,
  `assets/js/63-relationship-editor.js?v=${VERSION}`,
  `assets/js/64-description-links.js?v=${VERSION}`,
  `assets/css/38-codex-relations.css?v=${VERSION}`,
  `assets/css/39-readable-links.css?v=${VERSION}`,
  `assets/js/65-readable-links.js?v=${VERSION}`,
  `assets/js/66-link-repair-passages.js?v=${VERSION}`,
  `assets/js/67-relationship-sync.js?v=${VERSION}`, 
  `assets/js/59-family-connections.js?v=${VERSION}`,
  `assets/css/37-family-connections.css?v=${VERSION}`, 
  `assets/vendor/embla-carousel-9.0.0-rc03.umd.js?v=${VERSION}`,
  `assets/js/58-embla-albums.js?v=${VERSION}`,
  `assets/css/36-embla-albums.css?v=${VERSION}`, 
  `assets/js/57-character-albums.js?v=${VERSION}`,
  `assets/css/35-character-albums.css?v=${VERSION}`, 
  `assets/js/56-codex-navigation.js?v=${VERSION}`,
  `assets/css/34-codex-navigation.css?v=${VERSION}`, 
  `assets/js/03c-codex-entries.js?v=${VERSION}`,
  `assets/js/55-item-pictures.js?v=${VERSION}`,
  `assets/css/33-item-pictures.css?v=${VERSION}`,
  `assets/js/54-codex-discovery.js?v=${VERSION}`,
  `assets/css/32-codex-discovery.css?v=${VERSION}`,
  `assets/js/53-editor-drafts.js?v=${VERSION}`,
  `assets/css/31-codex-editor.css?v=${VERSION}`,
  `assets/js/52-codex-editor.js?v=${VERSION}`,
  './',
  `assets/css/styles.css?v=${VERSION}`,
  `assets/css/00-tokens.css?v=${VERSION}`,
  `assets/css/02-shell.css?v=${VERSION}`,
  `assets/css/03-components.css?v=${VERSION}`,
  `assets/css/04-screens.css?v=${VERSION}`,
  `assets/css/06-bastions.css?v=${VERSION}`,
  `assets/css/07-bastion-ux.css?v=${VERSION}`,
  `assets/css/08-forms.css?v=${VERSION}`,
  `assets/css/05-overlays.css?v=${VERSION}`,
  `assets/css/09-gates.css?v=${VERSION}`,
  `assets/css/10-controls.css?v=${VERSION}`,
  `assets/css/11-ship-tab.css?v=${VERSION}`,
  `assets/css/12-spoils.css?v=${VERSION}`,
  `assets/css/13-contrast.css?v=${VERSION}`,
  `assets/css/14-loadout.css?v=${VERSION}`,
  `assets/css/15-menu.css?v=${VERSION}`,
  `assets/css/16-bastion.css?v=${VERSION}`,
  `assets/css/17-facility.css?v=${VERSION}`,
  `assets/css/18-codex-card.css?v=${VERSION}`,
  `assets/css/19-bastion-sheet.css?v=${VERSION}`,
  `assets/css/20-council.css?v=${VERSION}`,
  `assets/css/21-map-levels.css?v=${VERSION}`,
  `assets/css/22-fleet.css?v=${VERSION}`,
  `assets/css/23-confirm.css?v=${VERSION}`,
  `assets/css/24-motion.css?v=${VERSION}`,
  `assets/css/25-reorder.css?v=${VERSION}`,
  `assets/css/26-swipe.css?v=${VERSION}`,
  `assets/css/27-sticky-headers.css?v=${VERSION}`,
  `assets/css/28-handouts.css?v=${VERSION}`,
  `assets/css/29-orgs.css?v=${VERSION}`,
  `assets/css/30-crafting.css?v=${VERSION}`,
  `assets/css/29-surfaces.css?v=${VERSION}`,
  `assets/js/00-config.js?v=${VERSION}`,
  `assets/js/00b-campaign.js?v=${VERSION}`,
  `assets/js/00c-easter-eggs.js?v=${VERSION}`,
  `assets/js/01-data.js?v=${VERSION}`,
  `assets/js/data/facility-rules.js?v=${VERSION}`,
  `assets/js/01b-map-seed.js?v=${VERSION}`,
  `assets/js/02-runtime-state.js?v=${VERSION}`,
  `assets/js/03-utils-rules.js?v=${VERSION}`,
  `assets/js/03b-image-cache.js?v=${VERSION}`,
  `assets/js/04-store-cloud.js?v=${VERSION}`,
  `assets/js/04b-party-lock.js?v=${VERSION}`,
  `assets/js/05-app-shell.js?v=${VERSION}`,
  `assets/js/05a-free-suggest.js?v=${VERSION}`,
  `assets/js/06-modal-board.js?v=${VERSION}`,
  `assets/js/07-render.js?v=${VERSION}`,
  `assets/js/08-components-more.js?v=${VERSION}`,
  `assets/js/08b-v37-components.js?v=${VERSION}`,
  `assets/js/08c-codex-rows.js?v=${VERSION}`,
  `assets/css/43-codex-rows.css?v=${VERSION}`, 
  `assets/js/09-forms.js?v=${VERSION}`,
  `assets/js/10-actions-images.js?v=${VERSION}`,
  `assets/js/10b-map-editor.js?v=${VERSION}`,
  `assets/js/11-bootstrap.js?v=${VERSION}`,
  `assets/js/12-actions-screen.js?v=${VERSION}`,
  `assets/js/13-dm-screen.js?v=${VERSION}`,
  `assets/js/14-codex-overview.js?v=${VERSION}`,
  `assets/js/15-v40.js?v=${VERSION}`,
  `assets/js/16-codex-connections.js?v=${VERSION}`,
  `assets/js/17-codex-modernization.js?v=${VERSION}`,
  `assets/js/18-marker-location-aliases.js?v=${VERSION}`,
  `assets/js/19-marker-polish.js?v=${VERSION}`,
  `assets/js/20-chart-link-repair.js?v=${VERSION}`,
  `assets/js/21-place-chart-canonical.js?v=${VERSION}`,
  `assets/js/22a-captains-favour.js?v=${VERSION}`,
  `assets/js/23-bastions.js?v=${VERSION}`,
  `assets/js/24-bastion-ux.js?v=${VERSION}`,
  `assets/js/25-features.js?v=${VERSION}`,
  `assets/js/26-campaigns.js?v=${VERSION}`,
  `assets/js/27-share-links.js?v=${VERSION}`,
  `assets/js/28-ship-tab.js?v=${VERSION}`,
  `assets/js/29-spoils.js?v=${VERSION}`,
  `assets/js/30-loadout.js?v=${VERSION}`,
  `assets/js/31-menu-customiser.js?v=${VERSION}`,
  `assets/js/32-bastion-armaments.js?v=${VERSION}`,
  `assets/js/33-facility-reference.js?v=${VERSION}`,
  `assets/js/34-order-mechanics.js?v=${VERSION}`,
  `assets/js/35-bastion-visibility.js?v=${VERSION}`,
  `assets/js/36-chart-links.js?v=${VERSION}`,
  `assets/js/37-council.js?v=${VERSION}`,
  `assets/js/38-map-levels.js?v=${VERSION}`,
  `assets/js/39-fleet.js?v=${VERSION}`,
  `assets/js/40-haptics.js?v=${VERSION}`,
  `assets/js/41-bastion-charts.js?v=${VERSION}`,
  `assets/js/42-confirm.js?v=${VERSION}`,
  `assets/js/43-motion.js?v=${VERSION}`,
  `assets/js/44-reorder.js?v=${VERSION}`,
  `assets/js/45-swipe.js?v=${VERSION}`,
  `assets/js/46-sticky-headers.js?v=${VERSION}`,
  `assets/js/47-handouts.js?v=${VERSION}`,
  `assets/js/48-orgs.js?v=${VERSION}`,
  `assets/js/49-crafting.js?v=${VERSION}`,
  `assets/js/50-nav-rail.js?v=${VERSION}`,
  `assets/js/51-image-rescue.js?v=${VERSION}`,
  `assets/js/22-device-back.js?v=${VERSION}`,
  `site.webmanifest?v=${VERSION}`,
  `favicon.ico?v=${VERSION}`,
  `favicon.svg?v=${VERSION}`,
  `favicon-32x32.png?v=${VERSION}`,
  `favicon-16x16.png?v=${VERSION}`,
  `apple-touch-icon.png?v=${VERSION}`
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== SHELL_CACHE && k !== MEDIA_CACHE).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase/CDN: hands off

  // Navigations: try the network (fresh deploys win), fall back to cache.
  // v49.5: the copy is kept under './'. Pages answers /index.html by sending the browser on to /,
  // and a browser refuses a kept answer that was sent on, so an update left nothing to open with
  // no signal until the next visit. And only the app's own page, come back whole, is kept: a login
  // page in front of the site (Cloudflare Access) answers with a redirect once a sign-in runs out.
  if (req.mode === 'navigate') {
    const page = url.pathname === '/' || url.pathname === '/index.html';
    event.respondWith((async () => {
      let late = false;
      const net = fetch(req).then(res => {
        if (page && !late && res.ok && !res.redirected) {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then(c => c.put('./', copy));
        }
        return res;
      });
      const kept = await caches.match('./');
      if (!page || !kept) return net.catch(() => kept);
      // v49.6: with one bar of signal this waited on a blank screen for as long as the network
      // did. After PAGE_WAIT the copy on the device opens instead. An answer that comes later is
      // let go, not kept: it may be a newer page, and its files aren't here yet. The new
      // version's own service worker brings both together.
      const first = await Promise.race([net.catch(() => null), new Promise(go => setTimeout(go, PAGE_WAIT))]);
      if (first) return first;
      late = true;
      return kept;
    })());
    return;
  }

  // Everything else same-origin: cache-first (versioned URLs make this safe),
  // and lazily add media/asset fetches to the runtime cache for offline use.
  // This version's own box first: asking for any box looks through every one, 250 times over.
  event.respondWith(
    caches.open(SHELL_CACHE).then(box => box.match(req)).then(hit => hit || caches.match(req)).then(hit => {
      if (hit) return hit;
      return fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          const bucket = /\.(png|jpe?g|webp|gif|svg|mp3|ogg|wav)(\?|$)/i.test(url.pathname)
            ? MEDIA_CACHE : SHELL_CACHE;
          caches.open(bucket).then(c => c.put(req, copy));
        }
        return res;
      });
    })
  );
});


