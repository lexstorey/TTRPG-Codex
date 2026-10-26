/* v46.7 — Maps › Places from the "Maps screen redesign" canvas (Places board;
   design/maps-screen). 07 draws the list and 98 restyles it; this is a pass
   after both:

   - the pinned places sit under "Pinned", the rest under "All places · A–Z";
   - names used in the Codex with no place entry yet (07's ghost rows) fold
     into one "Named in the Codex, no entry yet · N" row that opens in place;
   - the search fields of Charts and Places carry a magnifier.
*/
(() => {
  let ghostsOpen = false;

  function pass() {
    const root = document.getElementById('screen-maps');
    if (!root) return;
    const input = root.querySelector('#placeSearchInput');
    if (input && !input.closest('.mpp-search')) {
      const wrap = document.createElement('label');
      wrap.className = 'mpp-search';
      wrap.innerHTML = Components.icon('search', { size: 18 });
      input.replaceWith(wrap);
      wrap.appendChild(input);
    }
    if (typeof mapsSegment === 'undefined' || mapsSegment !== 'places') return;
    const list = root.querySelector('.place-list');
    if (!list || list.dataset.mppDone === '1') return;
    list.dataset.mppDone = '1';
    const rows = [...list.children];
    const ghosts = rows.filter(r => r.classList.contains('loc-ghost-row') || r.querySelector?.('.loc-ghost-row'));
    const real = rows.filter(r => !ghosts.includes(r));
    const pinned = real.filter(r => r.querySelector('.codex-row-pin.on, .pin-toggle.on, [aria-pressed="true"]'));
    const head = text => { const h = document.createElement('div'); h.className = 'mpp-head'; h.textContent = text; return h; };
    if (pinned.length) list.insertBefore(head('Pinned'), pinned[0]);
    const firstOther = real.find(r => !pinned.includes(r));
    if (firstOther && (pinned.length || ghosts.length)) list.insertBefore(head('All places · A–Z'), firstOther);
    if (ghosts.length) {
      const box = document.createElement('details');
      box.className = 'mpp-ghosts';
      box.open = ghostsOpen;
      box.innerHTML = `<summary>Named in the Codex, no entry yet · ${ghosts.length}</summary><p class="mpp-ghost-note">Names that quests, people or holdings use. Open one to see what uses it; pin it or add details to make it a place.</p>`;
      box.addEventListener('toggle', () => { ghostsOpen = box.open; });
      ghosts.forEach(g => box.appendChild(g));
      list.after(box);
      if (!real.length) list.hidden = true;
    }
  }

  const base = Render.maps;
  Render.maps = function(...args) { const out = base.apply(this, args); try { pass(); } catch (e) { /* a list drawn some other way */ } return out; };
  window.MapsPlaces = { pass };
})();
