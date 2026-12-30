/*
  04-store-cloud.js
  Local persistence and Supabase cloud sync wrappers.

  Sync model:
  - Player profile is session-only and never persisted.
  - Campaign state is saved locally for convenience and to cloud when configured.
  - Cloud saves use optimistic concurrency: save only if the cloud row updated_at
    still matches the version this browser last pulled/saved.
  - Realtime/poll updates auto-apply only when the user is not editing.
*/

const Store = {
  _loadWarning: '',
  _saveChain: Promise.resolve(true),
  _fetchCloudPromise: null,

  load() {
    let raw = null;
    let configRaw = null;
    let saved = null;
    try { raw = localStorage.getItem(Campaign.localKey(STORAGE_KEY)); } catch (e) { raw = null; }
    try { configRaw = localStorage.getItem(Campaign.localKey(CONFIG_KEY)); } catch (e) { configRaw = null; }
    Store._loadedFromLocal = !!raw;     // v41.85: tells the IndexedDB fallback whether it is needed
    if (raw) {
      try { saved = JSON.parse(raw); }
      catch (e) {
        Store._loadWarning = 'This device’s local campaign cache was unreadable. The app opened safely and will restore from Supabase when connected.';
        console.warn('Ignoring unreadable local campaign cache:', e);
      }
    }

    // v44.11: what this device held before the cloud answered. 101 compares it
    // with the first cloud copy so entries only this device still has can be
    // offered back instead of vanishing a second after the page opens.
    Store._bootLocal = saved ? Utils.clone(saved) : null;
    // A copy in the mirror means a local save was refused (localStorage full):
    // read before any save of this visit clears it.
    Store._bootMirror = Store.readMirrorDb().then(raw => !!raw, () => false);
    state = saved ? Store.mergeDefaults(saved) : Utils.clone(DefaultState);
    // v39.1: a fresh boot (no save yet) must seed the same runtime shapes a
    // merged save gets — the party roster, coin/pref objects, and any other
    // upgrade-derived structure. Without this, roster-driven UI (Admin
    // portraits, character names) is empty until the first cloud pull.
    if (!saved) Store.upgradeState(state);
    Utils.invalidateDerivedCaches();
    // v41.73: unless this device knows it is ahead of the cloud, what it loaded
    // is the last thing that matched the cloud — that is the merge base.
    if (!state.meta?.localAhead) { try { Store._syncBase = Utils.clone(Store.cloudPayload()); } catch (e) { Store._syncBase = null; } }

    if (configRaw) {
      try {
        const config = JSON.parse(configRaw);
        state.settings = { ...state.settings, ...config };
      } catch (e) {
        console.warn('Ignoring unreadable local cloud settings:', e);
      }
    }

    // Crew identity is remembered on this device for PLAYER_TTL_HOURS via a
    // cookie. Restore it here if present; otherwise the player gate will ask.
    state.settings.playerName = '';
    localStorage.removeItem(PLAYER_CONFIRMED_KEY);
    localStorage.removeItem(PLAYER_KEY);
    try {
      const savedPlayer = (window.App && App.getCookie) ? App.getCookie(Campaign.localKey(PLAYER_COOKIE)) : '';
      if (savedPlayer && App.isCrewName?.(savedPlayer)) {
        state.settings.playerName = savedPlayer;
      }
    } catch (e) {}

    // Hosted build: Supabase config is fixed in 00-config.js so users cannot
    // accidentally point the shared campaign at the wrong project.
    // v42.58: on localhost the config is locked even when empty (local-only).
    if (DEFAULT_CLOUD_URL || CLOUD_CONFIG_LOCKED) state.settings.cloudUrl = DEFAULT_CLOUD_URL;
    if (DEFAULT_CLOUD_KEY || CLOUD_CONFIG_LOCKED) state.settings.cloudKey = DEFAULT_CLOUD_KEY;
  },

  mergeDefaults(saved) {
    Utils.cleanState(saved);   // v49.3: ids that could break out of a button
    const merged = Utils.clone(DefaultState);
    Object.assign(merged, saved || {});
    merged.meta = { ...DefaultState.meta, ...(saved?.meta || {}) };
    merged.settings = { ...DefaultState.settings, ...(saved?.settings || {}) };
    for (const key of ['campaign','ship']) merged[key] = { ...DefaultState[key], ...(saved?.[key] || {}) };
    for (const key of ['shipSystems','resources','fittings','consumables','falseFlags','weaponCatalogue','weaponSlots','weaponInventory','timeEvents','quests','npcs','ships','pcs','fleet','log','roster','sessions','gameDates','documents','customFestivals','hiddenFestivals','locations','plotHooks','dayPasses','handouts','territories','ties','tieTags','beyond']) {
      merged[key] = Array.isArray(saved?.[key]) ? saved[key] : Utils.clone(DefaultState[key]);
    }
    // v49.2: the border history is gone. Dropping it here takes it out of every copy
    // that comes in, so the next save by any device takes it out of the cloud.
    delete merged.territoryEvents;
    // v39: object-shaped keys — keep whatever the save holds, but never let a
    // missing/corrupt value replace the object (cloud sync relies on these).
    for (const key of ['playerCoins','userPrefs','actionsRef','fleetSheet','factionColours','diceBacklog','logTurns']) {
      const v = saved?.[key];
      merged[key] = (v && typeof v === 'object' && !Array.isArray(v)) ? v : Utils.clone(DefaultState[key]);
    }
    Store.upgradeState(merged);
    return merged;
  },

  // Council membership is authoritative; pirateLord is a compatibility mirror.
  normaliseCouncil(target) {
    const levels = new Set(['hostile','opposed','undecided','supportive','allied']);
    const npcs = (target.npcs || []).filter(Boolean);
    if(typeof CharacterPhotos!=='undefined')npcs.forEach(n=>{n.photos=CharacterPhotos.photos(n).map(p=>({...p}));CharacterPhotos.sync(n);});
    // v43.2: a god's album keeps its primary on the record, like an NPC's.
    if(typeof CharacterPhotos!=='undefined')(target.gods||[]).filter(g=>g&&Array.isArray(g.photos)&&g.photos.length).forEach(g=>CharacterPhotos.sync(g));
    npcs.forEach(npc => {
      npc.aliases = Utils.cleanAliases(npc.aliases || [], [npc.name]);
      npc.council = npc.council === true;
      npc.pirateLord = npc.council;
      const allegiance = String(npc.councilAllegiance || '').toLowerCase();
      npc.councilAllegiance = levels.has(allegiance) ? allegiance : 'undecided';
    });
    const id = typeof target.councilHeadNpcId === 'string' || typeof target.councilHeadNpcId === 'number'
      ? String(target.councilHeadNpcId) : '';
    target.councilHeadNpcId = id && npcs.some(n => n.council && String(n.id) === id) ? id : '';
  },

  upgradeState(target) {
    // Keeps older local demo saves compatible with the newer weapon list and full slot board.
    const defaultWeapons = Utils.clone(DefaultState.weaponCatalogue);
    const existingWeapons = new Map((target.weaponCatalogue || []).map(w => [w.id, w]));
    target.weaponCatalogue = defaultWeapons.map(w => ({ ...w, ...(existingWeapons.get(w.id) || {}) }));

    const existingSlots = new Map((target.weaponSlots || []).map(slot => [slot.id, slot]));
    target.weaponSlots = DefaultState.weaponSlots.map(slot => ({ ...slot, ...(existingSlots.get(slot.id) || {}) }));

    const existingMods = new Map((target.fittings || []).map(f => [f.id, f]));
    const existingByName = new Map((target.fittings || []).map(f => [String(f.name || '').toLowerCase(), f]));
    target.fittings = ShipModificationCatalogue.map(m => {
      const prior = existingMods.get(m.id) || existingByName.get(String(m.name).toLowerCase());
      const defaultOwned = ['leviathans-fang','dead-mans-helm','everfull-sails'].includes(m.id);
      const owned = prior ? (typeof prior.owned === 'boolean' ? prior.owned : !!prior.equipped) : defaultOwned;
      const equipped = prior ? !!prior.equipped : defaultOwned;
      return { ...m, ...(prior || {}), id:m.id, name:m.name, category:m.category, cost:m.cost, description:prior?.description || m.description, effect:m.effect, uses:prior?.uses ?? m.uses, owned, equipped: owned && equipped };
    });

    for (const r of target.resources || []) {
      if (r.category === 'ammo' && typeof r.weightPerUnit === 'undefined') r.weightPerUnit = 0;
    }

    for (const f of target.fleet || []) {
      if (typeof f.kind === 'undefined') f.kind = /island|base/i.test(f.status || '') ? 'Island' : 'Ship';
      if (typeof f.referenceDisabled !== 'boolean') f.referenceDisabled = false;
      if (typeof f.linkedShipId !== 'string') f.linkedShipId = '';
      if (typeof f.linkedLocationId !== 'string') f.linkedLocationId = '';
      if (typeof f.linkedPlaceName !== 'string') f.linkedPlaceName = '';
      if (typeof f.commodoreNpcId !== 'string') f.commodoreNpcId = '';
      if (typeof f.commodorePlayerId !== 'string') f.commodorePlayerId = '';
      if (typeof f.commodoreInherited !== 'boolean') f.commodoreInherited = true;
      // A Fleet Holding has one effective Commodore. An explicit NPC link wins
      // over an explicit player link if malformed data contains both.
      if (f.commodoreNpcId && f.commodorePlayerId) f.commodorePlayerId = '';
      if ((f.kind || '').toLowerCase() !== 'island') {
        if (typeof f.maxHp === 'undefined' || f.maxHp === '') f.maxHp = 100;
        if (typeof f.hp === 'undefined' || f.hp === '') f.hp = f.maxHp;
      } else {
        if (typeof f.maxHp === 'undefined') f.maxHp = '';
        if (typeof f.hp === 'undefined') f.hp = '';
      }
    }

    if (typeof target.ship.infamy === 'undefined') target.ship.infamy = DefaultState.ship.infamy || 0;
    if (typeof target.ship.impositionUsedDay === 'undefined') target.ship.impositionUsedDay = null;
    if (typeof target.ship.leviathansFangUsedDay === 'undefined') target.ship.leviathansFangUsedDay = null;
    if (typeof target.ship.helmBurstUsedDay === 'undefined') target.ship.helmBurstUsedDay = null;
    if (typeof target.ship.impositionUsedId === 'undefined') target.ship.impositionUsedId = '';
    // v37.4: house-rule rename — "crew quality" becomes "morale" in
    // system-seeded rule text (fittings, daily duties). User notes untouched.
    const renameCQ = v => typeof v === 'string' ? v.replace(/crew quality/gi, 'morale') : v;
    (target.fittings || []).forEach(f => { f.effect = renameCQ(f.effect); f.description = renameCQ(f.description); });
    (target.dailyDuties || []).forEach(d => { d.check = renameCQ(d.check); d.effect = renameCQ(d.effect); });

    // v34.9: the old crew-quality score and morale were merged into one (morale is the
    // 0–20 quality score). Drop the legacy separate field if an old save has it.
    if (typeof target.ship.crewQuality !== 'undefined') delete target.ship.crewQuality;

    // Officer roster (v34.8). Add if missing.
    if (!Array.isArray(target.officers)) target.officers = Utils.clone(DefaultState.officers);

    // Daily duties (v34.8). Add if missing, and merge in any new catalogue
    // duties that didn't exist when the row was last saved (preserving the
    // player's done/notes on existing ones).
    if (!Array.isArray(target.dailyDuties)) {
      target.dailyDuties = Utils.clone(DefaultState.dailyDuties);
    } else {
      const have = new Set(target.dailyDuties.map(d => d.id));
      DefaultState.dailyDuties.forEach(def => {
        if (!have.has(def.id)) target.dailyDuties.push(Utils.clone(def));
        else {
          // refresh static text (check/effect/officer) but keep done flag
          const existing = target.dailyDuties.find(d => d.id === def.id);
          existing.name = def.name; existing.officer = def.officer;
          existing.check = def.check; existing.effect = def.effect;
        }
      });
    }
    if (typeof target.dutiesResetDay === 'undefined') target.dutiesResetDay = Utils.int(target.campaign?.currentDay, 0);

    // Loot (v34.12). Add if missing; normalise fields on existing rows.
    if (!Array.isArray(target.loot)) {
      target.loot = Utils.clone(DefaultState.loot);
    } else {
      target.loot.forEach(it => {
        if (!it.rarity) it.rarity = 'mundane';
        if (!it.type) it.type = 'Other';
        it.price = Utils.n(it.price);
        it.qty = Utils.n(it.qty);
      });
    }

    // Player Items (v37.7). Add if missing; normalise fields on existing rows.
    if (!Array.isArray(target.playerItems)) {
      target.playerItems = [];
    } else {
      target.playerItems.forEach(it => {
        if (!it.rarity) it.rarity = 'mundane';
        if (!it.type) it.type = 'Other';
        if (typeof it.owner !== 'string') it.owner = '';
        it.price = Utils.n(it.price);
        it.qty = Utils.n(it.qty);
      });
    }

    // v39: party roster, with exactly one DM.
    // v41.4: SEED_CREW populates an EMPTY roster only. It used to be re-applied
    // on every load, which would have silently resurrected any crew member the
    // DM removed. The roster is now the source of truth; the seed is a
    // first-run convenience for a brand-new campaign.
    if (!Array.isArray(target.roster)) target.roster = [];
    if (!target.roster.length) {
      SEED_CREW.forEach((name, index) => {
        target.roster.push({ id: name.toLowerCase(), name, character: '', aliases: [], role: index === 0 ? 'player' : 'player', photos: [], primaryPhotoId: '', imageUrl: '', imagePath: '', active: true });
      });
      const seedDm = target.roster.find(r => r.name === SEED_DM) || target.roster[0];
      if (seedDm) seedDm.role = 'dm';
    }
    target.roster.forEach(r => {
      if (!r.id) r.id = String(r.name || Utils.uid('crew')).toLowerCase();
      if (r.role !== 'dm') r.role = 'player';
      // v41.4: absent means active, so every pre-v41.4 profile stays visible.
      r.active = r.active !== false;
      if (typeof r.character !== 'string') r.character = '';
      if (!Array.isArray(r.aliases)) {
        r.aliases = typeof r.aliases === 'string' ? r.aliases.split(/[\n,;]+/) : [];
      }
      r.aliases = Utils.cleanAliases(r.aliases, [r.name, r.character]);
      if (!Array.isArray(r.familyLinks)) r.familyLinks = [];
      r.familySuggestionDismissals=(Array.isArray(r.familySuggestionDismissals)?r.familySuggestionDismissals:[]).filter(link=>link&&['npc','pc','player'].includes(link.type)&&link.id!=null).map(link=>({type:link.type,id:String(link.id)})).slice(0,500);
      if (!Array.isArray(r.romanceLinks)) r.romanceLinks = [];
      if (typeof r.imageUrl !== 'string') r.imageUrl = '';
      if (typeof r.imagePath !== 'string') r.imagePath = '';
      if (typeof r.imageUploadedFrom !== 'string') r.imageUploadedFrom = '';

      // v39.43: migrate the former single portrait into a three-photo profile.
      // The first photo deliberately keeps the roster id so an existing
      // IndexedDB key (roster:<profile id>) continues to work without copying
      // or re-uploading the bytes.
      if (!Array.isArray(r.photos)) r.photos = [];
      if (!r.photos.length && (r.imageUrl || r.imagePath || r.imageUploadedFrom)) {
        r.photos.push({
          id: r.id,
          imageUrl: r.imageUrl || '',
          imagePath: r.imagePath || '',
          imageUploadedFrom: r.imageUploadedFrom || ''
        });
      }
      const seenPhotoIds = new Set();
      r.photos = r.photos.filter(Boolean).map((photo, index) => {
        const fallbackId = index === 0 ? r.id : `${r.id}-photo-${index + 1}`;
        const id = String(photo.id || fallbackId);
        if (seenPhotoIds.has(id)) return null;
        seenPhotoIds.add(id);
        return {
          id,
          imageUrl: typeof photo.imageUrl === 'string' ? photo.imageUrl : '',
          imagePath: typeof photo.imagePath === 'string' ? photo.imagePath : '',
          imageUploadedFrom: typeof photo.imageUploadedFrom === 'string' ? photo.imageUploadedFrom : ''
        };
      }).filter(Boolean).slice(0, 10);
      if (!r.photos.some(photo => photo.id === r.primaryPhotoId)) r.primaryPhotoId = r.photos[0]?.id || '';
      const primary = r.photos.find(photo => photo.id === r.primaryPhotoId) || r.photos[0] || null;
      r.imageUrl = primary?.imageUrl || '';
      r.imagePath = primary?.imagePath || '';
      r.imageUploadedFrom = primary?.imageUploadedFrom || '';
    });
    const dms = target.roster.filter(r => r.role === 'dm');
    if (dms.length === 0) {
      // v41.4: no hardcoded name — the first active profile takes the seat so
      // the campaign always has exactly one DM.
      const fallbackDm = target.roster.find(r => r.active !== false) || target.roster[0];
      if (fallbackDm) { fallbackDm.role = 'dm'; fallbackDm.active = true; }
    } else if (dms.length > 1) {
      dms.slice(1).forEach(r => { r.role = 'player'; });
    }
    // The DM seat can never sit on a deactivated profile.
    target.roster.filter(r => r.role === 'dm').forEach(r => { r.active = true; });
    // v48.20: whoever holds an item is stored by name. The made-up test campaign had
    // roster ids, which Who holds what drew as people called "cal" and "dee".
    target.playerItems.forEach(it => {
      if (!it.owner || target.roster.some(r => r.name === it.owner)) return;
      const holder = target.roster.find(r => String(r.id) === it.owner);
      if (holder && holder.name) it.owner = holder.name;
    });

    // v41.4: Captain's Favour ownership moves from a hardcoded name to a
    // roster id, so it survives a rename and clears itself if that profile is
    // removed. Seeded once from the original owner's name.
    // Legacy campaign only: a campaign created after v41.4 has no board owner
    // until the DM picks one, so a new player who happens to share the name
    // never inherits it.
    if (typeof target.campaign.favourOwnerId !== 'string') {
      target.campaign.favourOwnerId = Campaign.isLegacy()
        ? String((target.roster.find(r => r && r.name === SEED_FAVOUR_OWNER) || {}).id || '')
        : '';
    }
    if (target.campaign.favourOwnerId && !target.roster.some(r => String(r.id) === String(target.campaign.favourOwnerId) && r.active !== false)) {
      target.campaign.favourOwnerId = '';
    }
    // v40.7: Fleet Holding Commodores may also be player characters. Validate
    // those references after the roster's single-DM rule has been resolved so
    // a deleted profile or newly promoted DM cannot remain assigned.
    const validFleetOfficerPlayers = new Set(target.roster.filter(r => r.role !== 'dm').map(r => String(r.id)));
    (target.fleet || []).forEach(f => {
      if (f.commodorePlayerId && !validFleetOfficerPlayers.has(String(f.commodorePlayerId))) f.commodorePlayerId = '';
    });
    // v39: object-shaped stores used by the Admin screen and per-player prefs.
    if (!target.playerCoins || typeof target.playerCoins !== 'object' || Array.isArray(target.playerCoins)) target.playerCoins = {};
    // v41.38: coin rows remember when they were last saved and who made the save.
    // Older campaigns can recover the date/name from the newest matching activity
    // log entry where possible. Dev attribution cannot be reconstructed reliably
    // from old logs, so it is only exact for saves made from v41.37 onward.
    const currentDmName = ((target.roster || []).find(r => r && r.role === 'dm') || {}).name || '';
    Object.entries(target.playerCoins).forEach(([name, coins]) => {
      if (!coins || typeof coins !== 'object' || Array.isArray(coins)) {
        target.playerCoins[name] = { gold: 0, silver: 0, inspiration: 0, updatedAt: '', updatedBy: '', updatedByRole: '' };
        return;
      }
      coins.gold = Math.max(0, Utils.int(coins.gold));
      coins.silver = Math.max(0, Utils.int(coins.silver));
      coins.inspiration = Math.max(0, Utils.int(coins.inspiration));
      if (typeof coins.updatedAt !== 'string') coins.updatedAt = '';
      if (typeof coins.updatedBy !== 'string') coins.updatedBy = '';
      if (typeof coins.updatedByRole !== 'string') coins.updatedByRole = '';
      const prior = (target.log || []).find(entry =>
        entry && entry.action === 'Updated coin count' &&
        entry.details && entry.details.player === name && entry.at
      );
      if (!coins.updatedAt && prior) coins.updatedAt = prior.at;
      if (!coins.updatedBy && prior && prior.player) coins.updatedBy = String(prior.player);
      if (!coins.updatedByRole && coins.updatedBy) {
        if (coins.updatedBy === currentDmName) coins.updatedByRole = 'dm';
        else if (coins.updatedBy === name) coins.updatedByRole = 'self';
        else coins.updatedByRole = 'player';
      }
    });
    if (!target.userPrefs || typeof target.userPrefs !== 'object' || Array.isArray(target.userPrefs)) target.userPrefs = {};
    if (!target.captainFavor || typeof target.captainFavor !== 'object' || Array.isArray(target.captainFavor)) target.captainFavor = {};
    const validFavorIds = new Set((target.roster || []).filter(r => r && r.role !== 'dm' && String(r.id) !== String(target.campaign.favourOwnerId || '')).map(r => String(r.id)));
    target.captainFavor = Object.fromEntries(Object.entries(target.captainFavor)
      .filter(([id]) => validFavorIds.has(String(id)))
      .map(([id, value]) => [String(id), Math.max(0, Math.min(4, Utils.int(value, 2)))]));
    if (!target.actionsRef || typeof target.actionsRef !== 'object' || Array.isArray(target.actionsRef)) target.actionsRef = {};
    ['sessions','gameDates','documents','customFestivals','hiddenFestivals'].forEach(k => {
      if (!Array.isArray(target[k])) target[k] = [];
    });

    // Codex ships (v39.12+). These are narrative/reference records, separate
    // from fleet holdings. Their name doubles as the NPC crew location key.
    // v39.13 separates physical status from the crew's relationship to the
    // vessel. Older Allied/Enemy/Friendly/etc. status values are migrated into
    // relation and treated as Active so existing records keep their meaning.
    if (!Array.isArray(target.ships)) target.ships = [];
    const legacyShipRelations = new Set(['Owned', 'Allied', 'Friendly', 'Indifferent', 'Suspicious', 'Hostile', 'Enemy']);
    target.ships.forEach(ship => {
      if (!ship.id) ship.id = Utils.uid('ship');
      if (typeof ship.name !== 'string') ship.name = '';
      if (typeof ship.status !== 'string' || !ship.status) ship.status = 'Active';
      if (typeof ship.relation !== 'string' || !ship.relation) {
        if (legacyShipRelations.has(ship.status)) {
          ship.relation = ship.status;
          ship.status = 'Active';
        } else {
          ship.relation = 'Unknown';
        }
      }
      if (typeof ship.homePort !== 'string') ship.homePort = '';
      if (typeof ship.notes !== 'string') ship.notes = '';
      if (typeof ship.captainNpcId !== 'string') ship.captainNpcId = '';
      if (typeof ship.captainPlayerId !== 'string') ship.captainPlayerId = '';
      if (typeof ship.commodoreNpcId !== 'string') ship.commodoreNpcId = '';
      if (typeof ship.commodorePlayerId !== 'string') ship.commodorePlayerId = '';
      if (typeof ship.squibbedIntoShipId !== 'string') ship.squibbedIntoShipId = '';
      // Captain and Commodore are each singular links. Existing NPC links win
      // if malformed older data contains both an NPC and a player assignment.
      if (ship.captainNpcId && ship.captainPlayerId) ship.captainPlayerId = '';
      if (ship.commodoreNpcId && ship.commodorePlayerId) ship.commodorePlayerId = '';
      const linkedPlayerCaptain = target.roster.find(r => r.id === ship.captainPlayerId);
      if (ship.captainPlayerId && (!linkedPlayerCaptain || linkedPlayerCaptain.role === 'dm')) ship.captainPlayerId = '';
      const linkedPlayerCommodore = target.roster.find(r => r.id === ship.commodorePlayerId);
      if (ship.commodorePlayerId && (!linkedPlayerCommodore || linkedPlayerCommodore.role === 'dm')) ship.commodorePlayerId = '';
      if (typeof ship.imageUrl !== 'string') ship.imageUrl = '';
      if (typeof ship.imagePath !== 'string') ship.imagePath = '';
      if (typeof ship.flagImageUrl !== 'string') ship.flagImageUrl = '';
      if (typeof ship.flagImagePath !== 'string') ship.flagImagePath = '';
      if (typeof ship.flagImageUploadedFrom !== 'string') ship.flagImageUploadedFrom = '';
    });
    // A Squibbed ship may point to one other Codex ship as its rebuilt identity.
    // Invalid, self-referential, or non-Squibbed links are cleared during load.
    const shipIds = new Set(target.ships.map(ship => ship.id));
    target.ships.forEach(ship => {
      if (ship.status !== 'Squibbed' || ship.squibbedIntoShipId === ship.id || !shipIds.has(ship.squibbedIntoShipId)) {
        ship.squibbedIntoShipId = '';
      }
    });

    // Gazetteer locations (v39.18). Narrative/reference records for places.
    // Their `name` shares the location vocabulary used by quests/NPCs/fleet;
    // cross-links are derived by name match at render time, never stored.
    if (!Array.isArray(target.locations)) target.locations = [];
    target.locations.forEach(loc => {
      if (!loc.id) loc.id = Utils.uid('loc');
      loc.name = String(loc.name ?? '').trim().replace(/\s+/g, ' ');
      loc.kind = Utils.normalizePlaceKind(typeof loc.kind === 'string' ? loc.kind : '');
      loc.region = String(loc.region ?? '').trim().replace(/\s+/g, ' ');
      if (typeof loc.summary !== 'string') loc.summary = '';
      if (typeof loc.imageUrl !== 'string') loc.imageUrl = '';
      if (typeof loc.imagePath !== 'string') loc.imagePath = '';
      // v39.27: compact location-view gallery. Each image is its own record so
      // it can be named, enlarged, replaced, backed up, and cleaned separately.
      if (!Array.isArray(loc.gallery)) loc.gallery = [];
      loc.gallery = loc.gallery.filter(Boolean).map(photo => ({
        ...photo,
        id: photo.id || Utils.uid('place-photo'),
        name: String(photo.name || '').trim(),
        imageUrl: typeof photo.imageUrl === 'string' ? photo.imageUrl : '',
        imagePath: typeof photo.imagePath === 'string' ? photo.imagePath : '',
        imageUploadedFrom: typeof photo.imageUploadedFrom === 'string' ? photo.imageUploadedFrom : ''
      }));
      loc.pinned = loc.pinned === true;
      loc.pinOnly = loc.pinOnly === true;
    });
    // One record per place name: if a merge ever produces duplicates, keep the
    // first (older) record so its photo/summary survive.
    const seenLocKeys = new Set();
    target.locations = target.locations.filter(loc => {
      const key = loc.name.toLowerCase();
      if (!key || seenLocKeys.has(key)) return false;
      seenLocKeys.add(key);
      return true;
    });

    // Maps (v34.11). Add the array (with the seeded campaign map) if missing.
    // If present but the seeded map is gone and the user hasn't added any maps,
    // restore the seed so there's always an example to start from.
    if (!Array.isArray(target.maps)) {
      target.maps = Utils.clone(DefaultState.maps);
    } else {
      target.maps.forEach(m => {
        if (!Array.isArray(m.pins)) m.pins = [];
        // The bundled Shackles seed is a World chart by default; every other
        // chart stays Place unless a DM/dev marks it World.
        if (m.id === 'isles-of-the-shackles') m.chartType = 'world';
        else if (m.chartType !== 'world') m.chartType = 'place';
        m.pins.forEach(p => {
          p.x = Utils.n(p.x); p.y = Utils.n(p.y);
          // v40.14: collapse every historical marker-type spelling into the
          // current World/Place chart taxonomy. Some very old exports used a
          // `type` field instead of `kind`; absorb it once and remove it.
          p.kind = Utils.normalizeMapPinKind(p.kind || p.type || 'poi', m.chartType);
          if (Object.prototype.hasOwnProperty.call(p, 'type')) delete p.type;
        });
        // v41.44: every chart gets at least a base level, and each marker is
        // pinned to a level that actually exists. Idempotent.
        Utils.normalizeMapLevels(m);
      });
      // Note: the seed map's local artwork is (re)cached from the bundled
      // SHACKLES_MAP_SEED constant at boot if needed — see
      // Store.ensureSeedMapCached(). It is never stored in `state` itself.
    }

    // Dead PCs board (v35.1). Add if missing so older saves get the array.
    if (!Array.isArray(target.pcs)) target.pcs = [];
    target.pcs.forEach(pc => {
      if (!pc.id) pc.id = Utils.uid('pc');
      if (typeof pc.name !== 'string') pc.name = '';
      if (!Array.isArray(pc.aliases)) pc.aliases = typeof pc.aliases === 'string' ? pc.aliases.split(/[\n,;]+/) : [];
      pc.aliases = Utils.cleanAliases(pc.aliases, [pc.name]);
    });

    // v41.39: Council membership is metadata on the canonical NPC record, not a
    // second NPC collection. That keeps portraits, names, secrecy, and deletion in
    // sync automatically. Older NPCs are simply not Council members until added.
    Store.normaliseCouncil(target);

    // v39.44 manual family links live on player profiles and point to NPCs,
    // fallen PCs, or other non-DM player characters. Invalid/deleted/self links
    // are removed during every load, while the display graph remains reciprocal.
    const validFamilyRefs = new Set([
      ...(target.npcs || []).map(n => `npc:${n.id}`),
      ...(target.pcs || []).map(pc => `pc:${pc.id}`),
      ...(target.roster || []).filter(r => r.role !== 'dm').map(r => `player:${r.id}`)
    ]);
    (target.roster || []).forEach(r => {
      const self = `player:${r.id}`;
      const normaliseLinks = (links, validRefs) => {
        const seen = new Set();
        return (Array.isArray(links) ? links : []).map(link => {
          if (typeof link === 'string') {
            const split = link.indexOf(':');
            return split > 0 ? { type:link.slice(0, split), id:link.slice(split + 1) } : null;
          }
          return link && typeof link === 'object' ? { type:String(link.type || ''), id:String(link.id || '') } : null;
        }).filter(link => {
          if (!link || !['npc','pc','player'].includes(link.type)) return false;
          const key = `${link.type}:${link.id}`;
          if (!validRefs.has(key) || key === self || seen.has(key)) return false;
          seen.add(key);
          return true;
        }).slice(0, 80);
      };
      r.familyLinks = normaliseLinks(r.familyLinks, validFamilyRefs);
      r.romanceLinks = r.role === 'dm' ? [] : normaliseLinks(r.romanceLinks, validFamilyRefs);
    });

    Store.normalizeLocations(target);
  },

  // Collapse case/spacing variants of the same place name to one canonical
  // spelling across quests, NPCs, fleet, and Codex ship names so filters and lists stay tidy.
  // Runs on every load/merge; it only rewrites in-memory values, so a tidied
  // spelling is persisted the next time the user saves anything. Backward
  // compatible: records that are already consistent are left unchanged.
  normalizeLocations(target) {
    const tidy = v => String(v ?? '').trim().replace(/\s+/g, ' ');
    const canon = new Map(); // lowercase key -> chosen display spelling
    const consider = raw => {
      const disp = tidy(raw);
      if (!disp) return;
      const key = disp.toLowerCase();
      const existing = canon.get(key);
      if (existing === undefined) { canon.set(key, disp); return; }
      const existingHasUpper = existing !== existing.toLowerCase();
      const newHasUpper = disp !== disp.toLowerCase();
      if (!existingHasUpper && newHasUpper) canon.set(key, disp);
    };
    [target.quests, target.npcs, target.fleet].forEach(list =>
      (list || []).forEach(item => consider(item && item.location)));
    (target.ships || []).forEach(ship => consider(ship && ship.name));
    // v39.21: home ports share the vocabulary and get rewritten like other
    // location fields, so "port peril" on a ship snaps to "Port Peril".
    (target.ships || []).forEach(ship => consider(ship && ship.homePort));
    // v39.18: a Gazetteer record's name is the deliberate, DM-entered spelling
    // of a place, so it participates here (and usually wins on casing).
    (target.locations || []).forEach(loc => consider(loc && loc.name));
    const apply = item => {
      if (!item) return;
      const disp = tidy(item.location);
      if (!disp) return; // no location set; leave as-is
      const canonical = canon.get(disp.toLowerCase());
      if (canonical && canonical !== item.location) item.location = canonical;
    };
    [target.quests, target.npcs, target.fleet].forEach(list =>
      (list || []).forEach(apply));
    (target.ships || []).forEach(ship => {
      if (!ship) return;
      const disp = tidy(ship.homePort);
      if (!disp) return;
      const canonical = canon.get(disp.toLowerCase());
      if (canonical && canonical !== ship.homePort) ship.homePort = canonical;
    });
    (target.locations || []).forEach(loc => {
      if (!loc) return;
      const disp = tidy(loc.name);
      if (!disp) return;
      const canonical = canon.get(disp.toLowerCase());
      if (canonical && canonical !== loc.name) loc.name = canonical;
    });
  },

  localSettingsSnapshot() {
    return {
      cloudUrl: state.settings.cloudUrl || '',
      cloudKey: state.settings.cloudKey || '',
      autoPull: state.settings.autoPull !== false,
      playerName: state.settings.playerName || ''
    };
  },

  cloudPayload(changeSummary='') {
    // Note: no per-record image handling needed here anymore. state.imageUrl
    // is always a short Storage URL (or ''), never embedded base64 — see
    // 03b-image-cache.js — so the clone below is already cloud-safe as-is.
    const payload = Utils.clone(state);
    Store.normaliseCouncil(payload);

    // Keep local-only settings out of the shared campaign data.
    payload.settings = { scavengeMode: !!state.settings.scavengeMode };
    // v41.73: whether THIS device is ahead of the cloud is its own business.
    if (payload.meta) delete payload.meta.localAhead;
    payload.meta = {
      ...(payload.meta || {}),
      version: APP_VERSION,
      updatedAt: new Date().toISOString(),
      cloudUpdatedAt: state.meta.cloudUpdatedAt || '',
      lastSavedBy: state.settings.playerName || 'Unknown',
      lastChangeSummary: changeSummary || state.meta.lastChangeSummary || 'Campaign update'
    };
    return payload;
  },

  // Returns true/false rather than throwing. A big embedded photo (map or
  // portrait) can push the JSON blob past the browser's localStorage quota;
  // without this guard that throw happens mid-save and silently kills
  // everything after it in Actions.commit() (including Render.all()), so an
  // "Add Map" or "Add NPC" can look like it did nothing at all. See v35.1 notes.
  saveLocal() {
    Store.normaliseCouncil(state);
    state.meta.updatedAt = new Date().toISOString();
    Utils.invalidateDerivedCaches();

    // A shallow settings copy is enough here and avoids cloning the entire
    // database before JSON.stringify performs its own traversal.
    const localState = { ...state, settings: { ...state.settings, playerName: '' } };
    let mirrored = true;
    const key = Campaign.localKey(STORAGE_KEY);
    const json = JSON.stringify(localState);
    Store.noteSame(false);
    try {
      try { localStorage.setItem(key, json); }
      catch (full) {
        // v44.11: a refused write left the previous copy in place, and every
        // later load opened that frozen copy, then the cloud replaced it a
        // second later — "it's there when I refresh, then gone". Drop the old
        // copy and try once more; if it still will not fit, the mirror is the
        // only local copy and load() reads it.
        try { localStorage.removeItem(key); } catch (e) {}
        localStorage.setItem(key, json);
      }
      Store.clearMirrorDb();            // the small store wins again; drop the spare
    } catch (e) {
      // v41.85: localStorage is a few MB and a long campaign outgrows it, first
      // on iOS where the quota is smallest. IndexedDB has room, so the offline
      // copy moves there rather than being lost. Async, so this returns false
      // and the caller carries on to the cloud either way.
      console.warn('Store.saveLocal: localStorage full, falling back to IndexedDB', e);
      Store.saveMirrorDb(localState);
      mirrored = false;
    }

    const config = {
      // Do not persist URL/key when the hosted build has fixed cloud config.
      cloudUrl: CLOUD_CONFIG_LOCKED ? '' : (state.settings.cloudUrl || ''),
      cloudKey: CLOUD_CONFIG_LOCKED ? '' : (state.settings.cloudKey || ''),
      autoPull: state.settings.autoPull !== false
    };
    try { localStorage.setItem(Campaign.localKey(CONFIG_KEY), JSON.stringify(config)); } catch (e) { /* non-critical */ }
    try {
      localStorage.removeItem(PLAYER_CONFIRMED_KEY);
      localStorage.removeItem(PLAYER_KEY);
    } catch (e) { /* nothing to remove */ }
    // false means "the offline copy did not land in localStorage" — it is in
    // IndexedDB instead, and the caller only warns; the cloud save carries on.
    return mirrored;
  },

  // v35.8 one-time cleanup: pre-v35.8 saves kept the real photo as embedded
  // base64 directly in imageUrl (that's the local storage bloat this version
  // fixes). Move any of those into IndexedDB and reduce imageUrl back down
  // to a short string. Idempotent — a save that's already been through this
  // has nothing left to migrate, so it's cheap to call on every boot.
  async migrateEmbeddedImagesToCache() {
    let touched = false;
    for (const key of ['npcs', 'ships', 'pcs', 'maps', 'loot', 'playerItems']) {
      for (const rec of (state[key] || [])) {
        if (!(rec.imageUrl || '').startsWith('data:')) continue;
        try {
          const blob = await (await fetch(rec.imageUrl)).blob();
          await ImageCache.set(ImageCache.cacheKey(key, rec.id), blob, await ImageCache.hashBlob(blob));
        } catch (e) { console.warn(`Could not migrate embedded photo for ${key}/${rec.id}:`, e); }
        // Keep the existing Storage URL if this record was already uploaded
        // previously; otherwise leave it blank until the next save uploads
        // it fresh (under the new content-addressed path scheme).
        rec.imageUrl = rec.imagePath ? Cloud.publicImageUrl(rec.imagePath) : '';
        touched = true;
      }
    }
    for(const n of (state.npcs||[])){
      for(const photo of CharacterPhotos.photos(n)){if(!(photo.imageUrl||'').startsWith('data:'))continue;try{const blob=await(await fetch(photo.imageUrl)).blob();await ImageCache.set(ImageCache.cacheKey('npcs',photo.id),blob,await ImageCache.hashBlob(blob));photo.imageUrl=photo.imagePath?Cloud.publicImageUrl(photo.imagePath):'';touched=true;}catch(e){console.warn('NPC album migration skipped',e);}}
      CharacterPhotos.sync(n);
    }
    for (const r of (state.roster || [])) {
      for (const photo of (r.photos || [])) {
        if (!(photo.imageUrl || '').startsWith('data:')) continue;
        try {
          const blob = await (await fetch(photo.imageUrl)).blob();
          await ImageCache.set(ImageCache.cacheKey('roster', photo.id), blob, await ImageCache.hashBlob(blob));
        } catch (e) { console.warn(`Could not migrate embedded roster photo ${photo.id}:`, e); }
        photo.imageUrl = photo.imagePath ? Cloud.publicImageUrl(photo.imagePath) : '';
        touched = true;
      }
      if (typeof App !== 'undefined') App.syncRosterLegacyPhoto(r);
    }
    for (const ship of (state.ships || [])) {
      if (!(ship.flagImageUrl || '').startsWith('data:')) continue;
      try {
        const blob = await (await fetch(ship.flagImageUrl)).blob();
        await ImageCache.set(ImageCache.cacheKey('shipFlags', ship.id), blob, await ImageCache.hashBlob(blob));
      } catch (e) { console.warn(`Could not migrate embedded ship flag for ${ship.id}:`, e); }
      ship.flagImageUrl = ship.flagImagePath ? Cloud.publicImageUrl(ship.flagImagePath) : '';
      touched = true;
    }
    for (const loc of (state.locations || [])) {
      for (const photo of (loc.gallery || [])) {
        if (!(photo.imageUrl || '').startsWith('data:')) continue;
        try {
          const blob = await (await fetch(photo.imageUrl)).blob();
          await ImageCache.set(ImageCache.cacheKey('placeGallery', photo.id), blob, await ImageCache.hashBlob(blob));
        } catch (e) { console.warn(`Could not migrate embedded place-gallery photo ${photo.id}:`, e); }
        photo.imageUrl = photo.imagePath ? Cloud.publicImageUrl(photo.imagePath) : '';
        touched = true;
      }
    }
    if (touched) Store.saveLocal();
  },

  // The bundled starter map ships as a data-URL constant (SHACKLES_MAP_SEED,
  // in 01b-map-seed.js) but is never embedded into state (see 01-data.js).
  // Seed it into the local IndexedDB cache once, so a brand new campaign (or
  // one where the seed map was never touched) still shows it immediately.
  async ensureSeedMapCached() {
    const seed = (state.maps || []).find(m => m.id === 'isles-of-the-shackles');
    if (!seed || seed.imageUrl) return; // no seed map, or it already has a real (Storage) URL
    const key = ImageCache.cacheKey('maps', seed.id);
    if (ImageCache._urls.has(key)) return; // already cached locally
    if (typeof SHACKLES_MAP_SEED === 'undefined' || !SHACKLES_MAP_SEED) return;
    try {
      const blob = await (await fetch(SHACKLES_MAP_SEED)).blob();
      await ImageCache.set(key, blob, await ImageCache.hashBlob(blob));
    } catch (e) { console.warn('Could not seed starter map image:', e); }
  },


  // v39.25: only a dedicated same-name chart may replace a place photo.
  // A world-chart marker must never cause the place's own photo to be removed.
  async pruneReplaceableLocationPhotos() {
    // v39.34: flipped rule. A place photo now wins over a same-name chart,
    // so place photos must never be auto-pruned just because a chart exists.
    return false;
  },

  async fetchCloudRow({ fresh=false } = {}) {
    if (!cloudReady) return null;
    if (!fresh && Store._fetchCloudPromise) return Store._fetchCloudPromise;
    const run = (async () => {
      const { data, error } = await supabaseClient
        .from('shackles_campaign_state')
        .select('data, updated_at')
        .eq('id', Campaign.rowId())
        .maybeSingle();
      if (error) throw error;
      return data || null;
    })();
    if (!fresh) Store._fetchCloudPromise = run;
    try { return await run; }
    finally {
      if (!fresh && Store._fetchCloudPromise === run) Store._fetchCloudPromise = null;
    }
  },

  /* ---------- v41.73: three-way merge so no one loses their work ----------
     The campaign is one cloud row, so two people saving close together used to
     end with the slower one's work refused, then wiped by the next pull. We now
     keep a snapshot of the state as it last matched the cloud (_syncBase) and
     merge remote changes into local ones per record and per field instead of
     replacing wholesale. Only the same field of the same record can clash, and
     there the person actively typing wins.
     meta and settings stay out of it: they are per-device, handled separately.
  */
  _syncBase: null,
  SYNC_SKIP_KEYS: ['meta', 'settings'],

  // The base is what the cloud holds, in the shape the cloud holds it.
  markSynced(payload) {
    try { Store._syncBase = Utils.clone(payload || Store.cloudPayload()); }
    catch (e) { Store._syncBase = null; }
    if (state.meta) state.meta.localAhead = false;
  },
  markLocalAhead() {
    if (state.meta) state.meta.localAhead = true;
  },

  deepEqual(a, b) {
    if (a === b) return true;
    if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) {
      if (a.length !== b.length) return false;
      return a.every((v, i) => Store.deepEqual(v, b[i]));
    }
    const ka = Object.keys(a), kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    return ka.every(k => Object.prototype.hasOwnProperty.call(b, k) && Store.deepEqual(a[k], b[k]));
  },

  // v49.6: a word beside the saved copy that it is the cloud's own, so opening the app can ask
  // whether anything has changed instead of fetching the lot, merging it and drawing twice.
  // Every local save takes the word away; only a copy just compared with the cloud's puts it
  // back. So a change that never got away (the phone locked mid-save) still opens the long way.
  SAME_KEY: 'shacklesCloudCopy',
  noteSame(same) {
    const key = Campaign.localKey(Store.SAME_KEY), stamp = state.meta?.cloudUpdatedAt;
    try {
      if (same && stamp && !state.meta.localAhead && !Store.hasLocalChanges()) localStorage.setItem(key, `${APP_VERSION} ${stamp}`);
      else localStorage.removeItem(key);
    } catch (e) { /* no storage: it opens the long way */ }
  },
  async openedUpToDate() {
    const stamp = state.meta?.cloudUpdatedAt;
    let word = '';
    try { word = localStorage.getItem(Campaign.localKey(Store.SAME_KEY)) || ''; } catch (e) {}
    if (!stamp || !Store._loadedFromLocal || state.meta.localAhead || word !== `${APP_VERSION} ${stamp}`) return false;
    return (await Store.fetchCloudStamp()) === stamp;
  },
  // Nothing new: what applyCloudRow would have done, less the merge and the drawing.
  settleUpToDate() {
    Store._bootLocal = null;
    state.settings.lastCloudSync = new Date().toLocaleString();
    App.updateSyncPill('cloud', 'Cloud');
    if (typeof Cloud !== 'undefined' && Cloud.hydrateImages) Cloud.hydrateImages();
    return true;
  },

  // Anything shared changed on this device since it last matched the cloud?
  hasLocalChanges() {
    // v41.84: no base means we cannot prove anything is in sync, so assume this
    // device is ahead. The safe direction: merging when nothing changed costs
    // nothing, taking the cloud copy when something did loses work.
    if (!Store._syncBase) return true;
    const local = Store.cloudPayload();
    return Object.keys({ ...local, ...Store._syncBase })
      .filter(k => !Store.SYNC_SKIP_KEYS.includes(k))
      .some(k => !Store.deepEqual(local[k], Store._syncBase[k]));
  },

  _isIdArray(v) {
    return Array.isArray(v) && v.every(x => x && typeof x === 'object' && !Array.isArray(x) && 'id' in x);
  },

  // One record (or plain object): start from theirs, lay this device's own
  // edits over the top, and honour fields this device removed.
  isPlainObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); },
  // v46.35: when a value carries its own time (records' updatedAt, coins'
  // updatedAt, the battle's at), the newer one is the truth. '' or missing: unknown.
  newerOf(local, remote) {
    const t = v => (Store.isPlainObject(v) && typeof (v.updatedAt || v.at) === 'string') ? (v.updatedAt || v.at) : '';
    const a = t(local), b = t(remote);
    if (a === b) return null;
    // v49.0: a time is never taken off again, so the side without one hasn't seen the other's edit.
    if (!a || !b) return a ? 'local' : 'remote';
    return a > b ? 'local' : 'remote';
  },

  mergeRecord(base, local, remote) {
    if (!base) {
      const newer = Store.newerOf(local, remote);
      if (newer) return Utils.clone(newer === 'local' ? local : remote);
    }
    const out = Utils.clone(remote);
    const keys = new Set([...Object.keys(local || {}), ...Object.keys(remote || {})]);
    const empty = v => v === '' || v === null || v === undefined
      || (Array.isArray(v) && v.length === 0);
    keys.forEach(k => {
      const b = base ? base[k] : undefined;
      const l = local ? local[k] : undefined;
      const r = remote ? remote[k] : undefined;
      const hasLocal = local && Object.prototype.hasOwnProperty.call(local, k);
      if (!hasLocal) {
        const removedHere = base && Object.prototype.hasOwnProperty.call(base, k) && Store.deepEqual(b, r);
        if (removedHere) delete out[k];
        return;
      }
      if (!base) {
        // v41.84: with no base we cannot tell "untouched" from "cleared", so an
        // empty local field yields to their text rather than wiping it.
        // v46.35: and a clash goes to the cloud, not to this device. A device
        // with no base is one whose save failed, possibly a week ago; when it
        // won every clash, Guy's phone put the whole campaign back to how it was
        // on 4 December (coins, completed quests, the battle stage). Stamped
        // values (updatedAt / at) are compared first, so a real edit made here
        // since still wins.
        if (Store.isPlainObject(l) && Store.isPlainObject(r)) { out[k] = Store.mergeRecord(null, l, r); return; }
        out[k] = empty(r) && !empty(l) ? Utils.clone(l) : Utils.clone(r);
        return;
      }
      if (!Store.deepEqual(l, b)) out[k] = Utils.clone(l);
    });
    return out;
  },

  mergeIdArrays(base, local, remote) {
    const byId = arr => new Map((arr || []).map(x => [String(x.id), x]));
    const B = byId(base), L = byId(local), R = byId(remote);
    const out = [];
    R.forEach((rec, id) => {
      const l = L.get(id), b = B.get(id);
      if (!l) {
        // Gone here. Only honour that if they didn't touch it.
        if (b && Store.deepEqual(b, rec)) return;
        out.push(Utils.clone(rec));
        return;
      }
      out.push(Store.mergeRecord(b, l, rec));
    });
    L.forEach((rec, id) => {
      if (R.has(id)) return;
      const b = B.get(id);
      // Gone there: drop it unless this device changed it, or it is new here.
      if (b && Store.deepEqual(b, rec)) return;
      out.push(Utils.clone(rec));
    });
    return out;
  },

  mergeStates(base, local, remote) {
    const out = Utils.clone(remote);
    const keys = new Set([...Object.keys(local || {}), ...Object.keys(remote || {})]);
    keys.forEach(key => {
      if (Store.SYNC_SKIP_KEYS.includes(key)) return;
      const b = base ? base[key] : undefined;
      const l = local ? local[key] : undefined;
      const r = remote ? remote[key] : undefined;
      if (Store.deepEqual(l, r)) return;                 // already the same
      if (base && Store.deepEqual(l, b)) return;         // only they changed it
      if (base && Store.deepEqual(r, b)) { out[key] = Utils.clone(l); return; }  // only this device did
      if (r === undefined) { out[key] = Utils.clone(l); return; }
      if (Store._isIdArray(l) && Store._isIdArray(r)) { out[key] = Store.mergeIdArrays(b, l, r); return; }
      if (l && r && typeof l === 'object' && typeof r === 'object' && !Array.isArray(l) && !Array.isArray(r)) {
        out[key] = Store.mergeRecord(b, l, r);
        return;
      }
      // A clash on a plain value: typing wins, when we know this device typed
      // it (there is a base). Without one, the cloud wins (v46.35, see mergeRecord).
      out[key] = base ? Utils.clone(l) : Utils.clone(r);
    });
    return out;
  },

  /* ---------- v41.85: IndexedDB copy of the offline mirror ----------
     Used only when localStorage refuses the write. One store, one row, opened
     on demand — deliberately separate from the image cache's database so a
     schema bump here can never disturb cached photos. */
  MIRROR_DB: 'shackles-state-mirror',
  MIRROR_STORE: 'mirror',
  openMirrorDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('no indexedDB'));
      const req = indexedDB.open(Store.MIRROR_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(Store.MIRROR_STORE)) db.createObjectStore(Store.MIRROR_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },
  async saveMirrorDb(localState) {
    try {
      const db = await Store.openMirrorDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(Store.MIRROR_STORE, 'readwrite');
        tx.objectStore(Store.MIRROR_STORE).put(JSON.stringify(localState), Campaign.localKey(STORAGE_KEY));
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      return true;
    } catch (e) {
      console.warn('Store.saveMirrorDb failed', e);
      return false;
    }
  },
  async readMirrorDb() {
    try {
      const db = await Store.openMirrorDb();
      const raw = await new Promise((resolve, reject) => {
        const tx = db.transaction(Store.MIRROR_STORE, 'readonly');
        const req = tx.objectStore(Store.MIRROR_STORE).get(Campaign.localKey(STORAGE_KEY));
        req.onsuccess = () => resolve(req.result || '');
        req.onerror = () => reject(req.error);
      });
      db.close();
      return raw;
    } catch (e) { return ''; }
  },
  async clearMirrorDb() {
    try {
      const db = await Store.openMirrorDb();
      await new Promise(resolve => {
        const tx = db.transaction(Store.MIRROR_STORE, 'readwrite');
        tx.objectStore(Store.MIRROR_STORE).delete(Campaign.localKey(STORAGE_KEY));
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
      db.close();
    } catch (e) { /* nothing to clear */ }
  },
  // Called at boot, after the synchronous load. Only does anything when
  // localStorage had no copy but the fallback does — otherwise the state just
  // loaded is already the newer one.
  async restoreLocalMirror() {
    if (Store._loadedFromLocal) return false;
    const raw = await Store.readMirrorDb();
    if (!raw) return false;
    try {
      const saved = JSON.parse(raw);
      Store._bootLocal = Utils.clone(saved);
      state = Store.mergeDefaults(saved);
      Store.upgradeState(state);
      Utils.invalidateDerivedCaches();
      if (!state.meta?.localAhead) { try { Store._syncBase = Utils.clone(Store.cloudPayload()); } catch (e) { Store._syncBase = null; } }
      return true;
    } catch (e) {
      console.warn('Store.restoreLocalMirror failed', e);
      return false;
    }
  },

  /* v42.11: the sync pill flashing amber with "Cloud update waiting".
     This device writes its own updated_at, and Supabase broadcasts the change
     the moment it lands — often before the save's own response has been
     processed. At that instant state.meta.cloudUpdatedAt is still the previous
     value, so the row looked like somebody else's update, and because a save
     (or an open editor) was in progress it was queued, turning the pill amber
     and raising "Cloud update waiting (editing in progress)".
     Remembering the stamps this device wrote makes its own echo recognisable.
     Other devices' updates still queue exactly as before. */
  OWN_WRITE_TTL_MS: 120000,
  noteOwnWrite(stamp) {
    if (!stamp) return;
    syncState.ownWrites.set(String(stamp), Date.now());
  },
  isOwnWrite(stamp) {
    if (!stamp) return false;
    const cutoff = Date.now() - Store.OWN_WRITE_TTL_MS;
    syncState.ownWrites.forEach((at, key) => { if (at < cutoff) syncState.ownWrites.delete(key); });
    return syncState.ownWrites.has(String(stamp));
  },

  isNewRemote(row) {
    const remoteUpdate = row?.updated_at || '';
    const knownUpdate = state.meta.cloudUpdatedAt || '';
    if (Store.isOwnWrite(remoteUpdate)) return false;   // v42.11: our own echo
    return !!remoteUpdate && remoteUpdate !== knownUpdate;
  },

  shouldDeferRemoteApply() {
    return !!(syncState.saving || syncState.modalOpen || syncState.hasUnsavedEdit);
  },

  queueRemote(row, reason='remote update') {
    if (!row?.data) return;
    syncState.remoteUpdateWaiting = true;
    syncState.queuedRemote = row;
    syncState.queuedAt = row.updated_at || new Date().toISOString();
    App.updateSyncPill('waiting', 'Update waiting');
    const now = Date.now();
    if (now - syncState.lastRemoteNoticeAt > 7000) {
      syncState.lastRemoteNoticeAt = now;
      App.toast(`Cloud update waiting (${reason}). Finish or cancel your edit, then Pull Latest.`);
    }
  },

  applyCloudRow(row, { silent=false, source='cloud' } = {}) {
    if (!row?.data || Object.keys(row.data).length === 0) return false;

    const localSettings = Store.localSettingsSnapshot();
    const remoteMeta = row.data.meta || {};
    const remoteScavengeMode = !!row.data.settings?.scavengeMode;

    // v41.73: if this device has work the cloud hasn't got yet, merge rather
    // than replace, then push the merged result back up.
    const incoming = Store.mergeDefaults(row.data);
    const mergedLocal = Store.hasLocalChanges();
    state = mergedLocal ? Store.mergeStates(Store._syncBase, Store.cloudPayload(), incoming) : incoming;
    Store._syncBase = Utils.clone(incoming);
    state.meta.cloudUpdatedAt = row.updated_at || '';
    state.settings = {
      ...state.settings,
      ...localSettings,
      scavengeMode: remoteScavengeMode,
      lastCloudSync: new Date().toLocaleString()
    };

    syncState.remoteUpdateWaiting = false;
    syncState.queuedRemote = null;
    syncState.queuedAt = '';
    syncState.lastAppliedRemoteAt = row.updated_at || '';
    if (!mergedLocal) state.meta.localAhead = false;
    if (mergedLocal) {
      state.meta.localAhead = true;
      App.toast('Someone else saved while you were working. Both sets of changes were kept.');
      // Push the merged state straight back, so the cloud holds both halves.
      setTimeout(() => Store.saveCloud({ changeSummary: 'Merged changes from another device' }), 0);
    }

    // The live state was just replaced by cloud data. Re-baseline undo so a
    // later local change snapshots from this state, and so Undo cannot roll back
    // to a pre-sync state and clobber another player's change.
    if (typeof UndoHistory !== 'undefined') UndoHistory.baseline = UndoHistory.snapshot();

    if (Store.saveLocal() && !mergedLocal) Store.noteSame(true);
    Render.all();
    App.ensurePlayerSelected();
    App.updateSyncPill('cloud', 'Cloud');

    if (!silent) {
      const by = remoteMeta.lastSavedBy || 'another player';
      const summary = remoteMeta.lastChangeSummary || 'updated the campaign';
      App.toast(source === 'realtime' ? `${by}: ${summary}. Latest loaded.` : 'Pulled latest cloud state.');
    }

    // Fire-and-forget: cache any photo this browser doesn't already have a
    // matching copy of (by content hash) into IndexedDB, so it's instant and
    // offline-capable from here on. Doesn't block the UI and doesn't touch
    // undo/cloud state — it's just filling in this browser's own local cache.
    if (typeof Cloud !== 'undefined' && Cloud.hydrateImages) Cloud.hydrateImages();

    return true;
  },

  // v41.73: merge a fetched row into the live state and save the result under
  // that row's version. Returns true only if the save actually landed.
  async _mergeAndRetrySave(row, changeSummary = '') {
    if (!row?.data || !cloudReady) return false;
    try {
      const incoming = Store.mergeDefaults(row.data);
      // v41.84: always merge here. This runs because a save was refused, so
      // there is by definition local work in hand — the old conditional could
      // discard the very edit being saved, which is what "I press save and
      // nothing saves" looked like on a device whose base had gone missing.
      const localSettings = Store.localSettingsSnapshot();
      state = Store.mergeStates(Store._syncBase, Store.cloudPayload(), incoming);
      // v49.1: who is using this device isn't in either copy. Without it the save
      // below said "Unknown", and the next one to arrive asked who they are.
      state.settings = { ...state.settings, ...localSettings };
      Store._syncBase = Utils.clone(incoming);
      state.meta.cloudUpdatedAt = row.updated_at || '';
      syncState.remoteUpdateWaiting = false;
      syncState.queuedRemote = null;
      syncState.queuedAt = '';
      syncState.lastAppliedRemoteAt = row.updated_at || '';
      Utils.invalidateDerivedCaches?.();
      Store.saveLocal();

      const payload = Store.cloudPayload(changeSummary || 'Merged changes from another device');
      const nextUpdatedAt = new Date().toISOString();
      Store.noteOwnWrite(nextUpdatedAt);      // v42.11: ignore our own echo
      const { data: saved, error } = await supabaseClient
        .from('shackles_campaign_state')
        .update({ data: payload, updated_at: nextUpdatedAt })
        .eq('id', Campaign.rowId())
        .eq('updated_at', row.updated_at || '')
        .select('updated_at')
        .maybeSingle();
      if (error || !saved) return false;

      Store.noteOwnWrite(saved.updated_at);   // v42.11: and whatever the server stored
      state.meta.cloudUpdatedAt = saved.updated_at || nextUpdatedAt;
      state.settings.lastCloudSync = new Date().toLocaleString();
      Store.markSynced(payload);
      if (Store.saveLocal()) Store.noteSame(true);
      Render.all();
      App.updateSyncPill('cloud', 'Cloud');
      App.toast('Someone else saved at the same time. Both sets of changes were kept.');
      return true;
    } catch (e) {
      console.warn('Merge-and-retry save failed:', e);
      return false;
    }
  },

  saveCloud(options = {}) {
    // All writes to the single campaign row are serialised. Rapid taps can no
    // longer launch overlapping saves that race each other or create a false
    // optimistic-concurrency conflict on the same device.
    const run = Store._saveChain
      .catch(() => false)
      .then(() => Store._saveCloudNow(options));
    Store._saveChain = run.then(() => true, () => false);
    return run;
  },

  async _saveCloudNow({ force=false, changeSummary='', skipImageSync=false } = {}) {
    Store.saveLocal();
    if (!cloudReady) return true;

    if (!force && syncState.remoteUpdateWaiting) {
      // v41.73: take the waiting update in, merged, and carry on saving. Work
      // is no longer stranded on this device until someone taps Pull Latest.
      const queued = syncState.queuedRemote;
      const merged = queued ? await Store._mergeAndRetrySave(queued, changeSummary) : false;
      if (merged) return true;
      if (!queued) { syncState.remoteUpdateWaiting = false; }
      else {
        App.updateSyncPill('waiting', 'Update waiting');
        App.toast('Cloud changed while you were working. Pull Latest before saving.');
        Store.markLocalAhead();
        return false;
      }
    }

    syncState.saving = true;

    try {
      // Best-effort: get any new/changed photos into Storage first, so the
      // payload built next can reference them by URL instead of embedding
      // them. If this fails for any reason (offline, bucket not set up yet,
      // etc.), it's swallowed here — that record just stays pending and gets
      // picked up again on the next save. Nothing local is ever lost.
      if (!skipImageSync) {
        try { await Cloud.syncImagesToStorage(); } catch (e) { console.warn('Image storage sync skipped:', e); }
      }

      const payload = Store.cloudPayload(changeSummary);
      const knownCloudUpdate = state.meta.cloudUpdatedAt || '';
      const nextUpdatedAt = new Date().toISOString();
      Store.noteOwnWrite(nextUpdatedAt);      // v42.11: ignore our own echo
      let savedUpdate = nextUpdatedAt;

      if (force) {
        const { data: saved, error: upsertError } = await supabaseClient
          .from('shackles_campaign_state')
          .upsert({ id: Campaign.rowId(), data: payload, updated_at: nextUpdatedAt })
          .select('updated_at')
          .maybeSingle();
        if (upsertError) throw upsertError;
        savedUpdate = saved?.updated_at || nextUpdatedAt;
      } else if (knownCloudUpdate) {
        // Normal saves no longer read the whole row before writing. The
        // conditional UPDATE itself is the conflict check, reducing successful
        // saves from two database requests to one.
        const { data: saved, error: updateError } = await supabaseClient
          .from('shackles_campaign_state')
          .update({ data: payload, updated_at: nextUpdatedAt })
          .eq('id', Campaign.rowId())
          .eq('updated_at', knownCloudUpdate)
          .select('updated_at')
          .maybeSingle();
        if (updateError) throw updateError;
        if (!saved) {
          // v41.73: someone saved first. Merge their row into this one and try
          // again, rather than refusing and leaving the work stranded locally.
          const latest = await Store.fetchCloudRow({ fresh:true });
          const retried = await Store._mergeAndRetrySave(latest, changeSummary);
          if (retried) return true;
          syncState.remoteUpdateWaiting = true;
          syncState.queuedRemote = latest;
          Store.markLocalAhead();
          App.updateSyncPill('error', 'Conflict');
          App.toast('Cloud changed while saving, and the merge could not be completed. Pull Latest before saving again.');
          return false;
        }
        savedUpdate = saved.updated_at || nextUpdatedAt;
      } else {
        // A device with no known cloud version must still pull before it can
        // create/overwrite an existing row.
        const remote = await Store.fetchCloudRow({ fresh:true });
        if (remote?.updated_at) {
          syncState.remoteUpdateWaiting = true;
          syncState.queuedRemote = remote;
          App.updateSyncPill('error', 'Pull first');
          App.toast('Cloud already has data. Pull Latest first to avoid overwriting another device.');
          Store.markLocalAhead();
          return false;
        }
        const { data: saved, error: upsertError } = await supabaseClient
          .from('shackles_campaign_state')
          .upsert({ id: Campaign.rowId(), data: payload, updated_at: nextUpdatedAt })
          .select('updated_at')
          .maybeSingle();
        if (upsertError) throw upsertError;
        savedUpdate = saved?.updated_at || nextUpdatedAt;
      }

      Store.noteOwnWrite(savedUpdate);        // v42.11
      state.meta.cloudUpdatedAt = savedUpdate;
      Store.markSynced(payload);
      state.meta.lastChangeSummary = changeSummary || payload.meta.lastChangeSummary;
      state.settings.lastCloudSync = new Date().toLocaleString();
      syncState.remoteUpdateWaiting = false;
      syncState.queuedRemote = null;
      syncState.queuedAt = '';

      if (Store.saveLocal()) Store.noteSame(true);
      App.updateSyncPill('cloud', 'Cloud');
      // The cloud row now points at the new roster portrait, so it is safe to
      // remove the superseded object. Failed removals remain queued and retry
      // after the next successful save.
      await Cloud.flushPendingImageDeletes();
      return true;
    } catch (err) {
      console.error(err);
      // v44.11: the change is on this device only. Say so in the saved copy, or
      // the next load takes this copy as matching the cloud and the cloud's
      // older copy replaces it.
      Store.markLocalAhead();
      try { Store.saveLocal(); } catch (e) {}
      App.updateSyncPill('error', 'Sync error');
      App.toast(`Cloud save failed: ${err.message || err}`);
      return false;
    } finally {
      syncState.saving = false;
    }
  },

  // ifNew: the app is opening, or back online. If nothing has changed there is nothing to fetch.
  async pullCloud({ silent=false, allowDefer=false, ifNew=false } = {}) {
    if (!cloudReady) return false;
    try {
      if (ifNew && await Store.openedUpToDate()) return Store.settleUpToDate();
      const row = await Store.fetchCloudRow();
      if (row?.data && Object.keys(row.data).length > 0) {
        if (allowDefer && Store.shouldDeferRemoteApply() && Store.isNewRemote(row)) {
          Store.queueRemote(row, 'editing in progress');
          return false;
        }
        return Store.applyCloudRow(row, { silent, source:'pull' });
      }
      if (!silent) App.toast('Cloud row exists but has no app data yet. Save this browser state first.');
      return false;
    } catch (err) {
      console.error(err);
      App.updateSyncPill('error', 'Sync error');
      if (!silent) App.toast(`Cloud pull failed: ${err.message || err}`);
      return false;
    }
  },

  // v46.11: ask for the row's stamp first (a few bytes) and download the campaign only
  // when it has changed. The 30-second check used to download all of it (2.7 MB) each time.
  async fetchCloudStamp() {
    if (!cloudReady) return '';
    const { data, error } = await supabaseClient
      .from('shackles_campaign_state')
      .select('updated_at')
      .eq('id', Campaign.rowId())
      .maybeSingle();
    if (error) throw error;
    return data?.updated_at || '';
  },

  async checkCloudUpdate({ source='poll' } = {}) {
    if (!cloudReady || !state.settings.autoPull) return false;
    try {
      if (!Store.isNewRemote({ updated_at: await Store.fetchCloudStamp() })) return false;
      const row = await Store.fetchCloudRow();
      if (!Store.isNewRemote(row)) return false;
      if (Store.shouldDeferRemoteApply()) {
        Store.queueRemote(row, 'editing in progress');
        return false;
      }
      return Store.applyCloudRow(row, { silent:false, source });
    } catch (err) {
      console.error(err);
      App.updateSyncPill('error', 'Sync error');
      return false;
    }
  },

  async pushCloud() {
    if (!cloudReady) return App.toast(CLOUD_CONFIG_LOCKED ? 'Cloud is configured but not connected. Check Supabase setup.' : 'Add Supabase URL/key in Settings first.');
    const typed = prompt('Force overwrite the cloud with this browser state? Type OVERWRITE to continue.');
    if (typed !== 'OVERWRITE') return App.toast('Force push cancelled.');
    await Store.saveCloud({ force:true, changeSummary:'Force-pushed browser state to cloud' });
    App.toast('Force-pushed this browser state to cloud.');
  },

  log(action, details={}) {
    const entry = { id: Utils.uid('log'), at: new Date().toISOString(), player: state.settings.playerName || 'Unknown', action, details };
    state.log.unshift(entry);
    state.log = state.log.slice(0, 100);
  }
};

/* UndoHistory: a local-only safety net.
   Before each committed change we stash a snapshot of the state as it was
   *before* that change. "Undo last action" restores the most recent snapshot.
   This reverts everything the action touched (time, supplies, exhaustion,
   events, cards) rather than guessing from a log summary, which is why it is
   cleaner than flagging individual log lines. Snapshots live in this browser's
   localStorage only, so they never bloat the shared cloud row; the undo itself
   syncs to the cloud as a normal change with the usual conflict protection.
   v44.11: two changes, both after entries vanished from the cloud.
   - Undo takes back only what its own change did: the entry keeps the state
     after the change too, and undo is a three-way merge (Store.mergeStates)
     of the state before it onto the state now. Restoring the whole old copy
     also wiped everything anyone else had saved since.
   - The stack lives in sessionStorage. Ten copies of the campaign filled
     localStorage, the campaign's own copy then stopped saving, and a failed
     write of the stack kept an old one for the next visit — so a reload could
     offer an Undo from days before. A tab keeps its stack across a reload;
     a new visit starts empty. */
const UndoHistory = {
  stack: [],          // [{ label, at, player, snapshot }]
  baseline: null,     // snapshot of the last committed state (pre-next-change)

  // What we save/restore. We deliberately exclude session identity and cloud
  // handles so undo can never change who you are or where the app syncs.
  snapshot() {
    const snap = Utils.clone(state);
    if (snap.settings) {
      delete snap.settings.playerName;
      delete snap.settings.cloudUrl;
      delete snap.settings.cloudKey;
      delete snap.settings.lastCloudSync;
    }
    return snap;
  },

  // Apply a snapshot back onto the live state, keeping current session/cloud
  // settings intact.
  restore(snap) {
    const keepSettings = { ...state.settings };
    const restored = Utils.clone(snap);
    state = Store.mergeDefaults(restored);
    state.settings = { ...state.settings, ...keepSettings };
  },

  init() {
    const key = Campaign.localKey(UNDO_KEY);
    try {
      const raw = JSON.parse(sessionStorage.getItem(key) || '[]');
      this.stack = Array.isArray(raw) ? raw : this.unpack(key, raw);   // a plain list is a tab's from before v49.6
    } catch (e) { this.stack = []; }
    if (!Array.isArray(this.stack)) this.stack = [];
    this.stack = this.stack.filter(e => e && e.snapshot && e.after);
    try {   // copies nothing points to any more
      const used = new Set(this._kept.values());
      Object.keys(sessionStorage).forEach(k => { if (k.startsWith(`${key}:`) && /^\d+$/.test(k.slice(key.length + 1)) && !used.has(k.slice(key.length + 1))) sessionStorage.removeItem(k); });
    } catch (e) { /* no tab storage */ }
    // The old localStorage stack: keep it in IndexedDB rather than delete
    // what may be the last copy of something, then free the space.
    try {
      const legacy = localStorage.getItem(key);
      if (legacy) {
        Store.openMirrorDb().then(db => {
          const tx = db.transaction(Store.MIRROR_STORE, 'readwrite');
          tx.objectStore(Store.MIRROR_STORE).put(legacy, 'legacy-undo:' + key);
          tx.oncomplete = () => db.close();
        }).catch(() => {});
        localStorage.removeItem(key);
      }
    } catch (e) { /* storage unavailable */ }
    // The first baseline is the state as loaded; the next change can undo to here.
    this.baseline = this.snapshot();
  },

  // v49.6: every copy is kept once, under its own key, and a save writes only the new one. One
  // change's "after" is the next one's "before", and the whole list used to be written out again
  // on every save, both copies of each, then again with one fewer until it fitted: by the tenth
  // change of a night a phone spent longer on that than on the save.
  _kept: new Map(),   // copy -> the name it is kept under
  _fits: Infinity,    // how many changes the tab had room for last time
  _names: 0,
  unpack(key, raw) {
    const copies = new Map();
    const copy = name => {
      if (!copies.has(name)) {
        const text = sessionStorage.getItem(`${key}:${name}`);
        copies.set(name, text ? JSON.parse(text) : null);
        if (text) this._kept.set(copies.get(name), name);
      }
      return copies.get(name);
    };
    this._names = Number(raw?.names) || 0;
    return (raw?.entries || []).map(e => ({ label: e.label, at: e.at, player: e.player, snapshot: copy(e.before), after: copy(e.after) }));
  },
  persist() {
    // Oldest entries go first until the stack fits; in memory it stays whole.
    const key = Campaign.localKey(UNDO_KEY), written = new Map();
    for (let n = Math.min(this.stack.length, this._fits + 1); n >= 0; n--) {
      const entries = this.stack.slice(0, n), need = new Set(entries.flatMap(e => [e.after, e.snapshot]));
      try {
        this._kept.forEach((name, copy) => { if (!need.has(copy)) { sessionStorage.removeItem(`${key}:${name}`); this._kept.delete(copy); } });
        need.forEach(copy => {
          if (this._kept.has(copy)) return;
          if (!written.has(copy)) written.set(copy, JSON.stringify(copy));
          const name = String(this._names += 1);
          sessionStorage.setItem(`${key}:${name}`, written.get(copy));
          this._kept.set(copy, name);
        });
        sessionStorage.setItem(key, JSON.stringify({ names: this._names, entries: entries.map(e => ({ label: e.label, at: e.at, player: e.player, before: this._kept.get(e.snapshot), after: this._kept.get(e.after) })) }));
        this._fits = n < this.stack.length ? n : Infinity;
        return;
      } catch (e) { /* too big: try with one fewer */ }
    }
  },

  // Called inside commit, before the new state is saved. `label` is the action
  // about to be recorded. We push the PREVIOUS committed state (baseline) so it
  // can be restored, then move the baseline forward to the current state.
  record(label) {
    if (this.baseline) {
      this.stack.unshift({
        label: String(label || 'change'),
        at: new Date().toISOString(),
        player: state.settings.playerName || 'Unknown',
        snapshot: this.baseline,
        after: this.snapshot()
      });
      this.stack = this.stack.slice(0, UNDO_HISTORY_LIMIT);
      this.baseline = this.stack[0].after;
      this.persist();
      return;
    }
    this.baseline = this.snapshot();
  },

  canUndo() { return this.stack.length > 0; },
  peekLabel() { return this.stack.length ? this.stack[0].label : ''; },

  // Restore the most recent snapshot and drop it from the stack. Returns the
  // label that was undone, or '' if nothing to undo.
  async undo() {
    if (!this.stack.length) return '';
    const entry = this.stack.shift();
    this.persist();
    // Before the change, laid onto now: only what the change touched goes back.
    // All three in the shape a cloud copy takes (mergeDefaults adds empty
    // fields), or a record another device sent back reads as changed.
    const now = this.snapshot();
    const norm = s => Store.mergeDefaults(Utils.clone(s));
    this.restore(entry.after ? Store.mergeStates(norm(entry.after), norm(entry.snapshot), norm(now)) : entry.snapshot);
    state.meta = { ...state.meta, ...(now.meta || {}) };
    // v48.23: the log only grows. Each copy is taken before its own line is written, so
    // the merge read the line of the change before this one as taken back too.
    state.log = now.log || [];
    // The baseline is now this restored state (so a later change records correctly).
    this.baseline = this.snapshot();
    Store.log(`Undid: ${entry.label}`, { restoredTo: `Day ${state.campaign.currentDay}` });
    Store.saveLocal();
    Render.all();
    // If the full-screen map editor is open, repaint it so an undone pin move
    // (or marker add/edit/delete) is reflected on the map right away.
    if (typeof MapEditor !== 'undefined' && MapEditor.mapId) MapEditor.render();
    const saved = await Store.saveCloud({ changeSummary: `Undid: ${entry.label}` });
    if (!saved && cloudReady) App.toast('Undo saved locally only. Pull Latest before making more cloud changes.');
    return entry.label;
  }
};

const Cloud = {
  _lifecycleBound: false,
  // Runs network-heavy image work with a small concurrency cap. This prevents
  // a large campaign from firing dozens of simultaneous Storage requests on a
  // phone while still keeping uploads and hydration responsive.
  async runLimited(tasks, limit=4) {
    const queue = Array.from(tasks || []);
    if (!queue.length) return [];
    const results = new Array(queue.length);
    let cursor = 0;
    const worker = async () => {
      while (true) {
        const index = cursor++;
        if (index >= queue.length) return;
        try { results[index] = await queue[index](); }
        catch (error) { results[index] = { error }; }
      }
    };
    await Promise.all(Array.from({ length: Math.min(limit, queue.length) }, worker));
    return results;
  },

  // Replacement portraits use a new content-addressed object first. The old
  // object is removed only after the campaign row has successfully saved the
  // new URL, so another device can never be left pointing at a deleted image.
  _pendingImageDeletes: new Set(),

  queueImageDelete(path) {
    if (path) this._pendingImageDeletes.add(path);
  },

  // v46.11: a file is removed only when nothing in the campaign still names it. An album
  // photo and its record's portrait can share one file, and replacing the portrait
  // deleted the photo's picture (Alfie Coyne's first photo, found missing).
  stillUsed(path) {
    try { return !!path && typeof state !== 'undefined' && !!state && JSON.stringify(state).includes(path); }
    catch (e) { return true; }
  },

  async flushPendingImageDeletes() {
    if (!cloudReady || !supabaseClient?.storage || !this._pendingImageDeletes.size) return;
    let used = '';
    try { used = JSON.stringify(state); } catch (e) { return; }
    [...this._pendingImageDeletes].forEach(p => { if (used.includes(p)) this._pendingImageDeletes.delete(p); });
    const paths = [...this._pendingImageDeletes];
    if (!paths.length) return;
    const bucket = supabaseClient.storage.from(CLOUD_IMAGE_BUCKET);
    for (let i = 0; i < paths.length; i += 100) {
      const chunk = paths.slice(i, i + 100);
      try {
        const { error } = await bucket.remove(chunk);
        if (error) throw error;
        chunk.forEach(path => this._pendingImageDeletes.delete(path));
      } catch (e) {
        console.warn('Batch image cleanup skipped; it will retry after the next save:', e);
      }
    }
  },

  init() {
    const url = state.settings.cloudUrl?.trim();
    const key = state.settings.cloudKey?.trim();

    cloudReady = false;
    supabaseClient = null;

    if (pollHandle) clearInterval(pollHandle);
    pollHandle = null;

    if (realtimeChannel && typeof realtimeChannel.unsubscribe === 'function') {
      realtimeChannel.unsubscribe();
    }
    realtimeChannel = null;

    if (url && key && window.supabase) {
      // v49.0: one signed-in client for the whole app (04b).
      supabaseClient = PartyLock.on() ? PartyLock.client() : window.supabase.createClient(url, key);
      cloudReady = !!supabaseClient;
      App.updateSyncPill('cloud', 'Cloud');
      PartyLock.on() ? PartyLock.prepare().then(() => Cloud.subscribeRealtime()) : Cloud.subscribeRealtime();
      Cloud.bindLifecycleSync();

      // Realtime is the primary path. Polling remains as a quiet fallback in case
      // Realtime is not enabled for the table in Supabase. Hidden/offline tabs
      // skip polls and perform one check when they become active again.
      pollHandle = setInterval(() => {
        if (document.hidden || navigator.onLine === false) return;
        Store.checkCloudUpdate({ source:'poll' });
      }, 30000);
    } else {
      App.updateSyncPill('', 'Local');
    }
  },

  bindLifecycleSync() {
    if (this._lifecycleBound) return;
    this._lifecycleBound = true;
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && navigator.onLine !== false && cloudReady && state.settings.autoPull) {
        Store.checkCloudUpdate({ source:'resume' });
      }
    });
  },

  subscribeRealtime() {
    if (!cloudReady || !supabaseClient?.channel) return;

    try {
      realtimeChannel = supabaseClient
        .channel(Campaign.realtimeChannel())
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'shackles_campaign_state',
          filter: `id=eq.${Campaign.rowId()}`
        }, payload => Cloud.handleRemoteChange(payload))
        .subscribe(status => {
          if (status === 'SUBSCRIBED') App.updateSyncPill('cloud', 'Cloud live');
        });
    } catch (err) {
      console.warn('Realtime subscription failed. Polling fallback remains active.', err);
    }
  },

  handleRemoteChange(payload) {
    const row = payload?.new;
    if (!row || !Store.isNewRemote(row)) return;
    // Supabase Realtime already supplied the changed row. Apply that payload
    // directly instead of immediately reading the same row again.
    if (row.data && row.updated_at) {
      if (Store.shouldDeferRemoteApply()) Store.queueRemote(row, 'editing in progress');
      else Store.applyCloudRow(row, { silent:false, source:'realtime' });
      return;
    }
    Store.checkCloudUpdate({ source:'realtime' });
  },

  // --- v35.3 image storage sync -------------------------------------------
  // Photos are kept in full locally (base64, in state.<npcs|ships|pcs|maps>[].imageUrl)
  // for instant, offline-capable viewing and for Export/Import. Only the
  // CLOUD copy is slimmed down: each photo is uploaded once to Supabase
  // Storage, and the campaign row stores just the resulting URL. See
  // Store.cloudPayload / Store.applyCloudRow for the two sides of this.

  publicImageUrl(path) {
    if (!supabaseClient?.storage || !path) return '';
    try {
      const { data } = supabaseClient.storage.from(CLOUD_IMAGE_BUCKET).getPublicUrl(path);
      return data?.publicUrl || '';
    } catch (e) { return ''; }
  },

  // Best-effort removal of a photo from Storage when its record is deleted,
  // or after a replacement has safely saved its new Storage URL.
  async deleteImage(path) {
    if (!cloudReady || !supabaseClient?.storage || !path) return false;
    if (this.stillUsed(path)) return false;
    try {
      const { error } = await supabaseClient.storage.from(CLOUD_IMAGE_BUCKET).remove([path]);
      if (error) throw error;
      return true;
    } catch (e) {
      console.warn(`Storage cleanup skipped for ${path}:`, e);
      return false;
    }
  },

  // v35.6: HD maps. Uploads the ORIGINAL file exactly as picked — no canvas
  // resize, no re-encode, no quality drop — straight to Storage. Used for
  // maps where full detail matters more than compression (e.g. a
  // hand-drawn campaign map you want to zoom deep into). Throws on failure
  // so the caller (Actions.uploadHDMap) can show a real error instead of
  // silently leaving the map on its old image. Path includes a version tag
  // so cache-busting works the same way as compressed uploads (see below).
  async uploadRawImage(file, kind, id, version) {
    if (!cloudReady || !supabaseClient?.storage) throw new Error('Cloud is not connected');
    // v49.3: a picture only, and named for what it is, not for what the file was called.
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' }[file.type];
    if (!ext) throw new Error('That file isn’t a picture the app can use. Choose a JPG, PNG or WebP.');
    const path = Campaign.storagePath(kind, `${id}-hd-${version}.${ext}`);
    const { error } = await supabaseClient.storage
      .from(CLOUD_IMAGE_BUCKET)
      .upload(path, file, { contentType: file.type, upsert: true, cacheControl: '31536000' });
    if (error) throw error;
    return path;
  },

  // Uploads one record's photo from the LOCAL IndexedDB cache (not from
  // rec.imageUrl — that's just a link, never the pixel data; see
  // 03b-image-cache.js) if it's new or has changed since it was last
  // uploaded. Never throws — on any failure the record just keeps its
  // previous imagePath/imageUrl, so nothing is ever lost, it just stays
  // pending until the next attempt.
  //
  // NPC, ship, PC, and map paths stay deterministic at
  // <campaign>/<kind>/<id>.webp. Roster portraits use a content-addressed
  // path and retain the actual PNG/JPEG/WebP extension when the original file
  // is preserved. A replacement uploads first, saves the new URL to the
  // campaign row, and only then removes the exact old object. This avoids
  // stale browser caches and guarantees replaced character art does not
  // accumulate in Storage. The upload always happens before cleanup is queued.
  // v41.89: the Supabase client is module-scoped, so anything outside this file
  // that needs to put a blob in storage goes through these two.
  isReady() { return !!(cloudReady && supabaseClient && supabaseClient.storage); },
  async uploadBlob(path, blob, contentType = 'image/webp') {
    if (!Cloud.isReady()) return false;
    const { error } = await supabaseClient.storage
      .from(CLOUD_IMAGE_BUCKET)
      .upload(path, blob, { contentType, upsert: true, cacheControl: '31536000' });
    if (error) throw error;
    return true;
  },

  async uploadImageIfNeeded(rec, kind) {
    if (!cloudReady || !supabaseClient?.storage) return false;
    const key = ImageCache.cacheKey(kind, rec.id);
    const cachedHash = ImageCache._hashes.get(key) || '';
    if (rec.imagePath && cachedHash && rec.imageUploadedFrom === cachedHash) return true;
    const blob = await ImageCache.getBlob(key);
    if (!blob) return !!rec.imagePath; // nothing pending locally; already fine if it has a path, otherwise nothing to do

    const hash = cachedHash || await ImageCache.hashBlob(blob);
    if (rec.imagePath && rec.imageUploadedFrom === hash) return true; // unchanged, already up to date

    try {
      const mime = String(blob.type || 'image/webp').toLowerCase();
      const ext = mime === 'image/png' ? 'png'
        : mime === 'image/jpeg' ? 'jpg'
        : 'webp';
      const path = ['loot','playerItems'].includes(kind) ? Campaign.storagePath(kind, `${rec.id}-${hash}.webp`) : kind === 'roster'
        ? Campaign.storagePath('roster', `${rec.id}-${hash}.${ext}`)
        : kind === 'placeGallery'
          ? Campaign.storagePath('place-gallery', `${rec.id}.webp`)
          : kind === 'mapLevels'
            ? Campaign.storagePath('map-levels', `${rec.id}.webp`)
        : kind === 'handouts'
            ? Campaign.storagePath('handouts', `${rec.id}.webp`)
            : Campaign.storagePath(kind, `${rec.id}.webp`);
      const contentType = kind === 'roster' ? mime : 'image/webp';
      const { error } = await supabaseClient.storage
        .from(CLOUD_IMAGE_BUCKET)
        .upload(path, blob, { contentType, upsert: true, cacheControl: '31536000' });
      if (error) throw error;
      const oldPath = rec.imagePath;
      rec.imagePath = path;
      rec.imageUploadedFrom = hash;
      rec.imageUrl = `${Cloud.publicImageUrl(path)}?v=${hash}`;
      if (oldPath && oldPath !== path) {
        if (kind === 'roster') Cloud.queueImageDelete(oldPath);
        else if (!['loot','playerItems'].includes(kind)) Cloud.deleteImage(oldPath);
      }
      return true;
    } catch (e) {
      console.warn(`Photo upload skipped for ${kind}/${rec?.id}:`, e);
      return false;
    }
  },

  async uploadShipFlagIfNeeded(ship) {
    if (!cloudReady || !supabaseClient?.storage || !ship?.id) return false;
    const key = ImageCache.cacheKey('shipFlags', ship.id);
    const desiredPrefix = `${Campaign.storageFolder('flags')}/`;
    const currentPath = String(ship.flagImagePath || '').replace(/^\/+/, '');
    const cachedHash = ImageCache._hashes.get(key) || '';
    if (currentPath.startsWith(desiredPrefix) && cachedHash && ship.flagImageUploadedFrom === cachedHash) return true;
    let blob = await ImageCache.getBlob(key);

    // v39.17: earlier ship flags were stored beside ship portraits under
    // the campaign's ships/ folder. When the local cache is missing, fetch the
    // currently referenced flag so the next image sync can copy it into the
    // dedicated flags folder without asking the user to upload the artwork again.
    if (!blob && currentPath && !currentPath.startsWith(desiredPrefix)) {
      try {
        const sourceUrl = ship.flagImageUrl || Cloud.publicImageUrl(currentPath);
        const response = await fetch(sourceUrl);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        blob = await response.blob();
        const fetchedHash = ship.flagImageUploadedFrom || await ImageCache.hashBlob(blob);
        await ImageCache.set(key, blob, fetchedHash);
      } catch (e) {
        console.warn(`Could not stage legacy ship flag ${currentPath} for folder migration:`, e);
      }
    }

    if (!blob) return !!ship.flagImagePath;

    const hash = cachedHash || await ImageCache.hashBlob(blob);
    if (currentPath.startsWith(desiredPrefix) && ship.flagImageUploadedFrom === hash) return true;

    try {
      const path = Campaign.storagePath('flags', `${ship.id}-flag.webp`);
      const { error } = await supabaseClient.storage
        .from(CLOUD_IMAGE_BUCKET)
        .upload(path, blob, { contentType: 'image/webp', upsert: true, cacheControl: '31536000' });
      if (error) throw error;
      const oldPath = ship.flagImagePath;
      ship.flagImagePath = path;
      ship.flagImageUploadedFrom = hash;
      ship.flagImageUrl = `${Cloud.publicImageUrl(path)}?v=${hash}`;
      if (oldPath && oldPath !== path) Cloud.queueImageDelete(oldPath);
      return true;
    } catch (e) {
      console.warn(`Ship flag upload skipped for ${ship?.id}:`, e);
      return false;
    }
  },

  async syncImagesToStorage() {
    if (!cloudReady || !supabaseClient?.storage) return;
    const tasks = [];
    const queueImage = (rec, kind) => {
      if (!rec?.id) return;
      const hash = ImageCache._hashes.get(ImageCache.cacheKey(kind, rec.id)) || '';
      if (hash && (!rec.imagePath || rec.imageUploadedFrom !== hash)) {
        tasks.push(() => Cloud.uploadImageIfNeeded(rec, kind));
      }
    };
    ['npcs', 'ships', 'pcs', 'maps', 'locations', 'loot', 'playerItems'].forEach(kind => {
      (kind==='npcs'?(state.npcs||[]).flatMap(n=>CharacterPhotos.photos(n)):(state[kind]||[])).forEach(rec => queueImage(rec, kind));
    });
    (state.roster || []).forEach(r => App.rosterPhotos(r).forEach(photo => queueImage(photo, 'roster')));
    (state.locations || []).forEach(loc => (loc.gallery || []).forEach(photo => queueImage(photo, 'placeGallery')));
    // v41.44: extra chart levels. The base level is the map record itself and
    // is already covered by the 'maps' pass above.
    (state.maps || []).forEach(m => (m.levels || []).forEach(level => {
      if (level && String(level.id) !== String(m.id)) queueImage(level, 'mapLevels');
    }));
    (state.handouts || []).forEach(h => queueImage(h, 'handouts'));
    (state.fittings || []).forEach(f => queueImage(f, 'fittings'));   // v46.21: modification pictures
    (state.orgs || []).forEach(o => queueImage(o, 'orgs'));   // v41.79
    // v43.2: a god with an album uploads each picture; a god from before has
    // one image on the record itself (photos() would hand back a throwaway).
    (state.gods || []).forEach(g => (Array.isArray(g.photos) && g.photos.length ? g.photos : [g]).forEach(photo => queueImage(photo, 'gods')));
    (state.ships || []).forEach(ship => {
      const hash = ImageCache._hashes.get(ImageCache.cacheKey('shipFlags', ship.id)) || '';
      const legacyPath = ship.flagImagePath && !String(ship.flagImagePath).startsWith(`${Campaign.storageFolder('flags')}/`);
      if ((hash && (!ship.flagImagePath || ship.flagImageUploadedFrom !== hash)) || legacyPath) {
        tasks.push(() => Cloud.uploadShipFlagIfNeeded(ship));
      }
    });
    await Cloud.runLimited(tasks, 4);
    (state.npcs || []).forEach(n=>CharacterPhotos.sync(n));
    (state.roster || []).forEach(r => App.syncRosterLegacyPhoto(r));
  },

  // Fetches any photo this browser doesn't already have a matching (by
  // content hash) local copy of, and caches it in IndexedDB — so it's
  // instant and offline-capable from here on, with no further network cost
  // until that specific photo changes again. Runs in the background: doesn't
  // block rendering, doesn't touch undo history, doesn't trigger a save.
  // (No more "skip HD" special-case — IndexedDB has plenty of room, unlike
  // the old localStorage-based cache this replaced.)
  async hydrateImages() {
    if (typeof state === 'undefined') return;
    const targets = [];
    ['npcs', 'ships', 'pcs', 'maps', 'locations', 'loot', 'playerItems'].forEach(kind => {
      (kind==='npcs'?(state.npcs||[]).flatMap(n=>CharacterPhotos.photos(n)):(state[kind]||[])).forEach(rec => {
        const isUrl = /^https?:\/\//i.test(rec.imageUrl || '');
        if (!isUrl) return;
        const key = ImageCache.cacheKey(kind, rec.id);
        if (ImageCache._hashes.get(key) === rec.imageUploadedFrom) return; // already cached, unchanged
        targets.push({ kind, id: rec.id, url: rec.imageUrl, hash: rec.imageUploadedFrom });
      });
    });
    (state.roster || []).forEach(r => App.rosterPhotos(r).forEach(photo => {
      if (!/^https?:\/\//i.test(photo.imageUrl || '')) return;
      const key = ImageCache.cacheKey('roster', photo.id);
      if (ImageCache._hashes.get(key) === photo.imageUploadedFrom) return;
      targets.push({ kind:'roster', id:photo.id, url:photo.imageUrl, hash:photo.imageUploadedFrom });
    }));
    (state.ships || []).forEach(ship => {
      if (!/^https?:\/\//i.test(ship.flagImageUrl || '')) return;
      const key = ImageCache.cacheKey('shipFlags', ship.id);
      if (ImageCache._hashes.get(key) === ship.flagImageUploadedFrom) return;
      targets.push({ kind: 'shipFlags', id: ship.id, url: ship.flagImageUrl, hash: ship.flagImageUploadedFrom });
    });
    (state.locations || []).forEach(loc => (loc.gallery || []).forEach(photo => {
      if (!/^https?:\/\//i.test(photo.imageUrl || '')) return;
      const key = ImageCache.cacheKey('placeGallery', photo.id);
      if (ImageCache._hashes.get(key) === photo.imageUploadedFrom) return;
      targets.push({ kind: 'placeGallery', id: photo.id, url: photo.imageUrl, hash: photo.imageUploadedFrom });
    }));
    (state.maps || []).forEach(m => (m.levels || []).forEach(level => {
      if (!level || String(level.id) === String(m.id)) return; // base level = the map's own image
      if (!/^https?:\/\//i.test(level.imageUrl || '')) return;
      const key = ImageCache.cacheKey('mapLevels', level.id);
      if (ImageCache._hashes.get(key) === level.imageUploadedFrom) return;
      targets.push({ kind: 'mapLevels', id: level.id, url: level.imageUrl, hash: level.imageUploadedFrom });
    }));
    (state.handouts || []).forEach(h => {
      if (!/^https?:\/\//i.test(h.imageUrl || '')) return;
      const key = ImageCache.cacheKey('handouts', h.id);
      if (ImageCache._hashes.get(key) === h.imageUploadedFrom) return;
      targets.push({ kind: 'handouts', id: h.id, url: h.imageUrl, hash: h.imageUploadedFrom });
    });
    (state.fittings || []).forEach(h => {   // v46.21: modification pictures
      if (!/^https?:\/\//i.test(h.imageUrl || '')) return;
      const key = ImageCache.cacheKey('fittings', h.id);
      if (ImageCache._hashes.get(key) === h.imageUploadedFrom) return;
      targets.push({ kind: 'fittings', id: h.id, url: h.imageUrl, hash: h.imageUploadedFrom });
    });
    if (!targets.length) return;
    // v49.6: charts are the heaviest, and only a chart needs them, so a new device fetches faces first.
    const chart = t => t.kind === 'maps' || t.kind === 'mapLevels';
    targets.sort((a, b) => chart(a) - chart(b));

    let rendered = false;
    await Cloud.runLimited(targets.map(t => async () => {
      try {
        const response = await fetch(t.url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        await ImageCache.set(ImageCache.cacheKey(t.kind, t.id), blob, t.hash);
        rendered = true;
      } catch (e) {
        console.warn(`Photo caching skipped for ${t.kind}/${t.id}:`, e);
      }
    }), 4);

    // Photos are resolved at render time (see ImageCache.resolve), so a
    // re-render is all that's needed to pick up newly-cached ones — no
    // change to `state` and no local/cloud save involved.
    if (rendered) Render.all();
  },

  // --- Manual migration controls (Settings → dev mode) --------------------
  // Normally photos migrate to Storage on their own the next time a record
  // is edited. These let you force it right now, section by section, so you
  // can confirm everything's on the new (lighter) system without waiting.

  // How many records in each category have a photo, and how many of those
  // are already uploaded to Storage and up to date.
  migrationStatus() {
    const stat = kind => {
      const arr = kind==='npcs'?(state.npcs||[]).flatMap(n=>CharacterPhotos.photos(n)):state[kind] || [];
      const withPhoto = arr.filter(r => (r.imageUrl || '').trim() || ImageCache._urls.has(ImageCache.cacheKey(kind, r.id)));
      const synced = withPhoto.filter(r => r.imagePath);
      const hd = withPhoto.filter(r => r.hd).length;
      return { total: withPhoto.length, synced: synced.length, hd };
    };
    const shipMain = stat('ships');
    const shipFlags = (state.ships || []).filter(ship => (ship.flagImageUrl || '').trim() || ImageCache._urls.has(ImageCache.cacheKey('shipFlags', ship.id)));
    const ships = {
      total: shipMain.total + shipFlags.length,
      synced: shipMain.synced + shipFlags.filter(ship => ship.flagImagePath).length,
      hd: 0
    };
    return { npcs: stat('npcs'), ships, pcs: stat('pcs'), maps: stat('maps') };
  },

  // Uploads every not-yet-synced photo in one category, then does a normal
  // cloud save so the row picks up the new links. Safe to run repeatedly —
  // already-synced photos are skipped (see uploadImageIfNeeded).
  async migrateCategory(kind, label) {
    if (!cloudReady) { App.toast('Cloud is not connected — nothing to migrate.'); return; }
    App.toast(`Uploading ${label} photos to cloud storage…`);
    const records=kind==='npcs'?(state.npcs||[]).flatMap(n=>CharacterPhotos.photos(n)):(state[kind]||[]);
    const tasks = records.map(rec => () => Cloud.uploadImageIfNeeded(rec, kind));
    if (kind === 'ships') (state.ships || []).forEach(ship => tasks.push(() => Cloud.uploadShipFlagIfNeeded(ship)));
    await Cloud.runLimited(tasks, 4);
    Store.saveLocal();
    const saved = await Store.saveCloud({ changeSummary: `Migrated ${label} photos to cloud storage` });
    App.toast(saved
      ? `${label} photos are up to date in cloud storage.`
      : `${label} photos uploaded, but the cloud save was blocked. Pull Latest, then try again.`);
    Render.all();
  },

  async migrateAllPhotos() {
    if (!cloudReady) { App.toast('Cloud is not connected — nothing to migrate.'); return; }
    App.toast('Uploading all photos to cloud storage…');
    await Cloud.syncImagesToStorage();
    Store.saveLocal();
    const saved = await Store.saveCloud({ changeSummary: 'Migrated all photos to cloud storage' });
    App.toast(saved
      ? 'All photos are up to date in cloud storage.'
      : 'Photos uploaded, but the cloud save was blocked. Pull Latest, then try again.');
    Render.all();
  },

  // --- Consolidate legacy root photo folders (Settings → dev mode) -------
  // Current uploads belong under the campaign namespace:
  //   <campaign>/npcs, <campaign>/ships, <campaign>/flags, <campaign>/maps, <campaign>/pcs, <campaign>/roster
  // Early builds of The Eternal also wrote directly to bucket-root folders
  // such as npcs/ and maps/. This migration moves only the active image for a
  // live record; unreferenced legacy files are removed rather than copied, so
  // old duplicate clutter is not simply relocated into the current folders.
  // v41.3: bucket-root folders only ever existed for the original campaign,
  // so a campaign created later has nothing to consolidate and gets an empty
  // list rather than being pointed at another campaign's root files.
  legacyFolderMigrations() {
    if (!Campaign.isLegacy()) return [];
    return [
      { kind: 'npcs', legacy: 'npcs', current: Campaign.storageFolder('npcs'), label: 'NPC' },
      { kind: 'maps', legacy: 'maps', current: Campaign.storageFolder('maps'), label: 'Map' }
    ];
  },


  // Supabase Dashboard uses project-admin access, while this browser app uses
  // the public/anon key. A public bucket makes object URLs readable, but it
  // does not automatically make Storage rows listable or deletable. These
  // temporary policies let the developer migration see and remove only the
  // obsolete root-level npcs/ and maps/ folders. They should be removed once
  // the one-time migration has completed.
  legacyPolicySql() {
    return `-- TEMPORARY access for the in-app legacy photo migration.
-- Run in Supabase Dashboard > SQL Editor, then return to the app and scan again.

drop policy if exists "temp shackles legacy photos select" on storage.objects;
create policy "temp shackles legacy photos select"
on storage.objects for select
to anon, authenticated
using (
  bucket_id = 'shackles-images'
  and (storage.foldername(name))[1] in ('npcs', 'maps')
);

drop policy if exists "temp shackles legacy photos delete" on storage.objects;
create policy "temp shackles legacy photos delete"
on storage.objects for delete
to anon, authenticated
using (
  bucket_id = 'shackles-images'
  and (storage.foldername(name))[1] in ('npcs', 'maps')
);`;
  },

  legacyPolicyRemovalSql() {
    return `-- Remove the temporary legacy-photo policies after consolidation.
drop policy if exists "temp shackles legacy photos select" on storage.objects;
drop policy if exists "temp shackles legacy photos delete" on storage.objects;`;
  },

  async copyText(text, successMessage = 'Copied to clipboard.') {
    try {
      await navigator.clipboard.writeText(text);
      App.toast(successMessage);
      return true;
    } catch (e) {
      console.warn('Clipboard write failed:', e);
      return false;
    }
  },

  copyLegacyPolicySql() {
    Cloud.copyText(Cloud.legacyPolicySql(), 'Temporary Supabase policy SQL copied.');
  },

  copyLegacyPolicyRemovalSql() {
    Cloud.copyText(Cloud.legacyPolicyRemovalSql(), 'Policy-removal SQL copied.');
  },

  // Lists the bucket root so the app can report which virtual folders are
  // visible to the anon client. An empty result is not proof that Dashboard is
  // empty: Storage RLS can filter rows without returning a request error.
  async listStorageRootEntries() {
    if (!cloudReady || !supabaseClient?.storage) return { names: [], error: 'Cloud unavailable' };
    try {
      const { data, error } = await supabaseClient.storage.from(CLOUD_IMAGE_BUCKET).list('', {
        limit: 1000,
        sortBy: { column: 'name', order: 'asc' }
      });
      if (error) throw error;
      return { names: (data || []).map(item => String(item?.name || '')).filter(Boolean), error: '' };
    } catch (e) {
      console.warn('Could not list Storage bucket root:', e);
      return { names: [], error: e?.message || String(e) };
    }
  },

  sameStorageObject(a, b) {
    return !!(a && b && a.etag && b.etag && a.size && b.size && a.etag === b.etag && a.size === b.size);
  },

  uniqueLegacyTarget(currentPrefix, source, occupied) {
    const name = String(source.path || '').split('/').pop() || 'legacy-image';
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    const fingerprint = String(source.etag || source.size || Date.now()).replace(/[^a-z0-9]/gi, '').slice(0, 12) || 'legacy';
    let candidate = `${currentPrefix}/${name}`;
    if (!occupied.has(candidate)) return candidate;
    candidate = `${currentPrefix}/${stem}-legacy-${fingerprint}${ext}`;
    let n = 2;
    while (occupied.has(candidate)) candidate = `${currentPrefix}/${stem}-legacy-${fingerprint}-${n++}${ext}`;
    return candidate;
  },

  async scanLegacyFolderMigration() {
    const plans = [];
    const failedFolders = [];
    const root = await Cloud.listStorageRootEntries();
    const rootNames = new Set(root.names);
    const folderStatus = [];

    for (const cfg of Cloud.legacyFolderMigrations()) {
      Cloud._cullListErrors = [];
      const legacyFiles = await Cloud.listStorageFolder(cfg.legacy);
      const currentFiles = await Cloud.listStorageFolder(cfg.current);
      failedFolders.push(...(Cloud._cullListErrors || []));

      folderStatus.push({
        label: cfg.label,
        legacy: cfg.legacy,
        current: cfg.current,
        legacyCount: legacyFiles.length,
        currentCount: currentFiles.length,
        rootEntryVisible: rootNames.has(cfg.legacy)
      });

      const occupied = new Set(currentFiles.map(file => file.path));

      for (const source of legacyFiles) {
        const refs = [];
        for (const rec of (cfg.kind==='npcs'?(state.npcs||[]).flatMap(n=>CharacterPhotos.photos(n)):(state[cfg.kind]||[]))) {
          const imagePath = String(rec.imagePath || '').replace(/^\/+/, '');
          const urlPath = Cloud.storagePathFromUrl(rec.imageUrl).replace(/^\/+/, '');
          if (imagePath === source.path || urlPath === source.path) refs.push(rec);
        }

        // Prefer an already-existing exact copy in the correct campaign folder.
        const exactCurrent = currentFiles.find(file => Cloud.sameStorageObject(source, file));
        let target = exactCurrent?.path || '';
        let copyRequired = false;

        if (refs.length && !target) {
          target = Cloud.uniqueLegacyTarget(cfg.current, source, occupied);
          occupied.add(target);
          copyRequired = true;
        }

        plans.push({
          kind: cfg.kind,
          label: cfg.label,
          source,
          target,
          copyRequired,
          recordIds: refs.map(rec => rec.id),
          recordNames: refs.map(rec => rec.name || rec.title || rec.id),
          reason: refs.length
            ? (copyRequired ? 'move-active' : 'remove-duplicate')
            : 'remove-unused'
        });
      }
    }

    const noLegacyVisible = plans.length === 0;
    const legacyFoldersVisibleAtRoot = folderStatus.some(status => status.rootEntryVisible);
    return {
      plans,
      failedFolders: [...new Set(failedFolders)],
      folderStatus,
      rootEntries: root.names,
      rootListError: root.error,
      noLegacyVisible,
      legacyFoldersVisibleAtRoot,
      legacyVisibilityUnconfirmed: noLegacyVisible,
      legacyCount: plans.length,
      copyCount: plans.filter(p => p.copyRequired).length,
      repairCount: plans.reduce((sum, p) => sum + p.recordIds.length, 0),
      removeCount: plans.length,
      removeSize: plans.reduce((sum, p) => sum + Number(p.source.size || 0), 0)
    };
  },

  async copyStorageObject(sourcePath, targetPath) {
    const bucket = supabaseClient.storage.from(CLOUD_IMAGE_BUCKET);
    if (typeof bucket.copy === 'function') {
      const { error } = await bucket.copy(sourcePath, targetPath);
      if (error) throw error;
      return true;
    }

    // Fallback for older Supabase clients without Storage.copy().
    const { data, error: downloadError } = await bucket.download(sourcePath);
    if (downloadError) throw downloadError;
    const { error: uploadError } = await bucket.upload(targetPath, data, {
      contentType: data?.type || 'application/octet-stream',
      upsert: false,
      cacheControl: '31536000'
    });
    if (uploadError) throw uploadError;
    return true;
  },

  applyLegacyMigrationReferences(plans) {
    let changed = 0;
    for (const plan of plans || []) {
      if (!plan.target || !plan.recordIds?.length) continue;
      const publicUrl = Cloud.publicImageUrl(plan.target);
      for (const id of plan.recordIds) {
        const rec = (state[plan.kind] || []).find(row => String(row.id) === String(id));
        if (!rec) continue;
        if (rec.imagePath !== plan.target) {
          rec.imagePath = plan.target;
          changed++;
        }
        if (publicUrl) {
          const nextUrl = rec.imageUploadedFrom ? `${publicUrl}?v=${rec.imageUploadedFrom}` : publicUrl;
          if (rec.imageUrl !== nextUrl) rec.imageUrl = nextUrl;
        }
      }
    }
    return changed;
  },

  async previewLegacyFolderMigration() {
    if (!cloudReady) { App.toast('Cloud is not connected — nothing to consolidate.'); return; }
    App.toast('Checking legacy NPC and map folders…');
    const scan = await Cloud.scanLegacyFolderMigration();
    Cloud._lastLegacyMigration = scan;

    if (scan.failedFolders.length) {
      const body = `<div class="rule-note compact-rule"><b>Migration stopped.</b> The app could not list: ${scan.failedFolders.map(Utils.esc).join(', ')}. No files were changed.</div>`;
      Modal.open('Consolidate Legacy Photo Folders', `<div class="card">${body}</div>`, '<button class="button secondary" onclick="Modal.close()">Close</button>');
      return;
    }

    const rows = scan.plans.length
      ? `<div style="max-height:320px;overflow:auto;border:1px solid var(--line);border-radius:10px">${scan.plans.map(plan => {
          const action = plan.reason === 'move-active'
            ? `Copy to <code>${Utils.esc(plan.target)}</code>, update ${plan.recordIds.length} record(s), then delete the legacy file.`
            : plan.reason === 'remove-duplicate'
              ? `Use existing <code>${Utils.esc(plan.target)}</code>, update ${plan.recordIds.length} record(s), then delete the duplicate.`
              : 'Not referenced by the current campaign; delete instead of moving it.';
          return `<div class="row"><div><div class="row-title"><code>${Utils.esc(plan.source.path)}</code></div><div class="row-sub">${action}</div></div><div class="chip">${Cloud.fmtBytes(plan.source.size)}</div></div>`;
        }).join('')}</div>`
      : `<div class="rule-note compact-rule"><b>No legacy files are visible to this browser.</b> This does not prove the root-level folders are empty. Supabase Dashboard uses project-admin access, while the app uses the public key; Storage policies can hide <code>npcs/</code> and <code>maps/</code> from list operations. Run the temporary policy SQL, then scan again.</div>`;

    const visibilityRows = scan.folderStatus.map(status => `<div class="row"><div><div class="row-title"><code>${Utils.esc(status.legacy)}/</code></div><div class="row-sub">${status.rootEntryVisible ? 'Folder name is visible at bucket root.' : 'Folder name is not visible to the app at bucket root.'}</div></div><div class="chip${status.legacyCount ? ' warn' : ''}">${status.legacyCount} visible</div></div>`).join('');

    const body = `<div class="rule-note compact-rule">Current NPC images belong in <code>${Utils.esc(Campaign.storageFolder('npcs'))}/</code> and current map images belong in <code>${Utils.esc(Campaign.storageFolder('maps'))}/</code>. This command consolidates the old root-level <code>npcs/</code> and <code>maps/</code> folders. Active legacy images are copied or matched to the current folder, campaign references are saved, and only then are the old files removed. Unused legacy files are deleted rather than moved.</div>
      <div class="row"><div><div class="row-title">Legacy files visible to app</div></div><div class="chip">${scan.legacyCount}</div></div>
      <div class="row"><div><div class="row-title">Files requiring a copy</div></div><div class="chip">${scan.copyCount}</div></div>
      <div class="row"><div><div class="row-title">Record references to update</div></div><div class="chip">${scan.repairCount}</div></div>
      <div class="row"><div><div class="row-title">Legacy files removed after success</div></div><div class="chip warn">${scan.removeCount}</div></div>
      ${visibilityRows}${rows}`;
    const footer = `<div class="form-actions">${scan.plans.length
      ? `<button class="button danger" onclick="Cloud.runLegacyFolderMigration()">Consolidate ${scan.plans.length} legacy file(s)</button>`
      : `<button class="button" onclick="Cloud.copyLegacyPolicySql()">Copy temporary Supabase policy SQL</button>`}<button class="button secondary" onclick="Modal.close()">${scan.plans.length ? 'Cancel' : 'Close'}</button></div>`;
    Modal.open('Consolidate Legacy Photo Folders', `<div class="card">${body}</div>`, footer);
  },

  async runLegacyFolderMigration() {
    const scan = Cloud._lastLegacyMigration;
    Modal.close();
    if (!scan?.plans?.length) return;

    const copiedTargets = [];
    try {
      for (const plan of scan.plans.filter(p => p.copyRequired)) {
        App.toast(`Copying ${plan.source.path}…`);
        await Cloud.copyStorageObject(plan.source.path, plan.target);
        copiedTargets.push(plan.target);
      }
    } catch (e) {
      console.error('Legacy photo migration copy failed:', e);
      for (const path of copiedTargets) await Cloud.deleteImage(path);
      App.toast(`Legacy photo migration stopped while copying files: ${e.message || e}. No old files were deleted.`);
      Cloud._lastLegacyMigration = null;
      return;
    }

    const changed = Cloud.applyLegacyMigrationReferences(scan.plans);
    if (changed) {
      Store.saveLocal();
      App.toast(`Saving ${changed} corrected photo reference(s)…`);
      const saved = await Store.saveCloud({
        changeSummary: `Consolidated ${scan.plans.length} legacy cloud photo(s) into campaign folders`,
        skipImageSync: true
      });
      if (!saved) {
        for (const path of copiedTargets) await Cloud.deleteImage(path);
        App.toast('Legacy photo migration stopped because the corrected references could not be saved. No old files were deleted.');
        Cloud._lastLegacyMigration = null;
        return;
      }
    }

    let deleted = 0, failed = 0;
    for (const plan of scan.plans) {
      if (await Cloud.deleteImage(plan.source.path)) deleted++;
      else failed++;
    }
    Cloud._lastLegacyMigration = null;
    Store.saveLocal();
    Render.all();
    App.toast(`Legacy photo folders consolidated: ${deleted} old file(s) removed, ${failed} failed.`);
    if (!failed) {
      const body = `<div class="rule-note compact-rule">Legacy consolidation completed. If you added the temporary Storage policies for this migration, remove them now so the obsolete root folders are no longer exposed to the public client.</div>`;
      const footer = `<div class="form-actions"><button class="button" onclick="Cloud.copyLegacyPolicyRemovalSql()">Copy policy-removal SQL</button><button class="button secondary" onclick="Modal.close()">Close</button></div>`;
      Modal.open('Legacy Photo Migration Complete', `<div class="card">${body}</div>`, footer);
    }
  },

  // --- Cull unused Supabase Storage images (Settings → dev mode) -----------
  // Cleans up orphaned photo files left behind in Storage from older upload
  // schemes and from failed delete-on-remove/delete-on-replace attempts. Two
  // steps by design: scan first, then explicitly confirm the exact candidate
  // list. Both the current <campaign>/... folders and the legacy root-level
  // npcs/, pcs/, maps/, and roster/ folders are scanned. The legacy folders
  // matter because early builds wrote objects such as npcs/grok.jpg and later
  // builds created a second, content-tagged object beside them.
  // v41.3: only the original campaign has bucket-root legacy folders, and a
  // cull must never propose deleting files belonging to another campaign.
  LEGACY_ROOT_FOLDERS: ['npcs', 'pcs', 'maps', 'roster'],
  cullFolders() {
    return Campaign.currentStorageFolders()
      .concat(Campaign.isLegacy() ? Cloud.LEGACY_ROOT_FOLDERS : []);
  },

  // Extracts an object path from a Supabase public/signed/render URL. This is
  // a safety fallback for older campaign rows that kept imageUrl but did not
  // persist imagePath. A live image must never be treated as an orphan merely
  // because it came from an older save format.
  storagePathFromUrl(url) {
    const raw = String(url || '').trim();
    if (!raw) return '';
    try {
      const pathname = new URL(raw, location?.href || undefined).pathname;
      const markers = [
        `/storage/v1/object/public/${CLOUD_IMAGE_BUCKET}/`,
        `/storage/v1/object/sign/${CLOUD_IMAGE_BUCKET}/`,
        `/storage/v1/render/image/public/${CLOUD_IMAGE_BUCKET}/`,
        `/storage/v1/render/image/authenticated/${CLOUD_IMAGE_BUCKET}/`
      ];
      for (const marker of markers) {
        const at = pathname.indexOf(marker);
        if (at >= 0) return decodeURIComponent(pathname.slice(at + marker.length));
      }
    } catch (e) { /* malformed/non-URL image values are ignored */ }
    return '';
  },

  // Lists every object directly inside a Storage folder (our photo folders
  // are flat). Returns [] on failure and records the failed prefix so the scan
  // modal can say that its result was partial instead of silently claiming the
  // bucket is clean.
  async listStorageFolder(prefix) {
    if (!cloudReady || !supabaseClient?.storage) return [];
    try {
      const { data, error } = await supabaseClient.storage.from(CLOUD_IMAGE_BUCKET).list(prefix, { limit: 1000 });
      if (error) throw error;
      return (data || [])
        .filter(f => f?.name && !f.name.endsWith('/'))
        .map(f => ({
          path: `${prefix}/${f.name}`,
          size: Number(f.metadata?.size || 0),
          etag: String(f.metadata?.eTag || f.metadata?.etag || '').replaceAll('"', ''),
          updatedAt: f.updated_at || f.updatedAt || ''
        }));
    } catch (e) {
      console.warn(`Cull scan: could not list ${prefix}:`, e);
      this._cullListErrors = this._cullListErrors || [];
      this._cullListErrors.push(prefix);
      return [];
    }
  },

  // Scan-only: compares actual Storage objects with the one active path for
  // each live record. imagePath is authoritative whenever that object exists.
  // imageUrl is only a fallback for older rows that have no valid imagePath.
  //
  // This distinction matters because some old saves retained BOTH fields while
  // they pointed at two copies of the same image (for example npcs/grok.jpg and
  // npcs/grok-<hash>.jpg). Treating both fields as live references made every
  // duplicate look legitimate, which is why v39.7 could report 0 candidates.
  async cullScan() {
    this._cullListErrors = [];
    const found = [];
    const folderCounts = {};
    for (const folder of Cloud.cullFolders()) {
      const files = await Cloud.listStorageFolder(folder);
      folderCounts[folder] = files.length;
      found.push(...files);
    }
    const root = await Cloud.listStorageRootEntries();
    const legacyFolders = Campaign.isLegacy() ? Cloud.LEGACY_ROOT_FOLDERS : [];
    const legacyVisibleCount = legacyFolders.reduce((sum, folder) => sum + Number(folderCounts[folder] || 0), 0);
    const currentPrefix = `${Campaign.slug}/`;
    const currentVisibleCount = Object.entries(folderCounts)
      .filter(([folder]) => folder.startsWith(currentPrefix))
      .reduce((sum, [, count]) => sum + Number(count || 0), 0);

    const foundPaths = new Set(found.map(f => f.path));
    const referenced = new Set();
    const referenceRepairs = [];

    const inspectReference = (kind, rec, pathField, urlField, hashField, label = '') => {
      const imagePath = String(rec[pathField] || '').replace(/^\/+/, '');
      const urlPath = Cloud.storagePathFromUrl(rec[urlField]).replace(/^\/+/, '');
      const imagePathExists = !!imagePath && foundPaths.has(imagePath);
      const urlPathExists = !!urlPath && foundPaths.has(urlPath);
      const keepPath = imagePathExists ? imagePath : urlPathExists ? urlPath : (imagePath || urlPath);
      if (keepPath) referenced.add(keepPath);

      if (imagePathExists && urlPath && urlPath !== imagePath) {
        referenceRepairs.push({
          kind, id: rec.id, name: `${rec.name || rec.title || rec.id}${label}`,
          keepPath: imagePath, stalePath: urlPath,
          repair: urlField, hashField
        });
      } else if (!imagePathExists && urlPathExists && imagePath !== urlPath) {
        referenceRepairs.push({
          kind, id: rec.id, name: `${rec.name || rec.title || rec.id}${label}`,
          keepPath: urlPath, stalePath: imagePath,
          repair: pathField, hashField
        });
      }
    };

    ['npcs', 'ships', 'pcs', 'maps', 'locations', 'loot', 'playerItems'].forEach(kind => {
      (kind==='npcs'?(state.npcs||[]).flatMap(n=>CharacterPhotos.photos(n)):(state[kind]||[])).forEach(rec => {
        inspectReference(kind, rec, 'imagePath', 'imageUrl', 'imageUploadedFrom');
        if (kind === 'ships') inspectReference(kind, rec, 'flagImagePath', 'flagImageUrl', 'flagImageUploadedFrom', ' flag');
      });
    });
    (state.roster || []).forEach(r => App.rosterPhotos(r).forEach((photo, index) =>
      inspectReference('roster', photo, 'imagePath', 'imageUrl', 'imageUploadedFrom', ` (${r.name || 'profile'} photo ${index + 1})`)
    ));
    (state.locations || []).forEach(loc => (loc.gallery || []).forEach(photo =>
      inspectReference('placeGallery', photo, 'imagePath', 'imageUrl', 'imageUploadedFrom', ` (${loc.name || 'place'})`)
    ));
    // v41.44: without this, every extra chart level would look like an orphan
    // and the cull tool would offer to delete live floor plans.
    (state.maps || []).forEach(m => (m.levels || []).forEach(level => {
      if (!level || String(level.id) === String(m.id)) return;
      inspectReference('mapLevels', level, 'imagePath', 'imageUrl', 'imageUploadedFrom', ` (${m.name || 'chart'} · ${level.name || 'level'})`);
    }));
    (state.handouts || []).forEach(h =>
      inspectReference('handouts', h, 'imagePath', 'imageUrl', 'imageUploadedFrom', ` (${h.name || 'handout'})`));
    (state.fittings || []).forEach(f =>
      inspectReference('fittings', f, 'imagePath', 'imageUrl', 'imageUploadedFrom', ` (${f.name || 'modification'})`));

    const referencedFound = new Set([...referenced].filter(path => foundPaths.has(path)));
    const orphans = found.filter(f => !referenced.has(f.path));
    const orphanSize = orphans.reduce((sum, f) => sum + (f.size || 0), 0);

    const byFingerprint = new Map();
    found.forEach(file => {
      if (!file.etag || !file.size) return;
      const key = `${file.etag}:${file.size}`;
      if (!byFingerprint.has(key)) byFingerprint.set(key, []);
      byFingerprint.get(key).push(file);
    });
    const duplicateGroups = [...byFingerprint.values()].filter(group => group.length > 1);

    return {
      total: found.length,
      currentVisibleCount,
      legacyVisibleCount,
      folderCounts,
      rootEntries: root.names,
      rootListError: root.error,
      legacyVisibilityUnconfirmed: legacyVisibleCount === 0,
      referencedCount: referencedFound.size,
      referencedPaths: referenced,
      referenceRepairs,
      orphans,
      orphanSize,
      duplicateGroups,
      failedFolders: [...this._cullListErrors]
    };
  },

  // Applies only the exact reference fixes identified by the preceding scan.
  // Returns the number of records changed. The caller must save successfully
  // before deleting any stale objects.
  applyCullReferenceRepairs(repairs) {
    let changed = 0;
    for (const repair of repairs || []) {
      const rec = repair.kind === 'handouts'
        ? (state.handouts || []).find(row => String(row.id) === String(repair.id))
        : repair.kind === 'mapLevels'
        ? (state.maps || []).flatMap(m => m.levels || []).find(row => String(row.id) === String(repair.id))
        : repair.kind === 'placeGallery'
        ? (state.locations || []).flatMap(loc => loc.gallery || []).find(row => String(row.id) === String(repair.id))
        : repair.kind === 'npcs'
          ? (state.npcs||[]).flatMap(n=>CharacterPhotos.photos(n)).find(row=>String(row.id)===String(repair.id))
        : repair.kind === 'roster'
          ? (state.roster || []).flatMap(r => r.photos || []).find(row => String(row.id) === String(repair.id))
          : (state[repair.kind] || []).find(row => String(row.id) === String(repair.id));
      if (!rec || !repair.keepPath) continue;

      if (/Path$/.test(repair.repair || '')) {
        if (rec[repair.repair] !== repair.keepPath) {
          rec[repair.repair] = repair.keepPath;
          changed++;
        }
        continue;
      }

      if (/Url$/.test(repair.repair || '')) {
        const publicUrl = Cloud.publicImageUrl(repair.keepPath);
        if (!publicUrl) continue;
        const hash = repair.hashField ? rec[repair.hashField] : '';
        const nextUrl = hash ? `${publicUrl}?v=${hash}` : publicUrl;
        if (rec[repair.repair] !== nextUrl) {
          rec[repair.repair] = nextUrl;
          changed++;
        }
      }
    }
    return changed;
  },

  // Deletes exactly the orphan list a prior cullScan() produced. It never
  // re-scans or derives a broader list between confirmation and deletion.
  async cullDeleteOrphans(orphans) {
    let deleted = 0, failed = 0;
    const rows = Array.from(orphans || []);
    const bucket = supabaseClient.storage.from(CLOUD_IMAGE_BUCKET);
    for (let i = 0; i < rows.length; i += 100) {
      const chunk = rows.slice(i, i + 100);
      try {
        const { error } = await bucket.remove(chunk.map(f => f.path));
        if (error) throw error;
        deleted += chunk.length;
      } catch (e) {
        console.warn('Cull: batch delete failed:', e);
        failed += chunk.length;
      }
    }
    return { deleted, failed };
  },

  fmtBytes(bytes) {
    if (!bytes) return '0 KB';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  },

  // Entry point for the developer scan. Upload buttons report migration
  // status only; this performs the separate bucket inventory needed to find
  // old duplicate/orphan objects.
  async cullUnusedImages() {
    if (!cloudReady) { App.toast('Cloud is not connected — nothing to scan.'); return; }
    App.toast('Scanning current and legacy Supabase photo folders…');
    const scan = await Cloud.cullScan();
    Cloud._lastCullScan = scan;

    const partial = scan.failedFolders.length
      ? `<div class="rule-note compact-rule"><b>Partial scan:</b> could not list ${scan.failedFolders.map(Utils.esc).join(', ')}. No files from those folders are included below.</div>`
      : '';
    const legacyVisibilityNote = scan.legacyVisibilityUnconfirmed
      ? `<div class="rule-note compact-rule"><b>Legacy folders are not visible to this browser.</b> The totals below cover the current <code>${Utils.esc(Campaign.slug)}/…</code> folders, but they cannot prove the root-level <code>npcs/</code>, <code>maps/</code>, <code>pcs/</code>, or <code>roster/</code> folders are empty. Use <b>Consolidate legacy photo folders</b> to copy the temporary Supabase policy SQL, then scan again.</div>`
      : '';
    const duplicateNote = scan.duplicateGroups.length
      ? `<div class="row"><div><div class="row-title">Exact duplicate sets detected</div><div class="row-sub">Based on matching Storage ETags and file sizes. Only unreferenced files are offered for deletion.</div></div><div class="chip warn">${scan.duplicateGroups.length}</div></div>`
      : '';
    const repairNote = scan.referenceRepairs.length
      ? `<div class="row"><div><div class="row-title">Stale record references to repair</div><div class="row-sub">These records contain an imagePath and imageUrl that point at different objects. The kept path will be saved before the other file is deleted.</div></div><div class="chip warn">${scan.referenceRepairs.length}</div></div>`
      : '';
    const candidates = scan.orphans.length
      ? `<div class="rule-note compact-rule"><b>Files proposed for deletion</b></div>
         <div style="max-height:280px;overflow:auto;border:1px solid var(--line);border-radius:10px">${scan.orphans
           .slice().sort((a, b) => a.path.localeCompare(b.path))
           .map(file => `<div class="row"><div><div class="row-title"><code>${Utils.esc(file.path)}</code></div></div><div class="chip">${Cloud.fmtBytes(file.size)}</div></div>`)
           .join('')}</div>`
      : `<div class="rule-note compact-rule">No unreferenced files were found in the current or legacy photo folders.</div>`;

    const body = `<div class="rule-note compact-rule">Scans current folders under <code>${Utils.esc(Campaign.slug)}/</code> and any legacy root folders that the browser is permitted to list. Each image slot keeps one active object; ships may have both a ship picture and a flag. When a stored path and URL point at different files, the stored path is kept if that object still exists. Nothing is deleted during this scan.</div>
      ${partial}${legacyVisibilityNote}
      <div class="row"><div><div class="row-title">Current-folder files visible</div></div><div class="chip">${scan.currentVisibleCount}</div></div>
      <div class="row"><div><div class="row-title">Legacy-folder files visible</div></div><div class="chip${scan.legacyVisibleCount ? ' warn' : ''}">${scan.legacyVisibleCount}</div></div>
      <div class="row"><div><div class="row-title">Total files found</div></div><div class="chip">${scan.total}</div></div>
      <div class="row"><div><div class="row-title">Referenced by current campaign</div></div><div class="chip ok">${scan.referencedCount}</div></div>
      <div class="row"><div><div class="row-title">Unused candidates</div></div><div class="chip${scan.orphans.length ? ' warn' : ''}">${scan.orphans.length}</div></div>
      <div class="row"><div><div class="row-title">Approx. unused size</div></div><div class="chip">${Cloud.fmtBytes(scan.orphanSize)}</div></div>
      ${repairNote}${duplicateNote}${candidates}`;
    const footer = `<div class="form-actions">${scan.orphans.length
      ? `<button class="button danger" onclick="Cloud.confirmCullDelete()">Repair references &amp; delete ${scan.orphans.length} unused file(s)</button>`
      : ''}<button class="button secondary" onclick="Modal.close()">${scan.orphans.length ? 'Cancel' : 'Close'}</button></div>`;
    Modal.open('Find Unused Cloud Photos', `<div class="card">${body}</div>`, footer);
  },

  async confirmCullDelete() {
    const scan = Cloud._lastCullScan;
    Modal.close();
    if (!scan || !scan.orphans.length) return;

    // A stale imageUrl can still be the URL currently rendered by other
    // devices. Repair and save those rows first; only then remove the old
    // objects. If the cloud save is blocked or fails, no file is deleted.
    const repaired = Cloud.applyCullReferenceRepairs(scan.referenceRepairs);
    if (repaired) {
      Store.saveLocal();
      App.toast(`Saving ${repaired} repaired photo reference(s) before cleanup…`);
      const saved = await Store.saveCloud({ changeSummary: `Repaired ${repaired} stale photo reference(s) before cloud cleanup` });
      if (!saved) {
        Cloud._lastCullScan = null;
        App.toast('Cloud cleanup stopped because the repaired references could not be saved. No files were deleted.');
        return;
      }
    }

    App.toast(`Deleting ${scan.orphans.length} unused cloud file(s)…`);
    const result = await Cloud.cullDeleteOrphans(scan.orphans);
    Cloud._lastCullScan = null;
    App.toast(`Cloud cleanup complete: ${result.deleted} deleted, ${result.failed} failed.`);
  }
};
