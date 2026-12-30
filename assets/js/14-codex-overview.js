/*
  14-codex-overview.js — v39.46 Codex overview & relationship audit

  Adds a unified Codex landing screen, note backreferences, lightweight edit
  timestamps, and DM briefing filters. All indexes are derived from the same
  campaign JSON row; no Supabase schema changes are required.
*/
(() => {
  const TYPE_META = CodexEntries.types;
  const CODEX_COLLECTIONS = Object.entries(TYPE_META).filter(([type])=>type!=='player').map(([type,meta])=>[type,meta.collection]);
  const TYPE_ADD = Object.fromEntries(Object.entries(TYPE_META).filter(([,meta])=>meta.form).map(([type,meta])=>[type,`Forms.${meta.form}()`]));
  const SESSION_KEY = 'shacklesCodexOverviewV1';
  let codexSearch = '';
  let codexResultLimit = 60;
  let codexType = 'all';
  let characterMode = 'active', otherMode = 'all';
  // v44.5: Treasure is its own category (it was Other › Treasure). v46.11: so are Gods and
  // Events (the DM: their own place in the side menu); 'other' stays only as an old name.
  const BROWSE = ['quest','npc','player','ship','location','org','treasure','handout','god','event'];
  const TREASURE = ['loot','playerItem'];
  const browseLabel = type => type==='other'?'Other':type==='treasure'?'Treasure':TYPE_META[type].label;
  const characterStatus = row => row.type==='player' ? (App.rosterIsActive(row.record)?'active':'retired') : (/^retired$/i.test(row.record.outcome||'')?'retired':'fallen');
  const inScope = row => codexType==='all' || (codexType==='player' ? ['player','pc'].includes(row.type) : codexType==='treasure' ? TREASURE.includes(row.type) : codexType==='other' ? ['event','god'].includes(row.type) : row.type===codexType);

  let codexChartKind = 'all';   // v39.53: World/Place sub-filter for the Charts panel
  let codexEventMode = 'upcoming'; // upcoming | completed | all
  let codexTypeRailScroll = 0;     // session-only while the user remains in Codex
  let dmSearch = '';
  let dmMode = 'all';
  let dmHookStatus = 'All';
  let codexThreadLocation = '';
  let codexOverviewScroll = 0;

  try {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || '{}') || {};
    codexSearch = typeof saved.codexSearch === 'string' ? saved.codexSearch : '';
    codexType = BROWSE.includes(saved.codexType) ? saved.codexType : 'all';
    characterMode = ['all','active','retired','fallen'].includes(saved.characterMode)?saved.characterMode:'active';
    otherMode = ['all','loot','playerItem','items','event','god'].includes(saved.otherMode)?(['loot','playerItem'].includes(saved.otherMode)?'items':saved.otherMode):'all';
    if(saved.codexType==='pc'){codexType='player';characterMode='fallen';}
    if(['loot','playerItem','event'].includes(saved.codexType)){codexType='other';otherMode=saved.codexType==='event'?'event':'items';}
    if((codexType==='other'||saved.codexType==='other')&&otherMode==='items'){codexType='treasure';otherMode='all';}
    if(codexType!=='treasure'&&(saved.codexType==='other'||saved.codexType==='event'||saved.codexType==='god'))codexType=saved.codexType==='other'?(otherMode==='god'?'god':'event'):saved.codexType;
    codexChartKind = ['all','world','place'].includes(saved.codexChartKind) ? saved.codexChartKind : 'all';
    codexEventMode = ['upcoming','completed','all'].includes(saved.codexEventMode) ? saved.codexEventMode : 'upcoming';
    dmSearch = typeof saved.dmSearch === 'string' ? saved.dmSearch : '';
    dmMode = ['all','secrets','hooks','connections'].includes(saved.dmMode) ? saved.dmMode : 'all';
    dmHookStatus = ['All','Open','In Progress','Resolved','Archived'].includes(saved.dmHookStatus) ? saved.dmHookStatus : 'All';
    // Story threads are temporary drill-down views. Reopen the Codex on its
    // main Overview after a reload, while preserving normal filters and scroll.
    codexThreadLocation = '';
    codexOverviewScroll = Number.isFinite(Number(saved.codexOverviewScroll)) ? Math.max(0, Number(saved.codexOverviewScroll)) : 0;
  } catch (e) { /* optional session memory */ }
  const saveUi = () => {
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ characterMode, otherMode, codexSearch, codexType, codexChartKind, codexEventMode, dmSearch, dmMode, dmHookStatus, codexThreadLocation, codexOverviewScroll })); }
    catch (e) { /* optional session memory */ }
  };

  const visible = record => !record?.secret || Utils.canViewSecret(record);
  const cleanText = value => String(value || '').replace(/\s+/g, ' ').trim();
  const searchKey = value => Utils.codexMentionKey(value).replace(/\s+/g, ' ').trim();
  const timestamp = value => {
    const time = Date.parse(value || '');
    return Number.isFinite(time) ? time : 0;
  };
  const formatEdited = value => {
    const time = timestamp(value);
    if (!time) return '';
    const days = Math.floor(Math.max(0, Date.now() - time) / 86400000);
    if (days === 0) return 'edited today';
    if (days === 1) return 'edited yesterday';
    if (days < 14) return `edited ${days}d ago`;
    try { return `edited ${new Date(time).toLocaleDateString('en-AU', { day:'numeric', month:'short' })}`; }
    catch (e) { return ''; }
  };
  const captainName = ship => {
    const npc = (state.npcs || []).find(n => n.id === ship.captainNpcId);
    if (npc && visible(npc)) return npc.name || '';
    const player = App.rosterEntries().find(r => r.id === ship.captainPlayerId && r.role !== 'dm' && visible(r));
    return player ? App.displayName(player.name) : '';
  };
  const commodoreName = ship => {
    const officer = Components.shipOfficerRef(ship, 'commodore');
    return officer.hidden ? '' : (officer.name || '');
  };
  const captainSearchText = ship => Components.shipOfficerSearchText(ship, 'captain');
  const commodoreSearchText = ship => Components.shipOfficerSearchText(ship, 'commodore');
  const shipCrewNames = ship => {
    const key = Utils.locationKey(ship?.name);
    if (!key) return [];
    return (state.npcs || []).filter(npc => visible(npc) && Utils.locationKey(npc.location) === key).map(npc => npc.name || '').filter(Boolean);
  };

  // v49.6: one drawing asks for this list about eight times, and nothing changes while it draws,
  // so it is made once for each drawing. Outside one it is always made afresh.
  let drawing = 0, drawn = null;
  const whileDrawing = fn => {
    if (!drawing) drawn = null;
    drawing += 1;
    try { return fn(); } finally { drawing -= 1; if (!drawing) drawn = null; }
  };
  Utils.codexOverviewRecords = function() {
    const accessKey = `${App.isDM() ? 'dm' : (App.currentRosterEntry()?.id || 'guest')}`;
    // Permissions and linked-record visibility can change without a profile switch.
    // Rebuild this small projection so counts and search never reuse stale access.
    if (drawing && drawn && drawn.key === accessKey) return drawn.rows.slice();
    const rows = [];
    const add = (type, record, name, meta, notes='', aliases=[]) => {
      if (!record || !visible(record)) return;
      notes=typeof CodexMentions!=='undefined'?CodexMentions.plain(notes):notes;
      const display = cleanText(name);
      if (!display || !record.id) return;
      const aliasList = [...new Set([...(Array.isArray(aliases) ? aliases : []), ...(Array.isArray(record.aliases) ? record.aliases : [])].map(cleanText).filter(Boolean))];
      rows.push({
        type, id:String(record.id), record, name:display,
        kind:TYPE_META[type]?.singular || type,
        meta:cleanText(meta), notes:cleanText(notes), aliases:aliasList,
        updatedAt:String(record.updatedAt || ''), secret:record.secret === true,
        search:[display, meta, notes, ...aliasList].map(searchKey).filter(Boolean).join(' | ')
      });
    };
    (state.loot || []).forEach(x=>add('loot',x,x.name,[x.type,x.rarity,`×${x.qty}`].filter(Boolean).join(' · '),x.note||''));
    (state.playerItems || []).forEach(x=>add('playerItem',x,x.name,[x.owner,x.type,x.rarity,`×${x.qty}`].filter(Boolean).join(' · '),x.note||''));
    (state.quests || []).forEach(q => add('quest', q, q.title, [q.status, q.location, CodexEntries.giverName(q)].filter(Boolean).join(' · '), `${CodexEntries.giverName(q)} ${q.notes || ''}`));
    (state.npcs || []).forEach(n => add('npc', n, n.name, [n.status, n.attitude, n.job, n.location].filter(Boolean).join(' · '), `${n.race || ''} ${n.notes || ''}`));
    (state.ships || []).forEach(ship => {
      const crewNames = shipCrewNames(ship);
      add('ship', ship, ship.name, [ship.status, ship.relation, ship.homePort, captainName(ship), commodoreName(ship), crewNames.length ? `${crewNames.length} crew` : ''].filter(Boolean).join(' · '), `${ship.notes || ''} ${crewNames.join(' ')} ${captainSearchText(ship)} ${commodoreSearchText(ship)}`);
    });
    (state.timeEvents || []).forEach(event => {
      const date = typeof Calendar !== 'undefined' ? Calendar.formatARShort(event.day) : `Day ${event.day || '?'}`;
      add('event', event, event.name || 'Untitled event', [event.completed ? 'Completed' : 'Upcoming', date, `Day ${event.day || '?'}`].filter(Boolean).join(' · '), event.notes || '');
    });
    // v41.57: handouts. add() applies the same visible() secrecy filter every
    // other Codex type uses, so h.secret needs no special handling here.
    (state.handouts || []).forEach(h => add('handout', h, h.name, '', h.notes || ''));
    // v41.79: organisations. The leader's name is searchable text so looking up
    // a person finds the body they run.
    (state.orgs || []).forEach(o => {
      const leader = (state.npcs || []).find(n => String(n.id) === String(o.leaderNpcId || '') && visible(n));
      add('org', o, o.name, [o.location, leader ? `Led by ${leader.name}` : ''].filter(Boolean).join(' \u00b7 '), `${o.notes || ''} ${leader?.name || ''}`);
    });
    // v42.63: gods. Titles are aliases, so they are searchable like any other.
    (state.gods || []).forEach(g => add('god', g, g.name, (g.domains || []).join(' · '), g.description || ''));
    (state.locations || []).forEach(loc => add('location', loc, loc.name, [loc.kind, loc.region].filter(Boolean).join(' · '), loc.summary || ''));
    (state.maps || []).forEach(map => {
      const pins = (map.pins || []).filter(pin => !Utils.canViewMapPin || Utils.canViewMapPin(map, pin));
      add('map', map, map.name, `${map.chartType === 'world' ? 'World chart' : 'Place chart'} · ${pins.length} markers`, pins.map(pin => pin.label).join(' '));
    });
    (state.pcs || []).forEach(pc => add('pc', pc, pc.name, [pc.outcome, pc.charClass ? `Level ${pc.level || '?'} ${pc.charClass}` : ''].filter(Boolean).join(' · '), pc.reason || pc.notes || '', pc.aliases || []));
    // v41.74: someone who left the campaign is no longer a current character.
    // Their record lives on in Fallen PCs instead.
    App.rosterEntries().filter(r => r && r.role !== 'dm' && (App.rosterIsActive(r) || !(state.pcs||[]).some(pc=>pc.fromRosterId===r.id))).forEach(r => add('player', r, String(r.character || '').trim() || r.name, `Played by ${r.name}`, '', [r.name, ...(r.aliases || [])]));
    Utils._codexOverviewCache = rows;
    Utils._codexOverviewCacheKey = accessKey;
    if (drawing) drawn = { key: accessKey, rows: rows.slice() };
    return rows;
  };

  const oldInvalidate = Utils.invalidateDerivedCaches.bind(Utils);
  Utils.invalidateDerivedCaches = function() {
    oldInvalidate();
    Utils._codexOverviewCache = null;
    Utils._codexOverviewCacheKey = '';
    Utils._codexBacklinkCache = null;
    Utils._codexBacklinkCacheKey = '';
    Utils._codexHealthCache = null;
  };

  // Lightweight timestamps are useful for the overview but remain optional;
  // older records simply appear without a recent-edit label.
  const oldUpgrade = Store.upgradeState.bind(Store);
  Store.upgradeState = function(target) {
    oldUpgrade(target);
    CODEX_COLLECTIONS.forEach(([, key]) => (target[key] || []).forEach(record => {
      if (typeof record.updatedAt !== 'string') record.updatedAt = '';
    }));
    (target.roster || []).forEach(record => { if (typeof record.updatedAt !== 'string') record.updatedAt = ''; });
  };

  const stampSave = (actionName, collection) => {
    const original = Actions[actionName];
    if (typeof original !== 'function') return;
    Actions[actionName] = async function(id, ...args) {
      const before = new Set((state[collection] || []).map(row => String(row.id)));
      const existing = id ? (state[collection] || []).find(row => String(row.id) === String(id)) : null;
      const originalCommit = Actions.commit;
      Actions.commit = async function(action, details, ...rest) {
        const record = existing || (state[collection] || []).find(row => !before.has(String(row.id)));
        if (record) record.updatedAt = new Date().toISOString();
        Utils.invalidateDerivedCaches();
        return originalCommit.call(Actions, action, details, ...rest);
      };
      try { return await original.call(Actions, id, ...args); }
      finally { Actions.commit = originalCommit; }
    };
  };
  [
    ['saveLoot','loot'], ['savePlayerItem','playerItems'], ['saveQuest','quests'], ['saveNpc','npcs'], ['saveShip','ships'],
    ['saveLocation','locations'], ['saveMap','maps'], ['savePc','pcs'],
    ['saveTimeEvent','timeEvents'], ['saveRosterMember','roster']
  ].forEach(([name,key]) => stampSave(name,key));

  const stampMutation = (actionName, resolver) => {
    const original = Actions[actionName];
    if (typeof original !== 'function') return;
    Actions[actionName] = async function(...args) {
      const record = resolver(...args);
      const originalCommit = Actions.commit;
      Actions.commit = async function(action, details, ...rest) {
        if (record) record.updatedAt = new Date().toISOString();
        Utils.invalidateDerivedCaches();
        return originalCommit.call(Actions, action, details, ...rest);
      };
      try { return await original.apply(Actions, args); }
      finally { Actions.commit = originalCommit; }
    };
  };
  const find = key => id => (state[key] || []).find(row => String(row.id) === String(id));
  stampMutation('completeQuest', find('quests'));
  stampMutation('reopenQuest', find('quests'));
  stampMutation('toggleLocationPin', (id, name='') => find('locations')(id) || (state.locations || []).find(loc => Utils.locationKey(loc.name) === Utils.locationKey(name)));
  stampMutation('savePlaceGallery', find('locations'));
  stampMutation('deletePlaceGallery', find('locations'));
  stampMutation('uploadHDMap', find('maps'));
  stampMutation('toggleMapPin', find('maps'));
  stampMutation('saveMapPin', find('maps'));
  stampMutation('deleteMapPin', find('maps'));

  const sourceText = row => CodexEntries.text(row.type,row.record);
  // Both already through Utils.codexMentionKey: a note is looked through for every name in the
  // Codex, and folding the two afresh each time was most of the wait to open a sheet (v49.6).
  const hasWholeMention = (hay, needle) => {
    if (!hay || !needle) return false;
    const isWord = ch => !!ch && /[\p{L}\p{N}]/u.test(ch);
    let at = hay.indexOf(needle);
    while (at >= 0) {
      const before = at > 0 ? hay[at - 1] : '';
      const after = at + needle.length < hay.length ? hay[at + needle.length] : '';
      if (!isWord(before) && !isWord(after)) return true;
      at = hay.indexOf(needle, at + 1);
    }
    return false;
  };
  Utils.codexBacklinkIndex = function() {
    const accessKey = `${App.isDM() ? 'dm' : (App.currentRosterEntry()?.id || 'guest')}`;
    if (Utils._codexBacklinkCache && Utils._codexBacklinkCacheKey === accessKey) return Utils._codexBacklinkCache;
    const index = new Map();
    const records = Utils.codexOverviewRecords();
    const sources = records.filter(row => sourceText(row));
    const targets = Utils.codexReferenceTargets().map(target => ({ key:`${target.type}:${target.id}`, needles:target.mentions.map(Utils.codexMentionKey) }));
    sources.forEach(source => {
      const text = Utils.codexMentionKey(sourceText(source)), own = `${source.type}:${source.id}`;
      targets.forEach(({ key, needles }) => {
        if (own === key) return;
        if (!needles.some(needle => hasWholeMention(text, needle))) return;
        if (!index.has(key)) index.set(key, []);
        const bucket = index.get(key);
        if (!bucket.some(row => row.type === source.type && row.id === source.id)) bucket.push(source);
      });
    });
    index.forEach(rows => rows.sort((a,b) => a.name.localeCompare(b.name, undefined, { sensitivity:'base' })));
    Utils._codexBacklinkCache = index;
    Utils._codexBacklinkCacheKey = accessKey;
    return index;
  };
  Utils.codexBacklinksFor = (type, id) => Utils.codexBacklinkIndex().get(`${type}:${id}`) || [];

  Components.codexBacklinkSection = function(ref) {
    const rows = Utils.codexBacklinksFor(ref?.type, String(ref?.id || ''));
    if (!rows.length) return '';
    const shown = rows.slice(0, 6).map(row => `<button type="button" class="relationship-person-link" data-ref-type="${Utils.esc(row.type)}" data-ref-id="${Utils.esc(row.id)}" onclick="App.openCodexReference(this.dataset.refType,this.dataset.refId)"><span>${Utils.esc(row.name)}</span><small>${Utils.esc(row.kind)}</small></button>`).join('');
    const more = rows.length > 6 ? `<button type="button" class="button small secondary codex-backlink-more" onclick="App.openCodexBacklinks('${Utils.esc(ref.type)}','${Utils.esc(ref.id)}')">View all ${rows.length}</button>` : '';
    return `<section class="profile-relationship-section codex-backlink-section" data-codex-backlinks><div class="profile-relationship-heading">Mentioned in</div><div class="profile-relationship-links">${shown}</div>${more}</section>`;
  };
  const appendSection = (html, section) => {
    if (!section || String(html).includes('data-codex-backlinks')) return html;
    const article = String(html).lastIndexOf('</article>');
    if (article >= 0) return `${html.slice(0, article)}${section}${html.slice(article)}`;
    const div = String(html).lastIndexOf('</div>');
    return div >= 0 ? `${html.slice(0, div)}${section}${html.slice(div)}` : `${html}${section}`;
  };
  [
    ['questCard', q => ({type:'quest', id:q.id})],
    ['npcCard', n => ({type:'npc', id:n.id})],
    ['pcCard', pc => ({type:'pc', id:pc.id})],
    ['shipDetailCard', ship => ({type:'ship', id:ship.id})],
    ['locationCard', loc => loc._mapPinId ? ({type:'mapPin', id:loc._mapPinId}) : (loc.id ? ({type:'location', id:loc.id}) : ({type:'placeName', id:loc.name}))],
    ['playerCharacterCard', r => ({type:'player', id:r.id})]
  ].forEach(([name, refFn]) => {
    const original = Components[name];
    if (typeof original !== 'function') return;
    Components[name] = function(record, ...args) {
      return appendSection(original.call(Components, record, ...args), Components.codexBacklinkSection(refFn(record)));
    };
  });

  Utils.codexConnectionCount = function(row) {
    let count = Utils.codexBacklinksFor(row.type, row.id).length;
    const r = row.record;
    if (row.type === 'location') {
      const links = Utils.locationLinks(r.name);
      count += links.npcs.length + links.quests.length + links.holdings.length + links.ships.length + links.charts.length + links.pins.length;
    } else if (row.type === 'player') {
      count += Utils.romanceMembersFor({type:'player', id:r.id}).length + Utils.familyMembersFor({type:'player', id:r.id}).length;
      count += Utils.shipRoleAssignments({type:'player', id:r.id}, 'captain').length;
      count += Utils.shipRoleAssignments({type:'player', id:r.id}, 'commodore').length;
    } else if (row.type === 'npc') {
      count += Utils.familyMembersFor({type:'npc', id:r.id}).length + Utils.romanceMembersFor({type:'npc', id:r.id}).length + (r.location ? 1 : 0);
      count += Utils.shipRoleAssignments({type:'npc', id:r.id}, 'captain').length;
      count += Utils.shipRoleAssignments({type:'npc', id:r.id}, 'commodore').length;
    } else if (row.type === 'pc') {
      count += Utils.familyMembersFor({type:'pc', id:r.id}).length + Utils.romanceMembersFor({type:'pc', id:r.id}).length;
    } else if (row.type === 'ship') {
      count += (r.captainNpcId || r.captainPlayerId ? 1 : 0);
      count += (r.commodoreNpcId || r.commodorePlayerId ? 1 : 0);
      count += (state.npcs || []).filter(n => visible(n) && Utils.locationKey(n.location) === Utils.locationKey(r.name)).length;
      count += r.squibbedIntoShipId ? 1 : 0;
      count += (state.ships || []).filter(ship => ship.squibbedIntoShipId === r.id && visible(ship)).length;
    } else if (row.type === 'quest') {
      count += r.location ? 1 : 0;
      count += r.giver ? 1 : 0;
    } else if (row.type === 'map') {
      count += (r.pins || []).filter(pin => !Utils.canViewMapPin || Utils.canViewMapPin(r, pin)).length;
    }
    return count;
  };

  const makeIssue = (group, label, detail, type='', id='', action='record') => ({group,label,detail,type,id,action});
  Utils.codexHealthIssues = function() {
    if (Utils._codexHealthCache) return Utils._codexHealthCache;
    const issues = [];
    const records = Utils.codexOverviewRecords().filter(row => !['player','loot','playerItem'].includes(row.type));
    const names = new Map();
    records.forEach(row => {
      const key = `${row.type}:${searchKey(row.name)}`;
      if (!names.has(key)) names.set(key, []);
      names.get(key).push(row);
    });
    names.forEach(rows => {
      if (rows.length < 2) return;
      rows.forEach(row => issues.push(makeIssue('Potential duplicates', row.name, `${row.kind} shares this exact name with ${rows.length - 1} other ${rows.length === 2 ? 'entry' : 'entries'}.`, row.type, row.id)));
    });

    records.forEach(row => {
      const r = row.record;
      let sparse = false;
      if (row.type === 'quest') sparse = !cleanText(r.notes) && !cleanText(r.giver) && !cleanText(r.location);
      if (row.type === 'npc' && r.status !== 'Dead') sparse = !cleanText(r.notes) && !cleanText(r.job) && !cleanText(r.race);
      if (row.type === 'ship' && !['Sunk','Squibbed'].includes(r.status)) sparse = !cleanText(r.notes) && !cleanText(r.homePort) && !r.captainNpcId && !r.captainPlayerId && !r.commodoreNpcId && !r.commodorePlayerId && !ImageCache.resolve('ships', r);
      if (row.type === 'location') sparse = !cleanText(r.summary) && !(r.gallery || []).length && !ImageCache.resolve('locations', r);
      // Fallen PCs are historical records and may intentionally contain only
      // a name/outcome, so they are never flagged merely for being brief.
      if (sparse) issues.push(makeIssue('Sparse entries', row.name, `${row.kind} has very little identifying detail.`, row.type, row.id));
    });

    (state.ships || []).filter(visible).forEach(ship => {
      if (ship.captainNpcId && !(state.npcs || []).some(n => n.id === ship.captainNpcId)) issues.push(makeIssue('Broken links', ship.name, 'Captain NPC no longer exists.', 'ship', ship.id));
      if (ship.captainPlayerId && !App.nonDmRoster().some(r => r.id === ship.captainPlayerId)) issues.push(makeIssue('Broken links', ship.name, 'Captain player profile no longer exists.', 'ship', ship.id));
      if (ship.commodoreNpcId && !(state.npcs || []).some(n => n.id === ship.commodoreNpcId)) issues.push(makeIssue('Broken links', ship.name, 'Commodore NPC no longer exists.', 'ship', ship.id));
      if (ship.commodorePlayerId && !App.nonDmRoster().some(r => r.id === ship.commodorePlayerId)) issues.push(makeIssue('Broken links', ship.name, 'Commodore player profile no longer exists.', 'ship', ship.id));
      if (ship.squibbedIntoShipId && !(state.ships || []).some(other => other.id === ship.squibbedIntoShipId)) issues.push(makeIssue('Broken links', ship.name, 'Squibbed-into ship no longer exists.', 'ship', ship.id));
    });
    App.nonDmRoster().forEach(r => (r.familyLinks || []).forEach(link => {
      if (!Utils.familyReferenceFor(link?.type, link?.id)) issues.push(makeIssue('Broken links', App.displayName(r.name), 'A manually linked family member no longer exists.', 'player', r.id));
    }));
    App.nonDmRoster().forEach(r => (r.romanceLinks || []).forEach(link => {
      if (!Utils.allRomanceTargets().some(target => target.type === link?.type && target.id === String(link?.id))) issues.push(makeIssue('Broken links', App.displayName(r.name), 'A manually linked romantic relationship no longer exists.', 'player', r.id));
    }));
    (state.fleet || []).forEach(f => {
      if (f.linkedShipId && !(state.ships || []).some(ship => ship.id === f.linkedShipId)) issues.push(makeIssue('Broken links', f.name, 'Linked Codex ship no longer exists.', '', f.id, 'holding'));
      if (f.linkedLocationId && !(state.locations || []).some(loc => loc.id === f.linkedLocationId)) issues.push(makeIssue('Broken links', f.name, 'Linked Place no longer exists.', '', f.id, 'holding'));
      if (f.commodoreNpcId && !(state.npcs || []).some(n => n.id === f.commodoreNpcId)) issues.push(makeIssue('Broken links', f.name, 'Fleet Commodore NPC no longer exists.', '', f.id, 'holding'));
      if (f.commodorePlayerId && !App.nonDmRoster().some(r => r.id === f.commodorePlayerId)) issues.push(makeIssue('Broken links', f.name, 'Fleet Commodore player profile no longer exists.', '', f.id, 'holding'));
    });

    const mentionMap = new Map();
    Utils.codexReferenceTargets().filter(target => !['loot','playerItem'].includes(target.type)).forEach(target => target.mentions.forEach(mention => {
      const key = searchKey(mention);
      if (!mentionMap.has(key)) mentionMap.set(key, {mention, refs:[]});
      const bucket = mentionMap.get(key);
      if (!bucket.refs.some(ref => ref.type === target.type && ref.id === target.id)) bucket.refs.push({type:target.type,id:target.id});
    }));
    mentionMap.forEach(bucket => {
      const refs = Utils.codexDistinctMentionRefs(bucket.refs, bucket.mention);
      if (refs.length > 1) issues.push(makeIssue('Ambiguous note links', bucket.mention, `${refs.length} different Codex entries use this name or alias; notes will show a chooser.`, '', encodeURIComponent(JSON.stringify(refs)), 'mention'));
    });

    const saved = new Set((state.locations || []).filter(visible).map(loc => Utils.locationKey(loc.name)));
    const shipNames = new Set((state.ships || []).filter(visible).map(ship => Utils.locationKey(ship.name)));
    Utils.knownLocations().forEach(name => {
      const key = Utils.locationKey(name);
      if (key && !saved.has(key) && !shipNames.has(key)) issues.push(makeIssue('Places without details', name, 'Used as a location but has no Gazetteer entry yet.', 'placeName', name));
    });
    Utils._codexHealthCache = issues;
    return issues;
  };

  App.openCodexHealth = function() {
    if (!App.isDM()) return App.toast('Codex health is available to the DM and Dev.');
    const issues = Utils.codexHealthIssues();
    const order = ['Broken links','Potential duplicates','Ambiguous note links','Places without details','Sparse entries'];
    const groups = order.map(group => {
      const rows = issues.filter(issue => issue.group === group);
      if (!rows.length) return '';
      const html = rows.map(issue => Components.codexHealthRow(issue)).join('');
      return `<details class="compact-board codex-health-group" ${group === 'Broken links' ? 'open' : ''}><summary><span>${Utils.esc(group)}</span><span class="chip ${group === 'Broken links' ? 'danger' : 'warn'}">${rows.length}</span></summary><div class="board-body"><div class="lrow-list">${html}</div></div></details>`;
    }).join('');
    App.openSheet('Codex health check', `<div class="rule-note compact-rule">These are prompts for review, not forced errors. Duplicate names and sparse entries may be deliberate.</div>${groups || '<div class="empty empty-centered">No issues found.</div>'}`);
  };
  App.openCodexHealthIssue = function(action, type, id, label) {
    if (action === 'mention') return App.openCodexMention(id, label);
    if (action === 'holding') {
      const holding = (state.fleet || []).find(f => String(f.id) === String(id));
      return holding ? Forms.fleet(holding.id, holding.kind) : App.toast('That Holding no longer exists.');
    }
    return App.openCodexReference(type, id);
  };
  Components.codexHealthRow = issue => CodexRows.render({title:issue.label,subtitle:issue.detail,className:'codex-health-row',data:{action:issue.action,'ref-type':issue.type,'ref-id':issue.id,label:issue.label},action:'App.openCodexHealthIssue(this.dataset.action,this.dataset.refType,this.dataset.refId,this.dataset.label)'});

  Components.codexOverviewRow = row => CodexRows.entry(row.type, row.record, {meta:row.meta});

  // v41.77: pinned entries rise to the top of every list, keeping whatever
  // order they already had among themselves.
  const pinRank = rec => (Utils.isPinned(rec) ? 0 : 1);
  const pinFirst = list => list.slice().sort((a, b) => pinRank(a.record || a) - pinRank(b.record || b));

  // v39.53: type panels. Selecting a type chip in the Overview now shows that
  // type's own filters (only the chips that have content) and its rich cards
  // with images — the same components the old dedicated Quests/NPCs/Ships/Places/
  // Charts screens used — rather than plain reference rows. The global Codex
  // search box still narrows within the selected type. Filter state is shared
  // with the legacy screens (questStatusFilter, npcSegment, shipStatusFilter,
  // etc.), so nothing diverges; the setters are redirected below to refresh the
  // Overview body when we're on the Codex screen.
  const chip = (active, label, count, onclick) => `<button type="button" class="fchip${active ? ' active' : ''}" onclick="${onclick}">${label}${Number.isFinite(count) ? ` <span class="fcount">${count}</span>` : ''}</button>`;
  const chipRow = (aria, inner) => inner ? `<div class="status-chips" role="tablist" aria-label="${aria}">${inner}</div>` : '';
  const emptyPanel = label => `<div class="empty empty-centered">${Utils.esc(label)}</div>`;
  Components.codexInventoryMatrix = () => {
    const items=Utils.codexOverviewRecords().filter(row=>['loot','playerItem'].includes(row.type)).map(row=>({...row.record,owner:row.type==='loot'?'Unheld':row.record.owner||'Unheld'}));
    const owner=CodexFacets.value('treasure','owner');
    return '<div class="codex-inventory-table"><div class="section-title"><h2>Who holds what</h2><span class="hint">tap a name to filter</span></div>'+Components.playerMatrix(items,{owner:owner==='Unassigned'?'Unheld':owner,ownerAction:'App.setCodexInventoryOwner'})+'</div>';
  };
  App.setCodexInventoryOwner = owner => {const value=owner==='Unheld'?'Unassigned':owner;App.setCodexFacet('treasure','owner',CodexFacets.value('treasure','owner')===value?'':value);};
  App.addCurrentCodexEntry = () => {
    if(codexType==='player')return characterMode==='fallen'?Forms.pc():Forms.rosterMember();
    if(codexType==='treasure')return App.addInventoryItem();
    if(codexType==='other'){if(otherMode==='items')return App.addInventoryItem();if(otherMode==='event')return Forms.timeEvent();if(otherMode==='god')return Forms.god();}
    if(codexType==='event')return Forms.timeEvent();
    if(codexType==='god')return Forms.god();
    const form=TYPE_META[codexType]?.form;
    return form&&typeof Forms[form]==='function'?Forms[form]():App.openCodexAddMenu();
  };
  App.codexCharacterStatus = characterStatus;
  App.resetCodexPrimary = function(type) { if(type==='npc')npcSegment='all'; if(type==='quest')questStatusFilter='All'; if(type==='ship'){shipStatusFilter='All';shipRelationFilter='All';} if(type==='location')placeRegionFilter='All'; if(type==='map')codexChartKind='all'; if(type==='event')codexEventMode='all'; if(type==='player')characterMode='all'; if(type==='other')otherMode='all'; };
  App.codexFacetContext = () => ({chartKind:codexChartKind,eventMode:codexEventMode,characterMode,otherMode});
  App.setCodexItemFilter = (kind,field,value) => App.setCodexFacet(kind,field==='type'?'itemType':field,value==='All'?'':value);
  Components.codexTypePanel = (type,query) => CodexFacets.panel(type,query);
  App.codexCurrentType = () => codexType;   // v42.59: the filter sheet titles itself by category

  const mountCodexTypeRail = () => {
    const slot=document.getElementById('codexCategoryRail');
    const rail=document.querySelector('#codexOverviewBody .codex-type-chips');
    if(slot&&rail)slot.replaceChildren(rail);
    const entryRail=document.querySelector('#codexOverviewBody .codex-entry-kind');
    const entrySlot=document.getElementById('codexOtherRail');
    if(entrySlot)entrySlot.replaceChildren(...(entryRail?[entryRail]:[]));
    const panel=document.querySelector('#codexOverviewBody #codexFilterPanel');
    const filterSlot=document.getElementById('codexStickyFilters');
    if(filterSlot){filterSlot.replaceChildren(...(panel?[panel]:[]));}
  };
  const captureCodexTypeRail = () => {
    const rail = document.querySelector('#screen-codex .codex-type-chips');
    if (rail) codexTypeRailScroll = Math.max(0, rail.scrollLeft || 0);
  };
  // v42.59: 85-codex-tab-icons adds the icons a frame after the rail is
  // rebuilt, which widens it. Restoring before that clamped the position to
  // the narrower rail (449 of 656), the next capture read the clamped value,
  // and the chips at the far end — the selected one included — stayed off
  // screen. Apply now (no flash), and again once the icons are in; then move
  // only as far as needed to show the selected chip.
  const applyCodexTypeRail = () => {
    const rail = document.querySelector('#screen-codex .codex-type-chips');
    if (!rail) return;
    rail.scrollLeft = codexTypeRailScroll;
    const active = rail.querySelector('.fchip.active');
    if (active) {
      const r = rail.getBoundingClientRect(), a = active.getBoundingClientRect();
      if (a.left < r.left) rail.scrollLeft -= (r.left - a.left) + 12;
      else if (a.right > r.right) rail.scrollLeft += (a.right - r.right) + 12;
    }
    codexTypeRailScroll = rail.scrollLeft;
  };
  // v42.61: the icons go in before the first paint, not a frame later. A frame
  // later every chip slid ~23px right after each tap — the "bounce".
  const restoreCodexTypeRail = () => {
    App.decorateCodexTabs?.();
    applyCodexTypeRail();
    requestAnimationFrame(() => requestAnimationFrame(applyCodexTypeRail));
  };
  // v45.3: which category the Codex shows (106 reads it to place the council row
  // and to leave a category that has just been switched off).
  App.currentCodexType = () => codexType;
  App.refreshCodexOverviewBody = function() {
    const body = document.getElementById('codexOverviewBody');
    if (!body) return Render.codex();
    const scrollTop = window.scrollY;
    captureCodexTypeRail();
    body.innerHTML = whileDrawing(() => Components.codexOverviewBody());
    mountCodexTypeRail();
    Board.bind();
    CodexFacets.syncButton();
    restoreCodexTypeRail();
    window.scrollTo({top:scrollTop,behavior:'instant'});
    saveUi();
  };
  App.setCodexOverviewSearch = function(value) {
    codexResultLimit = 60;
    codexSearch = String(value || '');
    saveUi();
    clearTimeout(App._codexOverviewSearchTimer);
    App._codexOverviewSearchTimer = setTimeout(() => {
      if (activeScreen !== 'codex' || codexThreadLocation) return;
      App.refreshCodexOverviewBody();
    }, 140);
  };
  App.clearCodexOverviewSearch = function() {
    clearTimeout(App._codexOverviewSearchTimer);
    codexSearch = '';
    codexResultLimit = 60;
    const input = document.getElementById('codexOverviewSearch');
    if (input) input.value = '';
    App.refreshCodexOverviewBody();
    if (input) { try { input.focus({ preventScroll:true }); } catch (e) { input.focus(); } }
  };
  App.loadMoreCodexResults = function() { codexResultLimit += 60; App.refreshCodexOverviewBody(); document.querySelector('.codex-load-more')?.focus({preventScroll:true}); };
  App.setCodexOverviewType = function(type) { codexResultLimit = 60; if(TREASURE.includes(type)||type==='items')type='treasure'; if(type==='other')type=otherMode==='god'?'god':'event'; codexType = BROWSE.includes(type) ? type : 'all'; CodexFacets.resetForVisit(codexType); App.resetCodexPrimary(codexType); if(codexType==='npc')npcSegment='living'; if(codexType==='ship')shipStatusFilter='Active'; if(codexType==='quest')questStatusFilter='Active'; if(codexType==='player')characterMode='active'; if(type==='pc'){codexType='player';characterMode='fallen';} if(codexType==='event')codexEventMode='upcoming'; App.refreshCodexOverviewBody(); };
  App.setCodexSubcategory = mode => { if(['loot','playerItem','items'].includes(mode))return App.setCodexOverviewType('treasure'); if(['event','god'].includes(mode)&&codexType!==mode)return App.setCodexOverviewType(mode); if(codexType==='player'&&['all','active','retired','fallen'].includes(mode)) characterMode=mode; if(codexType==='other'&&['all','loot','playerItem','items','event','god'].includes(mode)){otherMode=['loot','playerItem'].includes(mode)?'items':mode;CodexFacets.resetForVisit('other');if(otherMode==='event')codexEventMode='upcoming';}codexResultLimit=60;App.refreshCodexOverviewBody(); };
  App.setCodexChartKind = function(kind) { codexChartKind = ['world','place'].includes(kind) ? kind : 'all'; App.refreshCodexOverviewBody(); };
  App.setCodexEventMode = function(mode) { codexEventMode = ['upcoming','completed','all'].includes(mode) ? mode : 'upcoming'; App.refreshCodexOverviewBody(); };

  // v39.53: the legacy per-type filter setters (defined on the dedicated
  // Quests/NPCs/Ships/Places/Charts screens) still own the shared filter-state
  // variables, but those screens are no longer reachable as tabs. Wrap each so
  // that when we're on the Codex screen it refreshes the Overview body (which
  // now hosts the type panels) instead of re-rendering a hidden screen. Off the
  // Codex screen (e.g. a direct App.go('quests')) the original behaviour is
  // preserved.
  const redirectSetter = (obj, name) => {
    const original = obj[name];
    if (typeof original !== 'function') return;
    obj[name] = function(...args) {
      if (activeScreen === 'codex') {
        // Reproduce only the state mutation, then refresh the Overview. Each
        // wrapped setter's mutation is simple and lives in the original, so we
        // call it but neutralise its Render.* call by refreshing afterwards.
        const beforeScreen = activeScreen;
        try { original.apply(obj, args); } catch (e) { /* original may call Render.* on a now-hidden screen; ignore */ }
        if (beforeScreen === 'codex') App.refreshCodexOverviewBody();
        return;
      }
      return original.apply(obj, args);
    };
  };
  ['setQuestStatusChip','switchNpcSegment','setShipStatus','setShipRelation','setPlaceRegion',
   'clearQuestFilters','clearNpcFilters','clearShipFilters','clearPlaceFilters'].forEach(name => redirectSetter(App, name));
  App.openCodexAddMenu = function() {
    const item = (title, sub, call, glyph) => `<button type="button" class="lrow codex-add-row" onclick="${call}"><span class="codex-type-avatar" aria-hidden="true">${glyph}</span><span class="lrow-main"><span class="lrow-text"><span class="lrow-title">${title}</span><span class="lrow-sub">${sub}</span></span></span><span class="lrow-end"><span class="lrow-chevron">›</span></span></button>`;
    App.openSheet('Add to Codex', `<div class="lrow-list">${[
      item('Quest','Lead, rumour, mission or completed thread','Forms.quest()','Q'),
      item('NPC','Living or dead character','Forms.npc()','N'),
      item('Ship','Owned, allied, hostile, sunk or Squibbed vessel','Forms.ship()','S'),
      item('Item','Equipment held by a player or unheld stores','App.addInventoryItem()','I'),
      // v48.18: the shared gold, from the same place as everything else in the Codex.
      ...(App.treasury&&App.treasury().scope==='ship'&&Utils.getResource('shipGold')?[item('Gold','Add to or spend the ship\u2019s gold',"App.editCoin('shipGold')",'G')]:[]),
      item('Event','Calendar deadline, ritual, meeting or campaign milestone','Forms.timeEvent()','◷'),
      item('Place','Settlement, island, region or other location','Forms.location()','P'),
      item('Chart','World or Place chart','Forms.map()','M'),
      item('Past character','A player character who has died or retired','Forms.pc()','†'),
      // v41.59: handouts were added to TYPE_META in v41.57 but not to this
      // chooser, which is the only route to creating one -- so the type
      // existed with no way to make a record.
      item('Handout','Letter, journal, trinket or key the party can hold','Forms.handout()','H'),
      item('Organisation','Crew, guild, cult, company or noble house','Forms.org()','\u2691'),
      item('God','A deity: titles, domains and followers','Forms.god()','\u2609')
    ].join('')}</div>`);
  };

  const typeCounts = records => CodexFacets.countTypes(records);
  const typeChip = (type, count) => `<button type="button" class="fchip${codexType === type ? ' active' : ''}" onclick="App.setCodexOverviewType('${type}')">${Utils.esc(browseLabel(type))} <span class="fcount">${count}</span></button>`;
  // v42.65 (design/codex-tabs/Thread.html): the people in a thread are the
  // ones its quests involve — givers, and characters the quest text links —
  // not every living NPC at the place. Everyone else living there is
  // `residents`. Failed quests are not part of an active thread.
  const questPeople = quests => {
    const out = new Map();
    const add = (type, id) => {
      const record = CodexEntries.get(type, id);
      if (!record || !CodexEntries.visible(type, record) || record.status === 'Dead' || (type === 'player' && record.role === 'dm')) return;
      out.set(`${type}:${id}`, record);
    };
    quests.forEach(row => {
      const q = row.record;
      const ref = q.giverRef;
      if (ref && ['npc', 'player'].includes(ref.type)) add(ref.type, ref.id);
      else if (q.giver) {
        const key = Utils.codexMentionKey(q.giver);
        const npc = (state.npcs || []).find(n => Utils.codexMentionKey(n.name) === key);
        if (npc) add('npc', npc.id);
      }
      (typeof CodexMentions !== 'undefined' ? CodexMentions.parse(q.notes || '') : [])
        .forEach(m => { if (['npc', 'player'].includes(m.type)) add(m.type, m.id); });
    });
    return [...out.values()];
  };
  const buildStoryThreads = records => {
    const active = records.filter(row => row.type === 'quest' && !['Completed', 'Failed'].includes(row.record.status));
    const groups = new Map();
    active.forEach(row => {
      const location = Utils.tidyLocation(row.record.location);
      const key = location ? Utils.locationKey(location) : '__unplaced__';
      if (!groups.has(key)) groups.set(key, { key, location, quests:[] });
      groups.get(key).quests.push(row);
    });
    return Array.from(groups.values()).map(group => {
      const people = questPeople(group.quests);
      if (!group.location) return { ...group, people, npcs:[], residents:[], ships:[], score:(group.quests.length * 10) + people.length };
      const links = Utils.locationLinks(group.location);
      const npcs = links.npcs.filter(npc => npc.status !== 'Dead');
      const involved = new Set(people.map(p => p.id));
      const residents = npcs.filter(npc => !involved.has(npc.id));
      const ships = links.ships.filter(ship => !['Sunk','Squibbed'].includes(ship.status));
      // Ranked by the story, not the size of the town: quests, then the people in them.
      return { ...group, people, npcs, residents, ships, score:(group.quests.length * 10) + people.length };
    }).sort((a,b) => b.score - a.score || (a.location || 'Unplaced quests').localeCompare(b.location || 'Unplaced quests', undefined, {sensitivity:'base'}));
  };
  App.openCodexStoryThread = function(encodedLocation) {
    const location = decodeURIComponent(encodedLocation || '');
    codexOverviewScroll = Math.max(0, Math.round(window.scrollY || 0));
    codexThreadLocation = location || '__unplaced__';
    saveUi();
    Render.codex();
    requestAnimationFrame(() => window.scrollTo({ top:0, behavior:'auto' }));
    App.announce(`Active story thread: ${location || 'Unplaced quests'}`);
  };
  App.closeCodexStoryThread = function() {
    if (!codexThreadLocation) return;
    codexThreadLocation = '';
    saveUi();
    Render.codex();
    requestAnimationFrame(() => window.scrollTo({ top:codexOverviewScroll, behavior:'auto' }));
    App.announce('Codex overview');
  };
  // v45.8: the approved Lucide set, as on the Codex tabs (design/icons).
  const GLYPH = {
    quest: '<path d="M19 17V5a2 2 0 0 0-2-2H4 M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3"/>',
    npc: '<path d="M7 8a5 5 0 1 0 10 0a5 5 0 1 0 -10 0 M20 21a8 8 0 0 0-16 0"/>',
    ship: '<path d="M10 2v15 M7 22a4 4 0 0 1-4-4 1 1 0 0 1 1-1h16a1 1 0 0 1 1 1 4 4 0 0 1-4 4z M9.159 2.46a1 1 0 0 1 1.521-.193l9.977 8.98A1 1 0 0 1 20 13H4a1 1 0 0 1-.824-1.567z"/>',
    place: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0 M9 10a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/>'
  };
  const glyph = key => `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPH[key]}</svg>`;
  const threadCounts = t => [[t.quests.length, 'quest'], [t.people.length, 'npc'], [t.ships.length, 'ship']]
    .filter(([n]) => n).map(([n, k]) => `<span class="ctc-count">${n}${glyph(k)}</span>`).join('');
  const threadCountsLabel = t => [`${t.quests.length} quest${t.quests.length === 1 ? '' : 's'}`, t.people.length ? `${t.people.length} ${t.people.length === 1 ? 'person' : 'people'}` : '', t.ships.length ? `${t.ships.length} ship${t.ships.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ');
  const personName = r => r.character || r.name || 'Unnamed';
  const faces = (people, max = 5) => {
    const shown = people.slice(0, max), rest = people.length - shown.length;
    return shown.map(r => {
      const src = ImageCache.small('npcs', r) || (r.role ? (App.rosterPrimarySrc?.(r) || '') : '');
      return `<span class="ctc-face">${src ? `<img src="${Utils.esc(Utils.safeImageUrl(src))}" alt="" loading="lazy" decoding="async">` : `<span aria-hidden="true">${Utils.esc(personName(r).trim().charAt(0))}</span>`}</span>`;
    }).join('') + (rest > 0 ? `<span class="ctc-face ctc-face-more">+${rest}</span>` : '');
  };
  // v42.65 (All.html): a thread is a card — place, counts as icons, the first
  // two quests with their status, and the faces of the people in them.
  Components.codexStoryThreadRow = thread => {
    const title = thread.location || 'Unplaced quests';
    // v42.66: one compact row — faces, place, counts — not a card per thread.
    // The quests are on the thread page and in the row's label.
    const questNames = thread.quests.map(q => q.name).join(', ');
    return `<button type="button" class="codex-thread-card is-compact" data-thread-location="${Utils.esc(encodeURIComponent(thread.location || ''))}" aria-label="${Utils.esc(`${title}: ${threadCountsLabel(thread)}. ${questNames}`)}" title="${Utils.esc(questNames)}" onclick="App.openCodexStoryThread(this.dataset.threadLocation)">
      <span class="ctc-faces" aria-hidden="true">${thread.people.length ? faces(thread.people, 3) : `<span class="ctc-face ctc-face-place">${glyph(thread.location ? 'place' : 'quest')}</span>`}</span>
      <span class="ctc-name">${Utils.esc(title)}</span>
      <span class="ctc-counts">${threadCounts(thread)}</span><span class="lrow-chevron" aria-hidden="true">›</span>
    </button>`;
  };

  // The people behind a face pile, as a list sheet.
  App.openThreadPeople = function(encodedLocation, which) {
    const location = decodeURIComponent(encodedLocation || '');
    const thread = buildStoryThreads(Utils.codexOverviewRecords()).find(t => Utils.locationKey(t.location || '') === Utils.locationKey(location));
    if (!thread) return;
    const people = which === 'here' ? thread.residents : thread.people;
    const rows = people.map(r => CodexRows.entry(r.role ? 'player' : 'npc', r)).join('');
    App.openSheet(`${which === 'here' ? `Also at ${location}` : 'In these quests'}`, `<div class="lrow-list">${rows || '<div class="empty empty-compact">Nobody yet.</div>'}</div>`);
    requestAnimationFrame(() => App.restyleCodexRows?.());
  };
  App.addQuestAt = function(encodedLocation) {
    const location = decodeURIComponent(encodedLocation || '');
    Forms.quest();
    requestAnimationFrame(() => {
      const el = document.getElementById('qLocation');
      if (!el || !location) return;
      if (el.tomselect) { el.tomselect.addOption({ value: location, text: location }); el.tomselect.setValue(location); }
      else { el.value = location; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
    });
  };

  // v42.65 (Thread.html): a thread reads like a record sheet — name once with
  // Back, a chip line, quests as rows, people as faces, two actions.
  Components.codexStoryThreadDetail = function(thread) {
    const title = thread.location || 'Unplaced quests';
    const loc = Utils.esc(encodeURIComponent(thread.location || ''));
    const questRows = thread.quests.map(Components.codexOverviewRow).join('');
    const pile = (people, which) => people.length
      ? `<button type="button" class="ctp-pile" data-location="${loc}" onclick="App.openThreadPeople(this.dataset.location,'${which}')"><span class="ctc-faces" aria-hidden="true">${faces(people)}</span><span class="ctp-pile-names">${Utils.esc(people.slice(0, 2).map(personName).join(', '))}${people.length > 2 ? ` +${people.length - 2}` : ''}</span><span class="lrow-chevron" aria-hidden="true">›</span></button>`
      : '';
    const shipsText = thread.ships.map(s => s.name).filter(Boolean);
    const here = thread.location && (thread.residents.length || shipsText.length)
      ? `<section class="ctp-section"><h3 class="ctp-label">Also at ${Utils.esc(title)}</h3>${pile(thread.residents, 'here')}${shipsText.length ? `<p class="ctp-ships">${glyph('ship')} ${Utils.esc(shipsText.join(', '))}</p>` : ''}</section>` : '';
    return `<div class="codex-thread-page">
      <div class="ctp-head"><button type="button" class="ctp-back" onclick="App.closeCodexStoryThread()" aria-label="Back to the Codex">‹ Codex</button><h2>${Utils.esc(title)}</h2></div>
      <div class="ctp-chips"><span class="chip ctp-lead">Story thread</span><span class="chip ctc-counts" aria-label="${Utils.esc(threadCountsLabel(thread))}">${threadCounts(thread)}</span></div>
      <section class="ctp-section"><h3 class="ctp-label">Quests</h3><div class="lrow-list">${questRows || '<div class="empty empty-compact">No active quests remain in this thread.</div>'}</div></section>
      ${thread.people.length ? `<section class="ctp-section"><h3 class="ctp-label">In these quests</h3>${pile(thread.people, 'in')}</section>` : ''}
      ${here}
      <div class="ctp-actions">${thread.location
        ? `<button type="button" class="button primary" data-location="${loc}" onclick="App.openLocationByName(decodeURIComponent(this.dataset.location))">Open ${Utils.esc(title)}</button><button type="button" class="button secondary" data-location="${loc}" onclick="App.addQuestAt(this.dataset.location)">Add quest here</button>`
        : `<button type="button" class="button primary" onclick="App.addQuestAt('')">Add quest</button>`}</div>
    </div>`;
  };

  const codexOverviewGo = App.go.bind(App);
  App.go = function(screen, opts = {}) {
    // Old bookmarks and saved sessions still name the retired per-type screens.
    // Open their category in the shared Codex so the category rail stays available.
    const legacyType = {quests:'quest', npcs:'npc', ships:'ship'}[screen];
    if (legacyType) {
      codexType = legacyType;
      codexThreadLocation = '';
      codexSearch = '';
      codexResultLimit = 60;
      codexTypeRailScroll = 0;
      screen = 'codex';
      opts = {...opts, resetScroll:true};
      saveUi();
    }
    if (activeScreen === 'codex' && screen !== 'codex') codexTypeRailScroll = 0;
    if (screen === 'overview' && codexThreadLocation) {
      codexThreadLocation = '';
      saveUi();
    }
    // Tapping the active Codex Overview tab while inside a thread is a true Back.
    if (screen === 'codex' && activeScreen === 'codex' && codexThreadLocation) {
      App.closeCodexStoryThread();
      return;
    }
    // Moving to another full screen ends the temporary thread subview. This
    // guarantees that returning to Codex always lands on its main Overview.
    if (codexThreadLocation && (screen !== 'codex' || activeScreen !== 'codex')) {
      codexThreadLocation = '';
      saveUi();
    }
    return codexOverviewGo(screen, opts);
  };

  Render.codex = () => whileDrawing(drawCodex);
  function drawCodex() {
    const screen = document.getElementById('screen-codex');
    if (!screen) return;
    const records = Utils.codexOverviewRecords();
    const storyThreads = buildStoryThreads(records);
    if (codexThreadLocation) {
      const wanted = codexThreadLocation === '__unplaced__' ? '' : codexThreadLocation;
      const thread = storyThreads.find(item => Utils.locationKey(item.location || '') === Utils.locationKey(wanted));
      if (thread) {
        screen.innerHTML = Components.codexStoryThreadDetail(thread, records);
        Board.bind();
        requestAnimationFrame(() => App.restyleCodexRows?.());   // v42.65: these rows missed the row redesign
        saveUi();
        return;
      }
      // The last quest may have been completed or moved while this subview was
      // open. Return cleanly rather than leaving the player on an empty page.
      codexThreadLocation = '';
      saveUi();
    }
    screen.innerHTML = `${Components.hubHeader('codex')}
      <div class="codex-sticky-tools"><div class="filter-rail codex-global-search"><input id="codexOverviewSearch" value="${Utils.esc(codexSearch)}" placeholder="Search names, aliases, notes and locations…" aria-label="Search the whole Codex" autocomplete="off" enterkeyhint="search" oninput="App.setCodexOverviewSearch(this.value)"><button type="button" class="rail-icon-btn" id="codexFilterToggle" aria-label="Show Codex filters" aria-controls="codexFilterPanel" aria-expanded="false" onclick="CodexFacets.toggle()"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 5h18l-7 8v6l-4 2v-8z"/></svg></button><button type="button" class="rail-icon-btn" id="codexOverviewAdd" aria-label="Add to current Codex category" onclick="App.addCurrentCodexEntry()">＋</button></div>
      <div id="codexCategoryRail"></div><div id="codexOtherRail"></div><div id="codexStickyFilters"></div></div>
      <div id="codexOverviewBody">${Components.codexOverviewBody()}</div>`;
    mountCodexTypeRail();
    Board.bind();
    restoreCodexTypeRail();
    saveUi();
  }

  App.openMyPrivateThreads = function() {
    const current = App.currentRosterEntry();
    if (!current || current.role === 'dm') return App.go('dmscreen');
    const secrets = (Utils.secretRecords?.() || []).filter(item => Utils.canViewSecret(item.record));
    const hooks = (state.plotHooks || []).filter(App.canViewPlotHook || (() => false));
    const secretRows = secrets.map(item => Components.secretRecordRow(item, String(current.id))).join('');
    const hookRows = hooks.map(hook => Components.plotHookRow(hook, true)).join('');
    const body = `${secrets.length ? `<section><div class="section-title"><h2>Secret entries</h2><span class="hint">${secrets.length}</span></div><div class="lrow-list">${secretRows}</div></section>` : ''}${hooks.length ? `<section><div class="section-title"><h2>Plot Hooks</h2><span class="hint">${hooks.length}</span></div><div class="lrow-list">${hookRows}</div></section>` : ''}`;
    App.openSheet('Your private threads', body || '<div class="empty empty-centered">No private threads are currently shared with this profile.</div>');
  };

  // Everything below the search rail. Rebuilt on each keystroke without ever
  // touching the input above it, so typing cannot dismiss the keyboard.
  Components.codexOverviewBody = function() {
    const records = Utils.codexOverviewRecords();
    const counts = typeCounts(records);
    const q = searchKey(codexSearch);
    let filtered = records.filter(inScope);
    const facetType = codexType;
    const facetView = CodexFacets.run(filtered, codexSearch, facetType);
    filtered = CodexFacets.sorted(facetType, facetView.rows, codexSearch);   // v42.59: the sheet's Sort

    const resultMode = !!q || codexType !== 'all' || CodexFacets.active('all');
    // The type chips double as a "browse by type" entry point, so they now
    // also appear on the Overview home rather than only after a search.
    const typeFilters = `<div class="status-chips codex-type-chips" role="tablist" aria-label="Codex record type"><button type="button" class="fchip${codexType === 'all' ? ' active' : ''}" onclick="App.setCodexOverviewType('all')">All <span class="fcount">${records.length}</span></button>${BROWSE.map(type => typeChip(type, type==='player'?(counts.player||0)+(counts.pc||0):type==='treasure'?(counts.loot||0)+(counts.playerItem||0):counts[type]||0)).join('')}</div>`;

    // v39.53: a selected type shows that type's own filters + rich cards (with
    // images), reusing the components the old dedicated screens used. The global
    // search box narrows within the type. "All" keeps the fast cross-type fuzzy
    // search and the home dashboard.
    if (q) {
      const shown = filtered.slice(0, codexResultLimit);
      const rows = shown.map(Utils.codexSearchResultRow).join('');
      return `${typeFilters}${CodexFacets.controls(facetView)}<div class="section-title"><h2>Search results</h2><span class="hint" role="status">${shown.length} of ${filtered.length}</span></div><p class="codex-search-progress">Searching all ${codexType === 'all' ? 'visible entries' : Utils.esc(browseLabel(codexType).toLowerCase())}, including completed records.</p><div class="lrow-list codex-overview-results">${rows || '<div class="empty empty-centered">No Codex records match. Try fewer words or choose All types.</div>'}</div>${filtered.length > shown.length ? '<button type="button" class="button secondary codex-load-more" onclick="App.loadMoreCodexResults()">Load 60 more</button>' : ''}`;
    }
    if (codexType==='treasure') return typeFilters+CodexFacets.controls(facetView)+Components.codexInventoryMatrix(filtered)+'<div class="lrow-list">'+(filtered.map(Components.codexOverviewRow).join('')||'<div class="empty empty-compact">No treasure yet.</div>')+'</div>';
    if (codexType==='player' || codexType==='other' || codexType==='god' || codexType==='event') {
      const isOther=codexType==='other';
      return typeFilters+CodexFacets.controls(facetView)+(isOther&&otherMode==='items'?Components.codexInventoryMatrix(filtered):'')+'<div class="lrow-list '+((isOther&&otherMode==='event')||codexType==='event'?'codex-event-list':'')+'">'+(filtered.map(Components.codexOverviewRow).join('')||'<div class="empty empty-compact">No entries in this category.</div>')+'</div>';
    }
    if (codexType !== 'all') {
      const panel = Components.codexTypePanel(codexType, codexSearch);
      return `${typeFilters}${panel.filters || ''}${panel.body}`;
    }
    if (resultMode) {
      const rows = filtered.slice(0, 120).map(Components.codexOverviewRow).join('');
      return `${typeFilters}${CodexFacets.controls(facetView)}<div class="section-title"><h2>Search results</h2><span class="hint">${filtered.length}${filtered.length > 120 ? ' · showing first 120' : ''}</span></div><div class="lrow-list codex-overview-results">${rows || '<div class="empty empty-centered">No Codex records match this search.</div>'}</div>`;
    }

    const storyThreads = buildStoryThreads(records);
    const health = App.isDM() ? Utils.codexHealthIssues() : [];
    const recent = records.filter(row => timestamp(row.updatedAt)).sort((a,b) => timestamp(b.updatedAt)-timestamp(a.updatedAt)).slice(0, 7);
    // v43.0: every thread, always — the rows are compact enough that a
    // "See all" cut was only a tap in the way.
    const homeStoryThreads = storyThreads;
    const editedRow = row => CodexRows.render({ title: row.name, subtitle: [row.kind, Components.recordEdited?.(row.record)?.replace(/^Last edited /, '') || formatEdited(row.updatedAt)].filter(Boolean).join(' · '),
      action: 'App.openCodexReference(this.dataset.refType,this.dataset.refId)', data: { 'ref-type': row.type, 'ref-id': row.id }, className: 'codex-overview-row codex-recent-edit', secret: row.secret });
    const healthRow = App.isDM()
      ? `<button type="button" class="codex-health-row" onclick="App.openCodexHealth()"><span><b>Codex health</b> · ${health.length ? `${health.length} to review` : 'all clear'}</span><span class="lrow-chevron" aria-hidden="true">›</span></button>` : '';
    // Players get a single pointer into their private DM Screen workspace
    // rather than a duplicated list of hooks and secrets.
    let privateRow = '';
    if (!App.isDM() && App.currentRosterEntry()) {
      const mySecrets = Utils.secretRecords().filter(item => Utils.canViewSecret(item.record)).length;
      const myHooks = (state.plotHooks || []).filter(App.canViewPlotHook).length;
      if (mySecrets || myHooks) {
        const bits = [];
        if (myHooks) bits.push(`${myHooks} Plot Hook${myHooks === 1 ? '' : 's'}`);
        if (mySecrets) bits.push(`${mySecrets} secret ${mySecrets === 1 ? 'entry' : 'entries'} shared with you`);
        privateRow = `<section class="codex-private-section"><div class="lrow-list"><button type="button" class="lrow codex-private-row" onclick="App.openMyPrivateThreads()">${Components.d20Emblem ? Components.d20Emblem('codex-private-emblem') : ''}<span class="lrow-main"><span class="lrow-text"><span class="lrow-title">Your private threads</span><span class="lrow-sub">${Utils.esc(bits.join(' · '))}</span></span></span><span class="lrow-end"><span class="lrow-chevron">›</span></span></button></div></section>`;
      }
    }
    // v46.31: board A of "Codex › All" (129); the old page below if 129 is missing.
    if (Components.codexHome) return `${typeFilters}${CodexFacets.controls(facetView)}${Components.codexHome({ records, storyThreads, health, privateRow })}`;
    return `${typeFilters}${CodexFacets.controls(facetView)}${privateRow}<section class="codex-story-section"><div class="section-title"><h2>Active story threads</h2><span class="hint">by place · ${storyThreads.length}</span></div><div class="codex-story-list">${homeStoryThreads.map(Components.codexStoryThreadRow).join('') || '<div class="empty empty-compact">No active quests are linking the Codex together yet.</div>'}</div></section>${Components.codexRecentViews()}<section class="codex-recent-edits"><div class="section-title"><h2>Recently edited</h2></div><div class="lrow-list">${recent.slice(0, 5).map(editedRow).join('') || '<div class="empty empty-compact">New edits will appear here.</div>'}</div>${healthRow}</section>`;
  };

  // DM Screen search and briefing filters. Same keyboard-safe pattern as the
  // Codex overview: the search input lives in a static scaffold and only the
  // body below it (#dmScreenBody) is rewritten while typing.
  App.refreshDmScreenBody = function() {
    const body = document.getElementById('dmScreenBody');
    if (!body) return Render.dmScreen();
    body.innerHTML = Components.dmScreenBody();
    const clear = document.getElementById('dmScreenClear');
    if (clear) clear.hidden = !dmSearch;
    Board.bind();
    saveUi();
  };
  App.setDmScreenSearch = value => {
    dmSearch = String(value || '');
    saveUi();
    const clear = document.getElementById('dmScreenClear');
    if (clear) clear.hidden = !dmSearch;
    clearTimeout(App._dmScreenSearchTimer);
    App._dmScreenSearchTimer = setTimeout(() => {
      if (activeScreen !== 'dmscreen') return;
      App.refreshDmScreenBody();
    }, 140);
  };
  App.clearDmScreenSearch = () => {
    clearTimeout(App._dmScreenSearchTimer);
    dmSearch = '';
    const input = document.getElementById('dmScreenSearch');
    if (input) input.value = '';
    App.refreshDmScreenBody();
    if (input) { try { input.focus({ preventScroll:true }); } catch (e) { input.focus(); } }
  };
  App.setDmScreenMode = mode => { dmMode = ['all','secrets','hooks','connections'].includes(mode) ? mode : 'all'; App.refreshDmScreenBody(); };
  App.setDmHookStatus = status => { dmHookStatus = ['All','Open','In Progress','Resolved','Archived'].includes(status) ? status : 'All'; App.refreshDmScreenBody(); };
  const hookMatches = (hook, q) => !q || searchKey(`${hook.title || ''} ${hook.notes || ''} ${hook.status || ''}`).includes(q);
  const dossierHasConnections = r => {
    const data = typeof Utils.playerDossierConnections === 'function'
      ? Utils.playerDossierConnections(r)
      : null;
    return data ? data.total > 0 : (
      Utils.romanceMembersFor({type:'player', id:r.id}).length ||
      Utils.familyMembersFor({type:'player', id:r.id}).length ||
      (state.ships || []).some(ship => ship.captainPlayerId === r.id && visible(ship)) ||
      (r.aliases || []).length
    );
  };

  Render.dmScreen = function() {
    const screen = document.getElementById('screen-dmscreen');
    if (!screen) return;
    const emblem = Components.d20Emblem ? Components.d20Emblem('dm-hero-emblem') : '';
    if (!App.isDM()) {
      const current = App.currentRosterEntry();
      screen.innerHTML = `<div class="dm-screen-hero player-hook-hero">${emblem}<div><h2>Plot Hooks</h2><p>Private threads you can develop with selected players. The DM and Dev can see every hook.</p></div><button class="button primary" onclick="Forms.plotHook()">Add Hook</button></div>
        <div class="dm-screen-note">Signed in as <b>${Utils.esc(current?.name || 'Unknown player')}</b>${current?.character ? ` · ${Utils.esc(current.character)}` : ''}.</div>
        <div class="filter-rail dm-screen-search"><input id="dmScreenSearch" value="${Utils.esc(dmSearch)}" placeholder="Search your Plot Hooks…" aria-label="Search Plot Hooks" autocomplete="off" enterkeyhint="search" oninput="App.setDmScreenSearch(this.value)"><button type="button" class="rail-icon-btn rail-clear-btn" id="dmScreenClear" aria-label="Clear search" onclick="App.clearDmScreenSearch()" ${dmSearch ? '' : 'hidden'}>×</button></div>
        <div id="dmScreenBody">${Components.dmScreenBody()}</div>`;
      Board.bind();
      saveUi();
      return;
    }
    const allSecrets = Utils.secretRecords();
    const dmOnlyCount = allSecrets.filter(item => !Utils.normaliseSecretIds(item.record.secretKnownBy).length).length;
    const sharedCount = allSecrets.length - dmOnlyCount;
    screen.innerHTML = `<div class="dm-screen-hero">${emblem}<div class="dm-hero-main"><h2>DM Screen</h2><p>Everything the party doesn't know — secrets, player threads, and who's in on them.</p></div><div class="dm-hero-actions"><button class="button primary" onclick="Forms.plotHook()">Add Plot Hook</button><button class="button secondary" onclick="App.go('codex')">Codex</button></div></div>
      <div class="dm-metric-grid"><div class="metric"><div class="label">Shared secrets</div><div class="value">${sharedCount}</div><div class="note">players are in on</div></div><div class="metric"><div class="label">DM-only</div><div class="value">${dmOnlyCount}</div><div class="note">nobody knows yet</div></div><div class="metric"><div class="label">Plot Hooks</div><div class="value">${(state.plotHooks || []).length}</div><div class="note">player threads</div></div></div>
      <div class="filter-rail dm-screen-search"><input id="dmScreenSearch" value="${Utils.esc(dmSearch)}" placeholder="Search characters, secrets and hooks…" aria-label="Search DM Screen" autocomplete="off" enterkeyhint="search" oninput="App.setDmScreenSearch(this.value)"><button type="button" class="rail-icon-btn rail-clear-btn" id="dmScreenClear" aria-label="Clear DM Screen search" onclick="App.clearDmScreenSearch()" ${dmSearch ? '' : 'hidden'}>×</button></div>
      <div id="dmScreenBody">${Components.dmScreenBody()}</div>`;
    Board.bind();
    saveUi();
  };

  Components.dmScreenBody = function() {
    const q = searchKey(dmSearch);
    const hookStatuses = ['All','Open','In Progress','Resolved','Archived'];
    const visibleHooks = (state.plotHooks || []).filter(App.canViewPlotHook);
    const hookStatusCounts = Object.fromEntries(hookStatuses.map(status => [status, status === 'All' ? visibleHooks.length : visibleHooks.filter(h => h.status === status).length]));
    if (dmHookStatus !== 'All' && !hookStatusCounts[dmHookStatus]) dmHookStatus = 'All';
    let hooks = visibleHooks.slice().sort((a,b) => {
      const order = ['Open','In Progress','Resolved','Archived'];
      return order.indexOf(a.status) - order.indexOf(b.status) || Utils.n(b.createdDay) - Utils.n(a.createdDay);
    });
    if (dmHookStatus !== 'All') hooks = hooks.filter(h => h.status === dmHookStatus);
    hooks = hooks.filter(h => hookMatches(h, q));
    const statusButtons = hookStatuses.filter(status => hookStatusCounts[status] > 0).map(status => `<button type="button" class="fchip${dmHookStatus === status ? ' active' : ''}" onclick="App.setDmHookStatus('${status}')">${status} <span class="fcount">${hookStatusCounts[status]}</span></button>`).join('');
    const statusChips = statusButtons ? `<div class="status-chips dm-hook-status" role="tablist" aria-label="Plot Hook status">${statusButtons}</div>` : '';

    if (!App.isDM()) {
      const rows = hooks.map(h => Components.plotHookRow(h)).join('') || '<div class="empty empty-centered">No Plot Hooks match these filters.</div>';
      return `${statusChips}<div class="lrow-list plot-hook-list">${rows}</div>`;
    }

    const allSecrets = Utils.secretRecords();
    const roster = App.activeNonDmRoster();   // v41.84: not people who have left
    const dossierData = roster.map(r => {
      const secrets = allSecrets.filter(item => Utils.normaliseSecretIds(item.record.secretKnownBy).includes(String(r.id)));
      const playerHooks = (state.plotHooks || []).filter(h => String(h.ownerId) === String(r.id) || (h.sharedWith || []).includes(String(r.id)));
      const connections = dossierHasConnections(r);
      const profileMatch = !q || searchKey(`${r.name || ''} ${r.character || ''} ${(r.aliases || []).join(' ')}`).includes(q);
      const shownSecrets = profileMatch ? secrets : secrets.filter(item => searchKey(`${item.name} ${item.kind}`).includes(q));
      const shownHooks = profileMatch ? playerHooks : playerHooks.filter(h => hookMatches(h, q));
      const queryOk = !q || profileMatch || shownSecrets.length || shownHooks.length;
      return {r,secrets,playerHooks,shownSecrets,shownHooks,connections,queryOk};
    });
    const modeCounts = {
      all:dossierData.length,
      secrets:dossierData.filter(row => row.secrets.length).length,
      hooks:dossierData.filter(row => row.playerHooks.length).length,
      connections:dossierData.filter(row => row.connections).length
    };
    if (dmMode !== 'all' && !modeCounts[dmMode]) dmMode = 'all';
    const shownDossiers = dossierData.filter(row => row.queryOk && (dmMode === 'all' || (dmMode === 'secrets' && row.secrets.length) || (dmMode === 'hooks' && row.playerHooks.length) || (dmMode === 'connections' && row.connections)));
    const dossiers = shownDossiers.map(row => Components.playerDossier(row.r, row.shownSecrets, row.shownHooks)).join('');
    const modeButtons = [['all','All characters'],['secrets','With secrets'],['hooks','With hooks'],['connections','With connections']]
      .filter(([mode]) => modeCounts[mode] > 0)
      .map(([mode,label]) => `<button type="button" class="fchip${dmMode === mode ? ' active' : ''}" onclick="App.setDmScreenMode('${mode}')">${label} <span class="fcount">${modeCounts[mode]}</span></button>`).join('');
    const modeChips = modeButtons ? `<div class="status-chips dm-mode-chips" role="tablist" aria-label="Dossier filter">${modeButtons}</div>` : '';
    const dmOnly = allSecrets.filter(item => !Utils.normaliseSecretIds(item.record.secretKnownBy).length).filter(item => !q || searchKey(`${item.name} ${item.kind}`).includes(q));
    const dmOnlyRows = dmOnly.map(item => Components.secretRecordRow(item)).join('') || '<div class="empty empty-compact">No DM-only secrets match.</div>';
    const allHookRows = hooks.map(h => Components.plotHookRow(h)).join('') || '<div class="empty empty-compact">No Plot Hooks match.</div>';
    return `<div class="section-title"><h2>Character dossiers</h2><span class="hint">who knows what, grouped by player</span></div>${modeChips}<div class="dm-dossier-list">${dossiers || '<div class="empty">No character dossiers match these filters.</div>'}</div><details class="compact-board dm-only-secrets"><summary><span>DM-only secrets</span><span class="chip secret-chip">${dmOnly.length}</span></summary><div class="board-body"><p class="row-sub board-intro">Secrets no player is in on yet — assign someone by editing the entry and adding them under “Players who know”.</p><div class="lrow-list">${dmOnlyRows}</div></div></details><details class="compact-board dm-all-hooks"><summary><span>All Plot Hooks</span><span class="chip info">${hooks.length}</span></summary><div class="board-body">${statusChips}<div class="lrow-list">${allHookRows}</div></div></details>`;
  };
})();


