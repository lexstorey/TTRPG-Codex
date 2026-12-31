/*
  26-campaigns.js — v41.6 campaign picker, registry and switching

  Boot order is now:  campaign  ->  that campaign's password  ->  crew profile

  The picker deliberately has NO password: it is a list of table names, which
  is not worth protecting, and asking before you know which campaign you want
  makes no sense when each has its own password. Choosing a campaign is what
  raises the password prompt (see App.openAccessGate / App.submitAccess).

  Where the registry lives
  ------------------------
  In the SAME Supabase table as campaign state, under the row id `__registry`.
  No schema change, no new policy, and it cannot ever collide with a campaign:
  Campaign.normalizeSlug() requires a leading [a-z0-9], so no campaign slug can
  begin with an underscore.

  The list is cached in localStorage after every successful fetch, so the
  picker and the password gate both work at a table with no wifi. The original
  campaign is a built-in fallback entry (see Campaign.registry), so an empty or
  unreadable registry can never lock the table out of The Eternal.

  Switching reloads the page (but the first choice of a visit doesn't: nothing is loaded yet). A campaign owns the state object, the realtime
  subscription, the IndexedDB photo cache and any open sheet; a reload is one
  already-cached round trip through the service worker and leaves no chance of
  a stale reference surviving into the next campaign.
*/
(() => {
  'use strict';

  const REGISTRY_ROW_ID = '__registry';

  // A standalone client. The picker runs before Cloud.init(), and the registry
  // is not campaign data, so it deliberately does not wait on campaign sync.
  let registryClient = null;
  const client = () => {
    if (registryClient || PartyLock.on()) return registryClient || PartyLock.client();
    if (!window.supabase?.createClient || !DEFAULT_CLOUD_URL || !DEFAULT_CLOUD_KEY) return null;
    try { registryClient = window.supabase.createClient(DEFAULT_CLOUD_URL, DEFAULT_CLOUD_KEY); }
    catch (e) { registryClient = null; }
    return registryClient;
  };

  async function fetchRegistry() {
    // v49.0: the names, and which ones this device is in (04b). No passwords, in any form.
    if (PartyLock.on()) return (await PartyLock.list()) ? Campaign.registry() : null;
    const sb = client();
    if (!sb) return null;
    try {
      const { data, error } = await sb.from('shackles_campaign_state')
        .select('data').eq('id', REGISTRY_ROW_ID).maybeSingle();
      if (error) throw error;
      const rows = data?.data?.campaigns;
      if (!Array.isArray(rows)) return null;
      Campaign.cacheRegistry(rows);
      return Campaign.registry();
    } catch (e) {
      console.warn('Campaign registry unavailable — using the cached list.', e);
      return null;
    }
  }

  async function saveRegistry(rows) {
    const sb = client();
    if (!sb) throw new Error('Cloud is not connected');
    const { error } = await sb.from('shackles_campaign_state')
      .upsert({ id: REGISTRY_ROW_ID, data: { campaigns: rows }, updated_at: new Date().toISOString() });
    if (error) throw error;
    Campaign.cacheRegistry(rows);
  }

  App.fetchCampaignRegistry = fetchRegistry;
  // v45.5: 108 removes and restores registry entries (deleting a campaign).
  App.saveCampaignRegistry = saveRegistry;

  // --- picker -------------------------------------------------------------
  function renderPicker() {
    const grid = document.getElementById('campaignChoiceGrid');
    if (!grid) return;
    const rows = Campaign.registry();
    const current = Campaign.isSelected() ? Campaign.slug : '';
    grid.innerHTML = rows.map(row => `<button type="button" class="campaign-choice"
      ${row.slug === current ? 'aria-current="true"' : ''}
      onclick="App.chooseCampaign(decodeURIComponent(${Utils.jsArg(row.slug)}))"><span>${Utils.esc(row.name)}</span><span class="chev" aria-hidden="true">&rsaquo;</span></button>`).join('');
  }

  // Has the app itself been handed over? The picker hides the password gate
  // while it is up, so closing it has to know what to put back.
  let appStarted = false;

  // The ONLY way the picker is allowed to close. It re-asserts whichever gate
  // was standing before it opened — v41.9 and earlier let a same-campaign pick
  // dismiss the picker on its own, which left the password gate hidden and
  // handed over the app without a password.
  App.closeCampaignPicker = async function() {
    document.getElementById('campaignGate')?.classList.remove('active');
    document.body.style.overflow = '';
    if (!Campaign.isSelected()) { App.openCampaignPicker(); return; }
    if (!(await App.checkAccess())) { App.openAccessGate(); return; }
    if (!appStarted) App.startApp();
    else App.ensurePlayerSelected();
  };

  // waiting: the list is still on its way, and the book (145) stays shut until it is here.
  App.openCampaignPicker = function({ waiting = false, fresh = false } = {}) {
    const gate = document.getElementById('campaignGate');
    if (!gate) return;
    document.getElementById('accessGate')?.classList.remove('active');
    if (!waiting) renderPicker();
    gate.classList.toggle('is-waiting', waiting);
    gate.classList.add('active');
    document.body.style.overflow = 'hidden';
    if (waiting || fresh) return;
    // Refresh in the background so a campaign added on another device appears
    // without blocking the list that is already on screen.
    fetchRegistry().then(rows => { if (rows) renderPicker(); });
  };

  App.chooseCampaign = async function(slug) {
    const next = Campaign.normalizeSlug(slug);
    if (!next) return;
    // Picking the campaign you are already in is a no-op for the campaign, but
    // NOT for the gates: closing the picker has to put the password gate back.
    if (Campaign.isSelected() && Campaign.slug === next) return App.closeCampaignPicker();
    if (loaded) return Campaign.select(next);   // persists, then reloads into that campaign
    // v50.0: nothing is loaded yet, so there is nothing to reload: the page turns to the names.
    if (!Campaign.select(next, { reload: false })) return;
    App.restoreDmUnlock?.();
    if (await (PartyLock.on() ? PartyLock.inside(next) : App.checkAccess())) BookLogin.turn();
    document.getElementById('campaignGate').classList.remove('active');
    document.body.style.overflow = '';
    return begin();
  };

  App.switchCampaign = function() {
    // From inside a campaign. Reload first so nothing from this campaign is
    // still live behind the picker.
    Campaign.forget();
  };

  // --- boot ---------------------------------------------------------------
  // App.init() loads campaign state, so the campaign must be settled first.
  const originalStartApp = App.startApp.bind(App);
  App.startApp = function(...args) {
    appStarted = true;
    return originalStartApp(...args);
  };

  const originalInit = App.init.bind(App);
  let loaded = false;                            // a campaign's copy is in memory
  async function begin(...args) {
    loaded = true;
    const result = await originalInit(...args);
    // Keep the cached list fresh for the next boot and for the gate copy.
    fetchRegistry();
    return result;
  }
  App.init = async function(...args) {
    if (Campaign.isSelected()) return begin(...args);
    App.bindMobileViewport?.();
    // Refresh the list before deciding, but never hang on it — an offline
    // first run falls through to the cached list or the built-in fallback.
    App.openCampaignPicker({ waiting: true });
    await Promise.race([fetchRegistry(), new Promise(go => setTimeout(go, 9000))]);
    if (PartyLock.outside()) {
      document.getElementById('campaignGate').classList.remove('active');
      return App.openAccessGate();
    }
    const rows = Campaign.registry();
    // Only one campaign exists, so there is nothing to choose.
    if (rows.length === 1) return App.chooseCampaign(rows[0].slug);
    App.openCampaignPicker({ fresh: true });
  };

  // --- v45.1: renaming this campaign (DM/dev only) -------------------------
  // The header and the gates show the registry's name. Only the name changes;
  // the slug (storage folders, keys, the state row) never does.
  App.renameCampaign = async function() {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can rename the campaign.');
    const name = (document.getElementById('campaignNewName')?.value || '').trim();
    if (!name) return App.toast('Give the campaign a name.');
    await fetchRegistry();
    const rows = Campaign.registry().map(row => row.slug === Campaign.slug ? { ...row, name } : row);
    // Local-only (localhost without a cloud) has no registry row to write.
    const localOnly = CLOUD_ON_LOCALHOST && !DEFAULT_CLOUD_URL;
    if (PartyLock.on()) {
      const r = await PartyLock.rename(Campaign.slug, name);
      if (!r.ok) return App.toast(PartyLock.why(r), { kind: 'error' });
    } else try { if (localOnly) Campaign.cacheRegistry(rows); else await saveRegistry(rows); }
    catch (e) { return App.toast('Could not save the campaign list. Check the connection and try again.'); }
    Modal.close();
    Render.all();
    App.toast(`The campaign is now called ${name}.`);
  };

  // --- creating a campaign (DM/dev only) ----------------------------------
  App.createCampaign = async function() {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can create a campaign.');
    const name = (document.getElementById('newCampaignName')?.value || '').trim();
    const rawSlug = (document.getElementById('newCampaignSlug')?.value || '').trim();
    const pw = document.getElementById('newCampaignPw')?.value || '';
    const pw2 = document.getElementById('newCampaignPw2')?.value || '';
    if (!name) return App.toast('Give the campaign a name.');
    const slug = Campaign.normalizeSlug(rawSlug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
    if (!slug) return App.toast('That short name will not work. Use letters, numbers and hyphens.');
    if (pw.length < PartyLock.MIN && !(PartyLock.door() && !pw)) return App.toast(`Set a password of at least ${PartyLock.MIN} characters.`);
    if (pw !== pw2) return App.toast('The two passwords do not match.');

    // Re-read before writing so a campaign added on another device is not lost.
    await fetchRegistry();
    const rows = Campaign.registry();
    if (rows.some(row => row.slug === slug)) return App.toast(`A campaign already uses the short name "${slug}".`);

    if (PartyLock.on()) {
      const r = await PartyLock.create({ slug, name, password: pw });
      if (!r.ok) return App.toast(PartyLock.why(r), { kind: 'error' });
      return made(name, r.slug);
    }
    const next = rows.concat([{
      slug, name, accessHash: await App.sha256(pw), createdAt: new Date().toISOString()
    }]);
    // v45.5: local-only (localhost without a cloud) writes the cached list, as rename does.
    try { if (CLOUD_ON_LOCALHOST && !DEFAULT_CLOUD_URL) Campaign.cacheRegistry(next); else await saveRegistry(next); }
    catch (e) { return App.toast('Could not save the campaign list. Check the connection and try again.'); }

    made(name, slug);
  };
  function made(name, slug) {
    Modal.close();
    Modal.open('Campaign created', `<div class="form-grid">
      <div class="row-sub"><b>${Utils.esc(name)}</b> is ready. It starts empty: no party, no records, every feature on. Switching to it reloads the app; you can come back here any time from Settings.</div>
      <div class="rule-note compact-rule">Add its party in Settings &rarr; Campaign app settings once you are inside.</div>
    </div><div class="form-actions"><button class="button primary" onclick="App.chooseCampaign(decodeURIComponent(${Utils.jsArg(slug)}))">Switch to it now</button><button class="button secondary" onclick="Modal.close()">Stay here</button></div>`);
  }
})();
