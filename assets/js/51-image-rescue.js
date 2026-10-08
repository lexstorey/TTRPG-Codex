/*
  51-image-rescue.js — v41.89  Move embedded photos into cloud storage

  WHY THIS EXISTS
  ---------------
  Image fields are meant to hold a short Supabase Storage URL; the architecture
  has said so since v35. Several fields never went through that pipeline —
  roster photo galleries, place galleries, ship flags, chart images — so their
  pictures sat in the campaign state as base64 data: URLs, and every save
  carried them.

  In Alex's campaign that was 86.3 MB of images against 253 KB of actual
  records: 99.7% of the save. No browser can hold that in localStorage (the
  limit is a few MB), which is exactly the "local storage is full" error, and
  every single save was pushing all of it to Supabase.

  WHAT IT DOES
  ------------
  Walks every image field in the campaign, and for each one still holding a
  data: URL: decodes it, compresses it the same way a fresh upload would,
  uploads it to Storage under the same paths the app already uses, then replaces
  the field with the hosted URL and records the path and hash so the normal sync
  recognises it as done.

  It is safe to stop and safe to run twice: each image is committed as it
  finishes, anything already hosted is skipped, and a failure leaves that one
  record untouched rather than losing the picture.
*/
(() => {
  'use strict';

  const isEmbedded = v => typeof v === 'string' && v.startsWith('data:');

  // Every place a picture can live, with the storage kind the app uses for it.
  // `holder` is the record the path and hash are written back to, which for a
  // gallery entry is the entry itself.
  function targets() {
    const out = [];
    // `owner` is the record an album entry belongs to, so its mirrored fields
    // can be brought back into step once the entry has moved.
    const push = (holder, field, kind, pathId, label, owner = null) => {
      if (isEmbedded(holder?.[field])) out.push({ holder, field, kind, pathId, label, owner });
    };
    ['loot','playerItems'].forEach(kind=>(state[kind]||[]).forEach(x=>push(x,'imageUrl',kind,x.id,x.name||'Item')));
    // v42.12: CharacterPhotos.photos() DERIVES a photo object for an NPC that
    // has no album yet, so writing the hosted URL onto it updated a throwaway
    // copy and left the record's base64 in place. Only a real album entry is
    // the record's own object; otherwise migrate the NPC itself.
    (state.npcs || []).forEach(n => {
      const album = Array.isArray(n.photos) ? n.photos.filter(ph => ph && ph.id) : [];
      if (album.length) album.forEach(photo => push(photo, 'imageUrl', 'npcs', photo.id, n.name || 'NPC', n));
      else push(n, 'imageUrl', 'npcs', n.id, n.name || 'NPC');
    });
    (state.pcs || []).forEach(p => push(p, 'imageUrl', 'pcs', p.id, p.name || 'Fallen PC'));
    (state.ships || []).forEach(s => {
      push(s, 'imageUrl', 'ships', s.id, s.name || 'Ship');
      push(s, 'flagImageUrl', 'flags', `${s.id}-flag`, `${s.name || 'Ship'} flag`);
    });
    (state.locations || []).forEach(l => {
      push(l, 'imageUrl', 'locations', l.id, l.name || 'Place');
      (l.gallery || []).forEach((g, i) => push(g, 'imageUrl', 'placeGallery', g.id || `${l.id}-g${i}`, `${l.name || 'Place'} gallery`));
    });
    (state.maps || []).forEach(m => {
      push(m, 'imageUrl', 'maps', m.id, m.name || 'Chart');
      (m.levels || []).forEach((lv, i) => push(lv, 'imageUrl', 'mapLevels', lv.id || `${m.id}-l${i}`, `${m.name || 'Chart'} level`));
    });
    (state.roster || []).forEach(r => {
      push(r, 'imageUrl', 'roster', r.id, r.name || 'Crew');
      (r.photos || []).forEach((ph, i) => push(ph, 'imageUrl', 'roster', ph.id || `${r.id}-p${i}`, `${r.name || 'Crew'} photo`));
    });
    (state.handouts || []).forEach(h => push(h, 'imageUrl', 'handouts', h.id, h.name || 'Handout'));
    (state.orgs || []).forEach(o => push(o, 'imageUrl', 'orgs', o.id, o.name || 'Organisation'));
    return out;
  }

  const FOLDER = { placeGallery: 'place-gallery', mapLevels: 'map-levels' };

  App.embeddedImageReport = function() {
    const list = targets();
    let bytes = 0;
    list.forEach(t => { bytes += String(t.holder[t.field] || '').length; });
    return { count: list.length, bytes, mb: bytes / 1024 / 1024 };
  };

  const dataUrlToBlob = async url => (await fetch(url)).blob();

  Cloud.migrateEmbeddedImages = async function(onProgress) {
    if (!Cloud.isReady || !Cloud.isReady()) return { ok: false, reason: 'cloud' };
    const list = targets();
    let done = 0, failed = 0, saved = 0;
    for (const t of list) {
      if (App._imageRescueStop) break;
      const raw = String(t.holder[t.field] || '');
      try {
        const original = raw.length;
        const blob = await (['loot','playerItems'].includes(t.kind) ? ImageTools.compress : ImageTools.compressMap)(await dataUrlToBlob(raw));
        const hash = await ImageCache.hashBlob(blob);
        const folder = FOLDER[t.kind] || t.kind;
        const path = Campaign.storagePath(folder, `${t.pathId}-${hash}.webp`);
        const uploaded = await Cloud.uploadBlob(path, blob, 'image/webp');
        if (!uploaded) throw new Error('upload refused');

        // Field names differ for a ship's flag; everything else shares one set.
        const base = t.field === 'flagImageUrl' ? 'flagImage' : 'image';
        t.holder[t.field] = `${Cloud.publicImageUrl(path)}?v=${hash}`;
        t.holder[`${base}Path`] = path;
        t.holder[`${base}UploadedFrom`] = hash;
        // Keep it on this device too, so nothing has to be re-fetched to show it.
        try { await ImageCache.set(ImageCache.cacheKey(t.kind, t.pathId), blob, hash); } catch (e) { /* cache is optional */ }
        // An album entry mirrors onto its record; keep the two in step.
        if (t.owner && typeof CharacterPhotos !== 'undefined' && CharacterPhotos.sync) {
          try { CharacterPhotos.sync(t.owner); } catch (e) { /* mirroring is optional */ }
        }
        saved += original - blob.size;
        done++;
      } catch (e) {
        console.warn('Image rescue skipped', t.label, e);
        failed++;
      }
      if (onProgress) onProgress({ done, failed, total: list.length, label: t.label, saved });
      // Commit every few images: stopping or closing the tab keeps the work.
      if (done && done % 5 === 0) { Store.saveLocal(); await Store.saveCloud({ changeSummary: 'Moved photos to cloud storage' }); }
    }
    Store.saveLocal();
    await Store.saveCloud({ changeSummary: 'Moved photos to cloud storage' });
    return { ok: true, done, failed, total: list.length, saved };
  };

  // The dev tool itself.
  Forms.imageRescue = function() {
    const report = App.embeddedImageReport();
    const stateSize = (() => { try { return JSON.stringify(Store.cloudPayload()).length; } catch (e) { return 0; } })();
    const mb = n => `${(n / 1024 / 1024).toFixed(1)} MB`;
    Modal.open('Move photos to cloud storage', `<div class="form-grid">
      ${report.count
        ? `<div class="row-sub">This campaign carries <b>${report.count} photo${report.count === 1 ? '' : 's'}</b> inside the save itself, about <b>${mb(report.bytes)}</b> of ${mb(stateSize)}. Every save sends all of it, and no browser can hold that offline — that is the "local storage is full" error.</div>
           <div class="row-sub">They will be uploaded to your Supabase storage, compressed on the way, and replaced with links. Nothing is deleted: each picture stays, it just lives in storage instead of in the save.</div>
           <div class="rule-note compact-rule">Run it on a good connection, and leave this open while it works. It saves as it goes, so stopping early keeps whatever has finished, and running it again picks up the rest.</div>
           <div id="rescueProgress" class="rescue-progress" hidden><div class="rescue-bar"><span id="rescueBar"></span></div><div id="rescueLine" class="row-sub"></div></div>`
        : `<div class="row-sub">Nothing to move — every photo in this campaign is already in cloud storage. The save is ${mb(stateSize)}.</div>`}
    </div><div class="form-actions">
      ${report.count ? `<button class="button primary" id="rescueStart" onclick="Actions.runImageRescue()">Move ${report.count} photo${report.count === 1 ? '' : 's'}</button>` : ''}
      <button class="button secondary" onclick="App._imageRescueStop = true; Modal.close()">${report.count ? 'Cancel' : 'Close'}</button>
    </div>`);
  };

  Actions.runImageRescue = async function() {
    const btn = document.getElementById('rescueStart');
    const box = document.getElementById('rescueProgress');
    const bar = document.getElementById('rescueBar');
    const line = document.getElementById('rescueLine');
    if (btn) { btn.disabled = true; btn.textContent = 'Working…'; }
    if (box) box.hidden = false;
    App._imageRescueStop = false;

    const out = await Cloud.migrateEmbeddedImages(p => {
      if (bar) bar.style.width = `${Math.round(((p.done + p.failed) / p.total) * 100)}%`;
      if (line) line.textContent = `${p.done + p.failed} of ${p.total} · ${p.label}`;
    });

    if (!out.ok) {
      if (btn) { btn.disabled = false; btn.textContent = 'Try again'; }
      App.toast('Cloud is not connected, so there is nowhere to put the photos yet.');
      return;
    }
    const after = App.embeddedImageReport();
    Modal.close();
    Render.all();
    App.toast(out.failed
      ? `Moved ${out.done} photo${out.done === 1 ? '' : 's'}. ${out.failed} could not be uploaded and are untouched — run it again to retry.`
      : `Moved ${out.done} photo${out.done === 1 ? '' : 's'} to cloud storage.${after.count ? '' : ' The save is small again.'}`);
  };
})();
