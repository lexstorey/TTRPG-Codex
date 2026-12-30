/*
  16-codex-connections.js — v40.20 shared Codex Connections system

  Replaces the tall, record-specific relationship blocks with one shared,
  secrecy-aware Connections hub. The hub is one compact row when closed on a
  phone; opening it reveals flat, semantically-grouped connections. The same
  resolver and renderer power Codex profiles, Admin character profiles, DM
  dossiers, chart toolbars and marker sheets. v40.20 rebuilt the render layer:
  four fixed group tones, an interlocked shackle-links glyph, avatar facepile
  preview, first-tap record visibility, and a unified search/filter explorer.
*/
(() => {
  const TYPE_META = {
    ...Object.fromEntries(Object.entries(CodexEntries.types).map(([type,meta])=>[type,{label:meta.singular,glyph:meta.glyph}])),
    placeName:{label:'Place',glyph:'P'},mapPin:{label:'Marker',glyph:'•'},locationView:{label:'Location view',glyph:'▣'},holding:{label:'Holding',glyph:'H'}
  };
  const TONES = {
    romance:'rose', family:'blue', captain:'teal', commodore:'lagoon',
    location:'gold', command:'teal', crew:'sea', lineage:'slate',
    residents:'blue', quests:'violet', ships:'teal', holdings:'gold',
    charts:'green', markers:'green', locationViews:'sea', giver:'amber', story:'amber',
    // v41.76: categories with more than this many records start collapsed.
    mentions:'purple', references:'purple', past:'slate', aliases:'amber'
  };
  const GROUP_LABELS = { direct:'Direct', story:'Story', reference:'References', past:'Past', suggestion:'Suggestions' };
  const connectionCache = new Map();

  const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
  const keyFor = (type, id) => `${String(type || '')}:${String(id || '')}`;
  const viewerKey = () => App.isDM() ? 'dm' : String(App.currentRosterEntry()?.id || 'guest');
  const canView = record => !record || typeof Utils.canViewSecret !== 'function' || Utils.canViewSecret(record);

  const recordFor = (type, id) => {
    const value = String(id || '');
    if(CodexEntries.types[type])return CodexEntries.get(type,value);
    // Unsaved/ghost Places are still real relationship hubs. Treat the Place
    // name as a virtual record so the modern Connections panel can replace the
    // removed legacy NPC/Quest/Ship dropdowns before details are added.
    if (type === 'placeName') {
      const name = Utils.canonicalLocation?.(value) || Utils.tidyLocation?.(value) || value;
      if (!name) return null;
      return (state.locations || []).find(row => Utils.locationKey(row.name) === Utils.locationKey(name)) || { id:name, name, kind:'Place', region:'', virtual:true };
    }
    if (type === 'locationView') {
      const split = value.indexOf('::');
      if (split < 1) return null;
      const locationId = value.slice(0, split), photoId = value.slice(split + 2);
      const location = (state.locations || []).find(row => String(row.id) === locationId) || null;
      const photo = location ? (location.gallery || []).find(row => String(row.id) === photoId) || null : null;
      return location && photo ? { ...photo, id:value, locationId, photoId, location } : null;
    }
    if (type === 'holding') return (state.fleet || []).find(row => String(row.id) === value) || null;
    if (type === 'mapPin') return Utils.mapPinReferenceFor(value);
    return null;
  };
  const visibleRef = (type, id) => {
    const record = recordFor(type, id);
    if (type === 'mapPin') return !!record;
    if (type === 'locationView') return !!record && canView(record.location) && !!ImageCache.resolve('placeGallery', record);
    if (!record) return false;
    return canView(record);
  };
  const referenceName = (type, id, fallback='') => {
    if (type === 'locationView') return clean(recordFor(type,id)?.name || fallback) || 'Location view';
    const target = Utils.codexReferenceFor?.(type, id);
    if (target?.name) return target.name;
    const record = recordFor(type, id);
    if (!record) return clean(fallback) || 'Unnamed record';
    return clean(record.name || record.title || record.character || fallback) || 'Unnamed record';
  };
  const statusFor = (type, record) => {
    if (!record) return TYPE_META[type]?.label || 'Record';
    if (type === 'npc') return [record.status, record.attitude, record.job].filter(Boolean).join(' · ') || 'NPC';
    if (type === 'quest') return [record.status, record.location].filter(Boolean).join(' · ') || 'Quest';
    if (type === 'ship') return [record.status, record.relation].filter(Boolean).join(' · ') || 'Ship';
    if (type === 'event') return [record.completed ? 'Completed' : 'Upcoming', typeof Calendar !== 'undefined' ? Calendar.formatARShort(record.day) : `Day ${record.day || '?'}`].filter(Boolean).join(' · ');
    if (type === 'location' || type === 'placeName') return [record.kind || 'Place', record.region].filter(Boolean).join(' · ');
    if (type === 'locationView') return ['Location view', record.location?.name].filter(Boolean).join(' · ');
    if (type === 'map') return `${record.chartType === 'world' ? 'World' : 'Place'} chart`;
    if (type === 'pc') return [/^retired$/i.test(record.outcome || '') ? 'Retired' : 'Dead', record.charClass].filter(Boolean).join(' · ');
    if (type === 'player') return `Played by ${record.name || 'Unknown player'}`;
    if (type === 'holding') return [record.kind || 'Holding', record.status].filter(Boolean).join(' · ');
    if (type === 'mapPin') {
      const markerKind = Utils.normalizeMapPinKind(record.pin?.kind, record.map?.chartType);
      const markerLabel = typeof MapEditor !== 'undefined' ? MapEditor.kindMeta(markerKind).label : 'Marker';
      return [markerLabel, record.map?.name].filter(Boolean).join(' · ');
    }
    return TYPE_META[type]?.label || 'Record';
  };
  const isPast = (type, record) => {
    if (!record) return false;
    if (type === 'pc') return true;
    if (type === 'npc') return /^dead$/i.test(record.status || '');
    if (type === 'quest') return /^(completed|failed)$/i.test(record.status || '');
    if (type === 'event') return record.completed === true;
    if (type === 'ship') return /^(?:sunk|squibbed|wrecked|destroyed|retired)$/i.test(record.status || '');
    return false;
  };
  const sourceText = ref => {const record=recordFor(ref.type,ref.id);return ref.type==='quest'?(record?.notes||''):CodexEntries.text(ref.type,record);};
  const excerptFor = (text, names) => {
    const plain = clean(text);
    if (!plain) return '';
    const lower = plain.toLocaleLowerCase();
    let index = -1;
    for (const name of names || []) {
      const at = lower.indexOf(clean(name).toLocaleLowerCase());
      if (at >= 0 && (index < 0 || at < index)) index = at;
    }
    if (index < 0) return plain.length > 105 ? `${plain.slice(0, 102).trim()}…` : plain;
    const start = Math.max(0, index - 38);
    const end = Math.min(plain.length, index + 72);
    return `${start ? '…' : ''}${plain.slice(start, end).trim()}${end < plain.length ? '…' : ''}`;
  };

  const makeItem = (type, id, reason, options={}) => {
    if (!id || !visibleRef(type, id)) return null;
    const record = recordFor(type, id);
    const target = Utils.codexReferenceFor?.(type, id);
    return {
      type, id:String(id), record,
      name:clean(options.name || target?.name || record?.name || record?.title || record?.character) || 'Unnamed record',
      kind:options.kind || target?.kind || TYPE_META[type]?.label || 'Record',
      status:options.status || statusFor(type, record),
      reason:clean(reason), reasons:[clean(reason)].filter(Boolean), excerpt:clean(options.excerpt),
      period:options.period || (isPast(type, record) ? 'past' : 'current'),
      open:options.open || ''
    };
  };
  // Shared adapter for any small Codex chooser or contextual relationship
  // surface. It applies the same secrecy, status, image and muted-state rules
  // as the main Connections hub.
  Utils.codexConnectionItemForRef = (type, id, reason='', options={}) => makeItem(type, id, reason, options);
  const makeAlias = name => ({ alias:true, name:clean(name) });
  const dedupe = items => {
    const rows=new Map();
    (items||[]).filter(Boolean).forEach(item=>{
      const key=item.alias ? 'alias:'+Utils.codexMentionKey(item.name):keyFor(item.type,item.id);
      const previous=rows.get(key);
      if(!previous){rows.set(key,{...item,reasons:[...(item.reasons||[item.reason]).filter(Boolean)]});return;}
      previous.reasons=Array.from(new Set([...previous.reasons,...(item.reasons||[item.reason]).filter(Boolean)]));
      previous.reason=previous.reasons.join(' · ');
    });
    return [...rows.values()];
  };
  const COLLAPSE_OVER = 6;
  const category = (key, title, group, items, options={}) => {
    const semantics=options.semantics || (group==='reference'||group==='past'?'reference':group==='suggestion'?'suggestion':group==='story'?'context':'recorded');
    const rows = dedupe(items).map(item=>({...item,semantics,evidence:{category:key,method:options.method||semantics,description:options.description||title}}));
    if (!rows.length) return null;
    return {
      key, title, group, tone:options.tone || TONES[key] || (group === 'past' ? 'slate' : 'purple'),
      semantics, description:options.description || '', items:rows
    };
  };
  const exactNameRefs = (value, currentRef) => {
    const needle = Utils.codexMentionKey(clean(value));
    if (!needle) return [];
    const raw = (Utils.codexReferenceTargets?.() || []).filter(target => {
      if (keyFor(target.type, target.id) === keyFor(currentRef.type, currentRef.id)) return false;
      if (!visibleRef(target.type, target.id)) return false;
      return (target.mentions || []).some(name => Utils.codexMentionKey(clean(name)) === needle);
    }).map(target => ({type:target.type,id:String(target.id)}));
    return Utils.codexDistinctMentionRefs ? Utils.codexDistinctMentionRefs(raw, value) : raw;
  };
  const locationReference = (name, reason='Location') => {
    const key = Utils.locationKey(name);
    if (!key) return null;
    const ship = (state.ships || []).find(row => Utils.locationKey(row.name) === key && canView(row));
    if (ship) return makeItem('ship', ship.id, reason === 'Location' ? 'Aboard this ship' : reason);
    const place = (state.locations || []).find(row => Utils.locationKey(row.name) === key && canView(row));
    if (place) return makeItem('location', place.id, reason);
    const chart = (state.maps || []).find(row => Utils.locationKey(row.name) === key && canView(row));
    return chart ? makeItem('map', chart.id, reason) : null;
  };
  const officerItem = (record, role) => {
    const officer = Components.shipOfficerRef?.(record, role);
    if (!officer || officer.hidden || !officer.id) return null;
    return makeItem(officer.type === 'npc' ? 'npc' : 'player', officer.id, role === 'commodore' ? 'Commodore of this ship' : 'Captain of this ship');
  };
  const shipAssignmentItems = (ref, role) => (Utils.shipRoleAssignments?.(ref, role) || []).map(row => {
    const type = row.source === 'holding' ? 'holding' : 'ship';
    return makeItem(type, row.id, role === 'commodore' ? 'Commands this vessel' : 'Captains this vessel', { name:row.name, status:row.status });
  });
  const memberItems = (members, reason) => (members || []).map(member => makeItem(member.type, member.id, typeof reason === 'function' ? reason(member) : reason, { name:member.name, kind:member.kind }));

  const outgoingMentions = ref => {
    const text = sourceText(ref);
    if (!clean(text)) return [];
    const raw = [];
    (Utils.codexReferenceTargets?.() || []).forEach(target => {
      if (keyFor(target.type,target.id) === keyFor(ref.type,ref.id) || !visibleRef(target.type,target.id)) return;
      if (!(target.mentions || []).some(name => Utils.codexTextHasMention ? Utils.codexTextHasMention(text, name) : false)) return;
      raw.push({type:target.type,id:String(target.id)});
    });
    const refs = Utils.codexDistinctMentionRefs ? Utils.codexDistinctMentionRefs(raw, '') : raw;
    return refs.map(row => {
      const target = Utils.codexReferenceFor?.(row.type,row.id);
      return makeItem(row.type,row.id,'Named in this record',{ excerpt:excerptFor(text,target?.mentions || [target?.name]) });
    });
  };

  Utils.codexConnectionData = function(ref) {
    const safeRef = { type:String(ref?.type || ''), id:String(ref?.id || '') };
    const cacheKey = `${viewerKey()}|${safeRef.type}|${safeRef.id}`;
    if (connectionCache.has(cacheKey)) return connectionCache.get(cacheKey);
    const record = recordFor(safeRef.type, safeRef.id);
    if (!record || !canView(record)) {
      const empty = { ref:safeRef, name:'Codex entry', categories:[], totalRecords:0, aliasCount:0, totalCategories:0 };
      connectionCache.set(cacheKey, empty); return empty;
    }
    const categories = [];
    const add = entry => {
      if (!entry) return;
      entry.items.forEach(item=>{if(item.evidence)item.evidence.sourceRef={...safeRef};});
      categories.push(entry);
    };
    const refName = referenceName(safeRef.type,safeRef.id);
    if(safeRef.type==='org') {
      add(category('leadership','Leadership','direct',[makeItem('npc',record.leaderNpcId,'Leads this organisation')]));
      add(category('members','Members','direct',[...(record.memberNpcIds||[]).map(id=>makeItem('npc',id,'Member of this organisation')),...(record.memberPlayerIds||[]).map(id=>makeItem('player',id,'Member of this organisation'))]));
      add(category('orgShips','Affiliated ships','direct',(record.memberShipIds||[]).map(id=>makeItem('ship',id,'Ship linked to this organisation'))));
      add(category('location','Seat','direct',[locationReference(record.location,'Organisation seat')]));
    }
    if(safeRef.type==='npc') {
      const orgs=(state.orgs||[]).filter(canView);
      add(category('leadsOrgs','Leads organisations','direct',orgs.filter(o=>String(o.leaderNpcId||'')===safeRef.id).map(o=>makeItem('org',o.id,'Leads this organisation'))));
      add(category('memberOrgs','Organisation memberships','direct',orgs.filter(o=>(o.memberNpcIds||[]).map(String).includes(safeRef.id)).map(o=>makeItem('org',o.id,'Member of this organisation'))));
    }
    // v42.63: gods and their followers, both ways.
    if(safeRef.type==='god') add(category('followers','Followers','direct',[...(record.followerNpcIds||[]).map(id=>makeItem('npc',id,'Follows this god')),...(record.followerPlayerIds||[]).map(id=>makeItem('player',id,'Follows this god'))]));
    if(['npc','player'].includes(safeRef.type)) add(category('worships','Worships','direct',(state.gods||[]).filter(canView).filter(g=>(g[safeRef.type==='npc'?'followerNpcIds':'followerPlayerIds']||[]).map(String).includes(safeRef.id)).map(g=>makeItem('god',g.id,'Follows this god'))));
    if(safeRef.type==='player') add(category('memberOrgs','Organisation memberships','direct',(state.orgs||[]).filter(canView).filter(o=>(o.memberPlayerIds||[]).map(String).includes(safeRef.id)).map(o=>makeItem('org',o.id,'Member of this organisation'))));
    if(safeRef.type==='ship') add(category('memberOrgs','Organisation affiliations','direct',(state.orgs||[]).filter(o=>(o.memberShipIds||[]).map(String).includes(safeRef.id)).map(o=>makeItem('org',o.id,'Ship linked to this organisation'))));
    if(safeRef.type==='quest') add(category('handouts','Linked handouts','direct',(record.handoutIds||[]).map(id=>makeItem('handout',id,'Linked to this quest'))));
    if(safeRef.type==='handout') add(category('questUses','Used by quests','direct',(state.quests||[]).filter(q=>(q.handoutIds||[]).map(String).includes(safeRef.id)).map(q=>makeItem('quest',q.id,'Quest uses this handout'))));
    if(['location','placeName'].includes(safeRef.type)) add(category('orgsHere','Organisations seated here','direct',(state.orgs||[]).filter(o=>Utils.locationKey(o.location)&&Utils.locationKey(o.location)===Utils.locationKey(record.name)).map(o=>makeItem('org',o.id,'Organisation seat'))));
    const ownerFor = item => {
      const matches=App.rosterEntries().filter(r=>r.role!=='dm' && clean(r.name)===clean(item.owner));
      return matches.length===1 ? matches[0] : null;
    };
    if(safeRef.type==='playerItem') {
      const owner=ownerFor(record);
      if(owner) add(category('owner','Held by','direct',[makeItem('player',owner.id,'Item owner')]));
    }
    // Inventory ownership is shown in Spoils, not on player Connections.

    if (['player','npc','pc'].includes(safeRef.type)) {
      const romance=Utils.romanceMembersFor?.(safeRef)||[];
      add(category('romance','Romantic relationships','direct',memberItems(romance,member=>'Romantic partner'),{method:'profile-or-romanticWith-field'}));
      const family=Utils.familyMembersFor?.(safeRef)||[];
      add(category('family','Family','direct',memberItems(family.filter(member=>member.manual),'Manually linked family'),{method:'manual-link'}));
      add(category('familySuggestions','Possible family','suggestion',memberItems(family.filter(member=>!member.manual&&member.surnameMatch && !(safeRef.type==='player'&&(record.familySuggestionDismissals||[]).some(link=>link.type===member.type&&String(link.id)===String(member.id)))),'Shared surname'),{method:'surname-match',description:'A shared surname suggests a connection; it does not confirm family.'}));
      add(category('captain','Ship captaincies','direct',shipAssignmentItems(safeRef,'captain')));
      add(category('commodore','Commodore commands','direct',shipAssignmentItems(safeRef,'commodore')));
      if (safeRef.type === 'npc' && clean(record.location)) add(category('location','Current location','direct',[locationReference(record.location)]));
      // Aliases identify this record; they are not relationships to other records.
    }

    if (['npc','player','pc','org'].includes(safeRef.type)) add(category('givenQuests','Quests given','direct',(state.quests||[]).filter(q=>q.giverRef?.type===safeRef.type&&String(q.giverRef.id)===safeRef.id).map(q=>makeItem('quest',q.id,'Gave this quest')),{method:'explicit-id'}));
    if (safeRef.type === 'quest') {
      const giverRefs=record.giverRef ? [record.giverRef] : exactNameRefs(record.giver,safeRef);
      add(category('giver',giverRefs.length>1?'Possible quest givers':'Quest giver',giverRefs.length>1?'suggestion':'direct',giverRefs.map(row=>makeItem(row.type,row.id,record.giverRef?'Gave this quest':giverRefs.length>1?'Ambiguous giver name':'Named in the quest giver field')),{method:record.giverRef?'explicit-id':'name-field-match',description:record.giverRef?'Selected by entry identity.':giverRefs.length>1?'Several entries match the giver name; use Choose quest giver to select the intended entry.':'Matched from the recorded quest giver field.'}));
      add(category('location','Quest location','direct',[locationReference(record.location,'Quest takes place here')]));
      const location = Utils.tidyLocation(record.location);
      if (location) {
        const links = Utils.locationLinks?.(location) || {};
        add(category('residents','People at this place','story',(links.npcs || []).filter(canView).map(row => makeItem('npc',row.id,`Also at ${location}`))));
        add(category('ships','Ships at this place','story',(links.ships || []).filter(canView).map(row => makeItem('ship',row.id,`Based at ${location}`))));
      }
    }

    if (safeRef.type === 'ship') {
      add(category('command','Command','direct',[officerItem(record,'captain'),officerItem(record,'commodore')]));
      const crew = (state.npcs || []).filter(row => canView(row) && Utils.locationKey(row.location) === Utils.locationKey(record.name));
      add(category('crew','People aboard','direct',crew.map(row => makeItem('npc',row.id,'Aboard this ship'))));
      add(category('location','Home port','direct',[locationReference(record.homePort,'Home port')]));
      const lineage = [];
      if (record.squibbedIntoShipId) lineage.push(makeItem('ship',record.squibbedIntoShipId,'Squibbed into this ship'));
      (state.ships || []).filter(row => canView(row) && row.squibbedIntoShipId === record.id).forEach(row => lineage.push(makeItem('ship',row.id,'Squibbed from this ship')));
      add(category('lineage','Ship lineage','direct',lineage));
      const holdings = (state.fleet || []).filter(row => {
        if (!canView(row) || String(row.kind || '').toLowerCase() !== 'ship') return false;
        const linked = Components.holdingReference?.(row)?.record;
        return linked && String(linked.id) === String(record.id);
      }).map(row => makeItem('holding',row.id,'Fleet Holding for this ship'));
      add(category('holdings','Fleet Holdings','direct',holdings));
    }

    if (safeRef.type === 'location' || safeRef.type === 'placeName') {
      const links = Utils.locationLinks?.(record.name) || {};
      add(category('charts','Charts','direct',(links.charts || []).filter(canView).map(row => makeItem('map',row.id,'Dedicated chart'))));
      add(category('residents','People here','story',(links.npcs || []).filter(canView).map(row => makeItem('npc',row.id,'Located here'))));
      add(category('quests','Quests here','story',(links.quests || []).filter(canView).map(row => makeItem('quest',row.id,'Quest at this place'))));
      add(category('ships','Ships based here','story',(links.ships || []).filter(canView).map(row => makeItem('ship',row.id,'Based here'))));
      add(category('holdings','Holdings here','story',(links.holdings || []).filter(canView).map(row => makeItem('holding',row.id,'Holding at this place'))));
    }

    if (safeRef.type === 'map') {
      if (record.chartType !== 'world') add(category('location','Parent Place','direct',[locationReference(record.name,'This chart maps the Place')]));
      if (record.chartType !== 'world') {
        const location = (state.locations || []).find(row => Utils.locationKey(row.name) === Utils.locationKey(record.name) && canView(row));
        const views = (location?.gallery || []).filter(photo => ImageCache.resolve('placeGallery', photo)).map(photo => {
          const matchingPin = clean(photo.name) && (record.pins || []).find(pin => Utils.locationKey(pin.label) === Utils.locationKey(photo.name) && (!Utils.canViewMapPin || Utils.canViewMapPin(record,pin)));
          const id = `${location.id}::${photo.id}`;
          return makeItem('locationView', id, matchingPin ? `Matches the ${photo.name} marker` : `Location view for ${record.name}`, {
            name:photo.name || 'Location view', status:`Location view · ${record.name}`,
            open:`Forms.placeGalleryImage('${Utils.esc(location.id)}','${Utils.esc(photo.id)}',true,'${Utils.esc(record.id)}','${Utils.esc(matchingPin?.id || '')}',true)`
          });
        });
        add(category('locationViews','Location views','direct',views,{description:'Images attached to this chart’s Place'}));
      }
      // v41.76: a chart's own markers are not listed here. They are already on
      // the chart itself, so the section was a duplicate of what you are
      // looking at. Markers still appear in other records' connections.
    }

    if (safeRef.type === 'mapPin') {
      const markerName = Utils.tidyLocation(record.pin?.label) || refName;
      const chartName = Utils.tidyLocation(record.map?.name) || 'this chart';
      const mentions = Utils.mapPinMentionSources?.(record.mapId, record.pinId) || [];
      add(category('references','Records connected to this marker','reference',mentions.map(row =>
        makeItem(row.type, row.id, `Mentions ${markerName} while located at ${chartName}`, { name:row.name, kind:row.kind })
      ), { description:'Visible Codex records whose notes name this marker' }));
    }

    if (safeRef.type === 'holding') {
      const linked = Components.holdingReference?.(record);
      if (linked?.record && canView(linked.record)) add(category(linked.type === 'ship' ? 'ships' : 'location','Linked Codex record','direct',[makeItem(linked.type === 'ship' ? 'ship' : 'location',linked.record.id,'Smart Reference')]));
      const commodore = String(record.kind || '').toLowerCase() === 'ship' ? Components.holdingCommodoreRef?.(record) : null;
      if (commodore && !commodore.hidden && commodore.id) add(category('commodore','Commodore','direct',[makeItem(commodore.type === 'npc' ? 'npc' : 'player',commodore.id,'Commodore of this Fleet Holding')]));
      add(category('location','Location','direct',[locationReference(record.location,'Holding location')]));
    }

    const mentioned = outgoingMentions(safeRef).filter(Boolean);
    add(category('mentions','Records named here','reference',mentioned.filter(item => item.period !== 'past'),{description:'Names or aliases found in this record'}));
    add(category('past','Past records named here','past',mentioned.filter(item => item.period === 'past'),{description:'Historical names found in this record'}));

    const incoming = (Utils.codexBacklinksFor?.(safeRef.type,safeRef.id) || []).map(row => {
      if (!visibleRef(row.type,row.id)) return null;
      const target = Utils.codexReferenceFor?.(safeRef.type,safeRef.id);
      const text = sourceText({type:row.type,id:row.id});
      if (!(target?.mentions||[refName]).some(name=>Utils.codexTextHasMention(text,name))) return null;
      return makeItem(row.type,row.id,`Mentions ${refName} in notes`,{name:row.name,kind:row.kind,excerpt:excerptFor(text,target?.mentions || [refName])});
    }).filter(Boolean);
    add(category('references','Referenced by','reference',incoming.filter(item => item.period !== 'past'),{description:'Current records that mention this entry'}));
    add(category('past','Past references','past',incoming.filter(item => item.period === 'past'),{description:'Completed or historical records that mention this entry'}));

    if(typeof CodexRelations!=='undefined'){
      CodexRelations.categories(safeRef).forEach(add);
      for(const entry of categories)if(entry.key==='familySuggestions')entry.items=entry.items.filter(item=>!CodexRelations.family(safeRef,item));
    }
    if(typeof CodexMentions!=='undefined')CodexMentions.categories(safeRef).forEach(add);
    // Merge categories sharing the same key/group while preserving priority.
    const merged = [];
    categories.filter(entry=>entry.items.length).forEach(entry => {
      const existing = merged.find(row => row.key === entry.key && row.group === entry.group && row.title === entry.title);
      if (existing) existing.items = dedupe([...existing.items,...entry.items]);
      else merged.push(entry);
    });
    const uniqueRecords = new Set();
    let aliasCount = 0;
    merged.forEach(entry => entry.items.forEach(item => item.alias ? aliasCount++ : uniqueRecords.add(keyFor(item.type,item.id))));
    const semanticCounts=Object.fromEntries(['recorded','context','reference','suggestion'].map(kind=>[kind,new Set(merged.filter(entry=>entry.semantics===kind).flatMap(entry=>entry.items.filter(item=>!item.alias).map(item=>keyFor(item.type,item.id)))).size]));
    const result = {
      ref:safeRef, record, name:refName, categories:merged,
      totalRecords:uniqueRecords.size, semanticCounts, aliasCount, totalCategories:merged.length,
      currentCount:new Set(merged.filter(entry=>entry.group!=='past').flatMap(entry=>entry.items.filter(item=>!item.alias).map(item=>keyFor(item.type,item.id)))).size,
      pastCount:new Set(merged.filter(entry=>entry.group==='past').flatMap(entry=>entry.items.filter(item=>!item.alias).map(item=>keyFor(item.type,item.id)))).size
    };
    connectionCache.set(cacheKey,result);
    return result;
  };

  const originalInvalidate = Utils.invalidateDerivedCaches?.bind(Utils);
  if (originalInvalidate) Utils.invalidateDerivedCaches = function(...args) {
    connectionCache.clear();
    return originalInvalidate(...args);
  };

  /* ---- v40.20 render layer ----------------------------------------------
     One visual language for every Connections surface. The resolver above is
     unchanged; everything below only decides how its output is drawn.

     Hierarchy is now flat and semantic. Categories are bucketed into four
     fixed groups, each with one accent colour used identically in the hub,
     the explorer, DM dossiers and Admin profiles:
       Direct ties   (brass)  — family, romance, command, home links
       In the story  (lagoon) — people/ships/quests sharing this record's world
       Mentions      (violet) — note references in either direction
       Past & fallen (slate)  — dead, completed, sunk, historical
     Opening the hub shows real records immediately (no second layer of
     collapsed accordions); only Past & fallen stays folded by default. */

  const TYPE_TAGS = {
    npc:'NPC', quest:'Quest', ship:'Ship', event:'Event', location:'Place',
    placeName:'Place', map:'Chart', mapPin:'Marker', locationView:'View',
    pc:'Character', player:'Character', holding:'Holding'
  };
  const GROUPS = {
    direct:{ label:'Recorded ties', hint:'Relationships and recorded fields' },
    story:{ label:'In the story', hint:'Shares this record’s places and plots' },
    reference:{ label:'Description references', hint:'Named in text; does not confirm a relationship' },
    suggestion:{label:'Suggestions',hint:'Unconfirmed matches from names or statuses'},
    past:{ label:'Archived entries', hint:'Entry status only; relationships may still be active' }
  };
  const GROUP_ORDER = ['direct','story','reference','past','suggestion'];
  const groupRank = group => { const at = GROUP_ORDER.indexOf(group); return at < 0 ? GROUP_ORDER.length : at; };
  const orderedCategories = data => (data.categories || []).slice().sort((a,b) => groupRank(a.group) - groupRank(b.group));

  // The Connections mark: two interlocked shackle links drawn in the same
  // stroke style as the bottom-nav icons. One glyph everywhere the feature
  // appears — hub row, explorer button, chart toolbar and marker sheet.
  Components.connectionsGlyph = function(cls='') {
    return `<svg class="cxn-glyph${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="2.9" y="5.7" width="11.9" height="8.6" rx="4.3"></rect><rect x="9.2" y="9.7" width="11.9" height="8.6" rx="4.3"></rect></svg>`;
  };

  const itemOpen = item => item.open || `App.openCodexReference('${Utils.esc(item.type)}','${Utils.esc(item.id)}')`;
  const itemGlyph = item => TYPE_META[item.type]?.glyph || '?';
  const chip = (label, className='') => label ? `<span class="chip${className ? ` ${className}` : ''}">${Utils.esc(label)}</span>` : '';
  const connectionImageSrc = item => {
    const record = item?.record;
    if (!record) return '';
    if(CodexEntries.types[item.type])return CodexEntries.image(item.type,record,'connection');
    if (item.type === 'placeName') return Components.locationImageSrc?.(record, true) || '';
    if (item.type === 'locationView') return ImageCache.resolve('placeGallery', record) || '';
    if (item.type === 'holding') {
      const linked = Components.holdingReference?.(record)?.record;
      if (!linked) return '';
      return String(record.kind || '').toLowerCase() === 'ship'
        ? (ImageCache.resolveAlt('shipFlags', linked, 'flagImageUrl') || ImageCache.resolve('ships', linked) || '')
        : (Components.locationImageSrc?.(linked, true) || '');
    }
    return '';
  };
  const connectionMeta = item => {
    const record = item?.record;
    if (!record) return item.kind || '';
    if (item.type === 'npc') return [record.job, Utils.tidyLocation(record.location)].filter(Boolean).join(' · ') || 'NPC';
    if (item.type === 'quest') return [CodexEntries.giverName(record), Utils.tidyLocation(record.location)].filter(Boolean).join(' · ') || 'Quest';
    if (item.type === 'ship') return Utils.tidyLocation(record.homePort) ? `Home port: ${Utils.tidyLocation(record.homePort)}` : 'Ship';
    if (item.type === 'event') return typeof Calendar !== 'undefined' ? `${Calendar.formatARShort(record.day)} · Day ${record.day}` : `Day ${record.day || '?'}`;
    if (item.type === 'location' || item.type === 'placeName') return Utils.tidyLocation(record.region) || 'Place';
    if (item.type === 'locationView') return record.location?.name || 'Location view';
    if (item.type === 'map') return record.chartType === 'world' ? 'World chart' : 'Place chart';
    if (item.type === 'pc') return [record.charClass, record.level ? `Level ${record.level}` : ''].filter(Boolean).join(' · ') || 'Character';
    if (item.type === 'player') return `Played by ${record.name || 'Unknown player'}`;
    if (item.type === 'holding') return record.kind || 'Holding';
    if (item.type === 'mapPin') return record.map?.name || 'Chart marker';
    return item.kind || '';
  };
  // Every record state chip in one list, so the compact tile can distil it
  // into a single status dot while the explorer shows the full chip row.
  const statusChipList = item => {
    const record = item?.record;
    if (!record) return [];
    const rows = [];
    if (item.type === 'npc') {
      const dead = /^dead$/i.test(record.status || '');
      rows.push({ label:record.attitude || 'Unknown', cls:Utils.attitudeChipClass(record.attitude, dead) });
      rows.push({ label:record.status || 'Unknown', cls:dead ? 'danger' : /^alive$/i.test(record.status || '') ? 'ok' : 'warn' });
    } else if (item.type === 'quest') {
      const status = record.status || 'Unknown';
      rows.push({ label:status, cls:/^active$/i.test(status) ? 'ok' : /hidden|secret/i.test(status) ? 'danger' : /^completed$/i.test(status) ? '' : 'warn' });
    } else if (item.type === 'ship') {
      const status = record.status || 'Unknown';
      const relation = record.relation || 'Unknown';
      rows.push({ label:status, cls:/sunk|wrecked|destroyed/i.test(status) ? 'danger' : /active|captured/i.test(status) ? 'ok' : /missing|squibbed/i.test(status) ? 'warn' : '' });
      rows.push({ label:relation, cls:/owned|allied|friendly/i.test(relation) ? 'ok' : /hostile|enemy/i.test(relation) ? 'danger' : /suspicious/i.test(relation) ? 'warn' : '' });
    } else if (item.type === 'event') {
      rows.push({ label:record.completed ? 'Completed' : 'Upcoming', cls:record.completed ? '' : 'ok' });
      if (record.secret) rows.push({ label:'Secret', cls:'danger' });
    } else if (item.type === 'location' || item.type === 'placeName') {
      rows.push({ label:record.kind || 'Place', cls:'' });
    } else if (item.type === 'map') {
      rows.push({ label:record.chartType === 'world' ? 'World' : 'Place chart', cls:'' });
    } else if (item.type === 'locationView') {
      rows.push({ label:'Location view', cls:'' });
    } else if (item.type === 'pc') {
      rows.push({ label:/^retired$/i.test(record.outcome || '') ? 'Retired' : 'Dead', cls:'danger' });
    } else if (item.type === 'player') {
      rows.push({ label:'Player Character', cls:'ok' });
    } else if (item.type === 'holding') {
      rows.push({ label:record.status || record.kind || 'Holding', cls:/active|owned|allied/i.test(record.status || '') ? 'ok' : /lost|destroyed|hostile/i.test(record.status || '') ? 'danger' : '' });
    } else if (item.type === 'mapPin') {
      rows.push({ label:record.pin?.type || 'Marker', cls:'' });
    }
    return rows.filter(row => row.label);
  };
  const connectionChips = item => statusChipList(item).map(row => chip(row.label, row.cls)).join('');
  const statusDot = item => {
    const rows = statusChipList(item);
    const primary = rows.find(row => /danger|warn|ok/.test(row.cls || ''));
    if (!primary) return '';
    const tone = /danger/.test(primary.cls) ? 'danger' : /warn/.test(primary.cls) ? 'warn' : 'ok';
    return `<i class="cxn-status-dot is-${tone}" title="${Utils.esc(rows.map(row => row.label).join(' · '))}"></i>`;
  };
  const connectionMuted = item => {
    const record = item?.record;
    if (!record) return false;
    if (item.type === 'pc') return true;
    if (item.type === 'npc') return /^dead$/i.test(record.status || '');
    if (item.type === 'quest') return /^(?:completed|failed)$/i.test(record.status || '');
    if (item.type === 'event') return record.completed === true;
    if (item.type === 'ship') return /^(?:sunk|squibbed|wrecked|destroyed|retired)$/i.test(record.status || '');
    return false;
  };
  Components.codexConnectionItem = function(item,{full=false}={}) {
    if (item.alias) return `<span class="codex-connection-alias">${Utils.esc(item.name)}</span>`;
    const search = Utils.codexMentionKey(`${item.name} ${item.kind} ${item.status} ${item.reason} ${item.excerpt}`);
    const src = connectionImageSrc(item);
    const avatar = src ? `<span class="codex-connection-avatar type-${Utils.esc(item.type)}${src ? ' has-image' : ''}" aria-hidden="true">${src ? `<img src="${Utils.esc(src)}" alt="" loading="lazy" decoding="async">` : Utils.esc(itemGlyph(item))}${statusDot(item)}</span>` : '';
    const meta = connectionMeta(item);
    const line2 = full ? meta : (item.reason || meta);
    const tag = TYPE_TAGS[item.type] || item.kind || 'Record';
    const muted = connectionMuted(item);
    const chips = full ? connectionChips(item) : '';
    const fullBits = full
      ? `${chips ? `<span class="codex-connection-status-chips">${chips}</span>` : ''}${item.reason ? `<em>${Utils.esc(item.reason)}</em>` : ''}${item.excerpt ? `<span class="codex-connection-excerpt">${Utils.esc(item.excerpt)}</span>` : ''}`
      : '';
    return `<button type="button" class="codex-connection-item type-${Utils.esc(item.type)}${muted ? ' is-muted-record' : ''}" data-connection-search="${Utils.esc(search)}" onclick="${itemOpen(item)}">
      ${avatar}
      <span class="codex-connection-copy"><span class="cxn-item-line"><b>${Utils.esc(item.name)}</b><span class="cxn-type-tag type-${Utils.esc(item.type)}">${Utils.esc(tag)}</span></span>${line2 ? `<small>${Utils.esc(line2)}</small>` : ''}${fullBits}</span>
      <span class="codex-connection-chevron" aria-hidden="true">›</span>
    </button>`;
  };

  // One category = one flat "cluster": a small labelled eyebrow followed by
  // its records, capped in the hub with a deep link into the explorer.
  const clusterHtml = (ref, entry, options={}) => {
    const full = !!options.full;
    const limit = Number.isFinite(options.limit) ? options.limit : 3;
    // v44.25: every row is drawn; past the first few they wait behind "Show N more",
    // which reveals them here in one tap (it used to open the full view, which
    // then folded them again behind another "Show more").
    const fold = !full && entry.items.length > limit + 1;
    const aliases = entry.items.every(item => item.alias);
    const rows = entry.items.map((item, i) => {
      const html = Components.codexConnectionItem(item,{full});
      return fold && i >= limit ? `<div class="cxn-row-hidden">${html}</div>` : html;
    }).join('');
    const hiddenCount = fold ? entry.items.length - limit : 0;
    const more = hiddenCount > 0
      ? `<button type="button" class="cxn-more" onclick="this.previousElementSibling.querySelectorAll('.cxn-row-hidden').forEach(r=>r.classList.remove('cxn-row-hidden'));this.remove()">Show ${hiddenCount} more</button>`
      : '';
    // v41.76: collapsible. A long category starts closed so one big group no
    // longer buries everything under it.
    const startOpen = false;
    return `<details class="cxn-cluster" data-connection-category="${Utils.esc(entry.key)}" data-connection-group="${Utils.esc(entry.group)}"${startOpen ? ' open' : ''}>
      <summary class="cxn-cluster-head"><span>${Utils.esc(entry.title)}</span><small>${entry.items.length}</small></summary>
      ${entry.description ? `<p class="cxn-evidence-label">${Utils.esc(entry.description)}</p>` : ''}<div class="cxn-items${aliases ? ' is-aliases' : ''}">${rows}</div>${more}
    </details>`;
  };
  const groupCount = entries => new Set(entries.flatMap(entry=>entry.items.map(item=>item.alias ? `alias:${item.name}` : keyFor(item.type,item.id)))).size;
  const sectionHtml = (ref, group, entries, options={}) => {
    const total = groupCount(entries);
    const meta = GROUPS[group] || { label:'Connections', hint:'' };
    // Recorded reasons share a target row; description passages stay independent.
    const combined = new Map();
    if(group === 'direct') entries.forEach(entry=>entry.items.forEach(item=>{
      const key=item.alias?'alias:'+item.name:keyFor(item.type,item.id);
      if(!combined.has(key))combined.set(key,{...item,reasons:[],sources:[]});
      const row=combined.get(key);row.reasons.push(item.reason||entry.title);row.sources.push(entry.title+': '+(item.reason||entry.description||'Recorded field'));
    }));
    const facts=group==='direct'&&typeof CodexRelations!=='undefined'?CodexRelations.forRef(ref):[];
    const plain=text=>String(text||'').replace(/^(Recorded |Manually linked )/i,'').replace(/^romance$/i,'Romantic partner').replace(/^partner$/i,'Romantic partner');
    const currentName=CodexEntries.name(ref.type,CodexEntries.get(ref.type,ref.id));
    let clusters='';
    if(group==='direct'){
      const buckets=new Map();
      for(const item of combined.values()){
        const related=facts.filter(f=>[keyFor(f.source.type,f.source.id),keyFor(f.target.type,f.target.id)].includes(keyFor(item.type,item.id)));
        const groups=new Map();
        for(const fact of related){const forward=keyFor(fact.source.type,fact.source.id)===keyFor(ref.type,ref.id),label=plain(forward?fact.definition.label:fact.definition.inverse),opposite=plain(forward?fact.definition.inverse:fact.definition.label),name=fact.definition.group||(['family','sibling','parent'].includes(fact.role)?'Family':fact.role==='partner'?'Personal':'Roles');
          let explanation=(/^Romantic partner$/i.test(opposite)?'Romantic partner of':opposite)+' '+currentName;
          if(fact.role==='captain')explanation=forward?'Captain of '+currentName:'Captained by '+currentName;
          if(fact.role==='commodore')explanation=forward?'Commodore of '+currentName:'Commanded by '+currentName;
          if(['member','playerMember'].includes(fact.role))explanation=forward?'Member of '+currentName:currentName+' is a member of '+item.name;
          if(fact.role==='leader')explanation=forward?'Leader of '+currentName:'Led by '+currentName;
          if(fact.role==='giver')explanation=forward?'Quest given by '+item.name:'Quest given by '+currentName;
          if(!groups.has(name))groups.set(name,{reasons:[],why:[]});groups.get(name).reasons.push(label);groups.get(name).why.push(explanation);
        }
        if(!groups.size){const reasons=[...new Set(item.reasons.map(plain))],text=reasons.join(' · '),name=/family|sibling|parent|child|guardian|ward/i.test(text)?'Family':/romantic|partner|spouse|romance/i.test(text)?'Personal':/ally|rival|friend|mentor|student/i.test(text)?'Social':'Roles';
          groups.set(name,{reasons,why:reasons.map(reason=>/^Romantic partner$/i.test(reason)?'Romantic partner of '+currentName:reason+' · '+currentName)});
        }
        for(const [name,value] of groups){if(!buckets.has(name))buckets.set(name,[]);buckets.get(name).push({...item,reason:[...new Set(value.reasons)].join(' · '),why:[...new Set(value.why)]});}
      }
      for(const name of ['Family','Personal','Social','Roles']){const rows=buckets.get(name);if(!rows?.length)continue;clusters+=`<details class="cxn-cluster" data-connection-category="recorded-${name.toLowerCase()}" data-connection-group="direct"><summary class="cxn-cluster-head"><span>${name}</span><small>${rows.length}</small></summary><div class="cxn-items cxn-recorded-list">${rows.slice(0,options.full?undefined:8).map(item=>`<div>${Components.codexConnectionItem(item,options)}<details class="cxn-provenance"><summary aria-label="Why connected" title="Why connected">ⓘ</summary><ul>${item.why.map(text=>`<li>${Utils.esc(text)}</li>`).join('')}</ul></details></div>`).join('')}</div>${!options.full&&rows.length>8?'<p class="cxn-evidence-label">Use Search &amp; filter for all connections.</p>':''}</details>`;}
    }else if(group==='past'){
      const archived=new Map();for(const entry of entries)for(const item of entry.items){const status=String(item.record?.status||item.status||'').toLowerCase();const name=item.type==='npc'?'Dead NPCs':item.type==='quest'?(/failed/.test(status)?'Failed quests':'Completed quests'):item.type==='ship'?(/squib/.test(status)?'Squibbed ships':'Sunk ships'):['player','pc'].includes(item.type)?(/retired/.test(status)?'Retired characters':'Dead characters'):item.type==='event'?'Completed events':'Other archived records';if(!archived.has(name))archived.set(name,new Map());archived.get(name).set(keyFor(item.type,item.id),item);}
      clusters=[...archived].map(([title,items])=>clusterHtml(ref,{key:'archive-'+title.toLowerCase().replace(/ /g,'-'),title,group:'past',items:[...items.values()]},options)).join('');
    }else clusters=entries.map(entry=>clusterHtml(ref,entry,options)).join('');

    const head = `<span class="cxn-section-title"><b>${Utils.esc(meta.label)}</b><small>${Utils.esc(meta.hint)}</small></span><span class="cxn-section-count">${total}</span>`;
    return `<details class="cxn-section tone-${Utils.esc(group)}" data-connection-section="${Utils.esc(group)}"><summary class="cxn-section-head">${head}</summary><div class="cxn-section-body">${clusters}</div></details>`;
  };
  const sectionsHtml = (data, options={}) => {
    const buckets = new Map();
    orderedCategories(data).forEach(entry => {
      if (!buckets.has(entry.group)) buckets.set(entry.group, []);
      buckets.get(entry.group).push(entry);
    });
    return [...buckets.entries()].map(([group, entries]) => sectionHtml(data.ref, group, entries, options)).join('');
  };
  Components.codexConnectionGroup = (ref, entry, options={}) => clusterHtml(ref, entry, options);
  Components.codexConnectionGroups = function(ref, options={}) {
    const data = Utils.codexConnectionData(ref);
    if (!data.categories.length) return '';
    return `<div class="cxn-sections">${sectionsHtml(data, options)}</div>`;
  };

  const hubSubtitle = data => {
    const c=data.semanticCounts||{},parts=[];
    if(c.recorded)parts.push(c.recorded+' recorded');
    if(c.context)parts.push(c.context+' nearby');
    if(c.reference)parts.push(c.reference+(c.reference===1?' reference':' references'));
    if(c.suggestion)parts.push(c.suggestion+' suggested');
    if(data.aliasCount)parts.push(data.aliasCount+' aliases');
    return parts.join(' · ')||'No visible connections yet';
  };
  // The closed row previews real faces instead of abstract dot badges:
  // portraits, flags and chart art make "who is connected" legible at a
  // glance, with a +N spill count.
  const facepileHtml = data => {
    const pool = [];
    const seen = new Set();
    orderedCategories(data).forEach(entry => {
      if (entry.group === 'past') return;
      entry.items.forEach(item => { const key=keyFor(item.type,item.id); if (!item.alias && !seen.has(key)) {seen.add(key);pool.push({ item, src:connectionImageSrc(item) });} });
    });
    if (!pool.length) return '';
    const faces = pool.filter(row => row.src).slice(0, 4);
    if (!faces.length) return '';
    const extra = pool.length - faces.length;
    const rendered = faces.map(({item, src}) =>
      `<span class="cxn-face type-${Utils.esc(item.type)}">${src ? `<img src="${Utils.esc(src)}" alt="" loading="lazy" decoding="async">` : Utils.esc(itemGlyph(item))}</span>`
    ).join('');
    return `<span class="cxn-faces" aria-hidden="true">${rendered}${extra > 0 ? `<span class="cxn-face cxn-face-more">+${extra}</span>` : ''}</span>`;
  };
  Components.codexConnectionsHub = function(ref, options={}) {
    const data = Utils.codexConnectionData(ref);
    if (!data.categories.length) return '';
    const total = data.totalRecords || data.aliasCount;
    return `<section class="codex-connections-wrap" data-codex-connections>
      <details class="codex-connections-hub">
        <summary>
          <span class="cxn-badge" aria-hidden="true">${Components.connectionsGlyph()}</span>
          <span class="codex-connections-title"><b>Connections</b><small>${Utils.esc(hubSubtitle(data))}</small></span>
          ${facepileHtml(data)}
          <span class="cxn-caret" aria-hidden="true"></span>
        </summary>
        <div class="codex-connections-body">
          ${sectionsHtml(data, { limit:Number.isFinite(options.limit) ? options.limit : 3 })}
          ${data.totalRecords ? `<button type="button" class="codex-connections-view-all" onclick="App.openCodexConnections('${Utils.esc(data.ref.type)}','${Utils.esc(data.ref.id)}')">${Components.connectionsGlyph('cxn-glyph-small')}<span>Search &amp; filter all ${total}</span></button>` : ''}
        </div>
      </details>
    </section>`;
  };

  /* ---- Explorer: one place to search, filter and browse everything ----
     v42.59: rebuilt on design/codex-entries/Connections-sheet.html. A search,
     a rail of record TYPES (All, People, Places, Ships, and whichever others
     this record has), then compact sections by how the tie is known:

       Recorded by hand    relationships someone recorded (Family, Personal, Social)
       Through the data    recorded fields — place, giver, captain, membership —
                           and records that share its places and plots
       Mentioned in notes  named in text; a mention never confirms a tie
       Possible matches    unconfirmed suggestions (only when there are any)
       Archived            dead, sunk, completed and retired records, each row
                           saying which — still connected, never dropped

     Rows are the shared compact item (Components.codexConnectionItem) with a
     provenance badge. Long sections show three and "Show N more". */
  const EXPLORER_TYPES = [
    ['people', 'People', ['npc', 'player', 'pc']],
    ['places', 'Places', ['location', 'placeName', 'map', 'mapPin', 'locationView', 'holding']],
    ['ships', 'Ships', ['ship']],
    ['quests', 'Quests', ['quest']],
    ['orgs', 'Organisations', ['org']],
    ['gods', 'Gods', ['god']],
    ['items', 'Items', ['loot', 'playerItem']],
    ['handouts', 'Handouts', ['handout']],
    ['events', 'Events', ['event']]
  ];
  const typeBucket = type => (EXPLORER_TYPES.find(([, , types]) => types.includes(type)) || ['other'])[0];
  const EXPLORER_SECTIONS = [
    ['hand', 'Recorded by hand', 'Recorded'],
    ['data', 'Through the data', ''],
    ['notes', 'Mentioned in notes', 'Mentioned'],
    ['suggest', 'Possible matches', 'Unconfirmed'],
    ['past', 'Archived', '']
  ];
  const sectionFor = entry => entry.group === 'direct' ? (entry.key === 'recorded-roles' ? 'data' : 'hand')
    : entry.group === 'story' ? 'data' : entry.group === 'reference' ? 'notes'
    : entry.group === 'suggestion' ? 'suggest' : entry.group === 'past' ? 'past' : 'data';
  // v44.25: the full view shows eight per section before folding (was three).
  const SHOW_FIRST = 8;
  const explorerRow = (item, section, badge) => {
    const row = Components.codexConnectionItem(item);
    // Archived rows say what happened (Dead, Sunk, Completed); the others say
    // how the tie is known. Inserted before the chevron, inside the row.
    // A tie to a dead or sunk record is still a tie, but the row says so.
    const state = String(item.status || '').split(' · ')[0];
    const past = item.period === 'past' ? state : '';
    const label = section === 'past' ? (state || 'Archived') : [badge, past].filter(Boolean).join(' · ');
    const tagged = label ? row.replace('<span class="codex-connection-chevron"', `<span class="cx-badge cx-badge-${section}">${Utils.esc(label)}</span><span class="codex-connection-chevron"`) : row;
    return `<div class="cx-row" data-cx-type="${typeBucket(item.type)}">${tagged}</div>`;
  };
  App.openCodexConnections = function(type, id, initial='all') {
    const data = Utils.codexConnectionData({type, id});
    if (!data.categories.length) return App.toast('No visible Codex connections were found.');
    const seen = new Set(), sections = new Map(EXPLORER_SECTIONS.map(([key]) => [key, []])), aliases = [];
    for (const entry of orderedCategories(data)) {
      const own = sectionFor(entry);
      for (const item of entry.items) {
        // v48.2: a finished quest is archived however it is tied, or one busy giver fills the page.
        const key = item.type === 'quest' && (own === 'data' || own === 'hand') && QuestGivers.finished(item.record || item) ? 'past' : own;
        if (item.alias) { aliases.push(item.name); continue; }
        // One row per record per section: a record recorded twice (Family and
        // Social) is one row with both reasons, not two.
        const k = `${key}|${item.type}:${item.id}`;
        if (seen.has(k)) { const prev = sections.get(key).find(r => r.type === item.type && r.id === item.id); if (prev && item.reason && !prev.reasons.includes(item.reason)) { prev.reasons.push(item.reason); prev.reason = prev.reasons.join(' · '); } continue; }
        seen.add(k);
        sections.get(key).push({ ...item, reasons: [...(item.reasons || [item.reason]).filter(Boolean)] });
      }
    }
    const all = [...sections.values()].flat();
    const counts = Object.fromEntries(EXPLORER_TYPES.map(([key, , types]) => [key, all.filter(item => types.includes(item.type)).length]));
    const initialValue = String(initial || 'all');
    const startType = initialValue.startsWith('type:') ? initialValue.slice(5) : 'all';
    const rail = [`<button type="button" class="cx-chip${startType === 'all' ? ' active' : ''}" aria-pressed="${startType === 'all'}" data-cx-filter="all" onclick="App.filterCodexConnections(this,'all')">All <span class="cx-chip-count">${all.length}</span></button>`]
      .concat(EXPLORER_TYPES.filter(([key]) => counts[key]).map(([key, label]) => `<button type="button" class="cx-chip${startType === key ? ' active' : ''}" aria-pressed="${startType === key}" data-cx-filter="${key}" onclick="App.filterCodexConnections(this,'${key}')">${label} <span class="cx-chip-count">${counts[key]}</span></button>`)).join('');
    // Opened from a category ("Show all crew", the notes link) the matching
    // section starts open; long sections otherwise start open only when short.
    const fromCategory = initialValue.startsWith('category:') ? data.categories.find(entry => entry.key === initialValue.slice(9)) : null;
    const opener = fromCategory ? sectionFor(fromCategory)
      : initialValue.startsWith('group:') ? ({ reference:'notes', direct:'hand', story:'data', past:'past', suggestion:'suggest' })[initialValue.slice(6)] : '';
    const sectionHtml = EXPLORER_SECTIONS.map(([key, title, badge]) => {
      const rows = sections.get(key);
      if (!rows.length) return '';
      const open = opener ? opener === key : (key === 'hand' || key === 'data');
      const body = rows.map(item => explorerRow(item, key, badge)).join('');
      return `<details class="cx-section cx-section-${key}" data-cx-section="${key}" ${open ? 'open' : ''}>
        <summary class="cx-section-head"><span class="cx-section-title">${Utils.esc(title)}</span><span class="cx-section-count">${rows.length}</span><span class="cx-caret" aria-hidden="true"></span></summary>
        ${key === 'notes' ? '<p class="cx-section-note">Named in text. A mention does not confirm a relationship.</p>' : ''}
        <div class="cx-rows">${body}</div>
        <button type="button" class="cx-more" hidden onclick="App.expandCodexConnections(this)"></button>
      </details>`;
    }).join('');
    const aliasHtml = aliases.length ? `<p class="cx-aliases"><span>Also known as</span> ${aliases.map(name => `<span class="codex-connection-alias">${Utils.esc(name)}</span>`).join(' ')}</p>` : '';
    const body = `<div class="codex-connection-explorer cx-explorer" data-active-filter="${Utils.esc(startType)}">
      <div class="cx-tools">
        <div class="search-line"><input type="search" placeholder="Search these ${all.length} connections" aria-label="Search these connections" autocomplete="off" oninput="App.searchCodexConnections(this)"><button type="button" class="search-clear" aria-label="Clear connection search" onclick="this.previousElementSibling.value='';App.searchCodexConnections(this.previousElementSibling)">×</button></div>
        <div class="cx-type-rail" role="toolbar" aria-label="Connection types">${rail}</div>
      </div>
      ${aliasHtml}
      <div class="cx-sections">${sectionHtml}</div>
      <div class="empty empty-compact codex-connection-no-results" hidden>No connections match.</div>
    </div>`;
    App.openSheet(`Connections · ${data.name}`, body);
    document.getElementById('modal')?.classList.add('cx-modal');
    requestAnimationFrame(() => {
      const explorer = document.querySelector('.cx-explorer');
      if (explorer) App.applyCodexConnectionFilters(explorer);
    });
  };
  App.filterCodexConnections = function(button, filter) {
    const explorer = button?.closest('.codex-connection-explorer');
    if (!explorer) return;
    explorer.dataset.activeFilter = filter || 'all';
    explorer.querySelectorAll('[data-cx-filter]').forEach(chip => { const on = chip === button; chip.classList.toggle('active', on); chip.setAttribute('aria-pressed', String(on)); });
    App.applyCodexConnectionFilters(explorer);
  };
  App.searchCodexConnections = function(input) {
    const explorer = input?.closest('.codex-connection-explorer');
    if (!explorer) return;
    explorer.dataset.search = Utils.codexMentionKey(input.value || '');
    const clear = input.nextElementSibling;
    if (clear) clear.classList.toggle('visible', !!input.value);
    App.applyCodexConnectionFilters(explorer);
  };
  App.expandCodexConnections = function(button) {
    const section = button?.closest('.cx-section');
    if (!section) return;
    section.dataset.expanded = '1';
    App.applyCodexConnectionFilters(section.closest('.codex-connection-explorer'));
  };
  // Type and search narrow the rows; a section with nothing left hides, and
  // "Show N more" counts only what the filters let through.
  App.applyCodexConnectionFilters = function(explorer) {
    if (!explorer) return;
    const filter = String(explorer.dataset.activeFilter || 'all');
    const query = String(explorer.dataset.search || '');
    let visible = 0;
    explorer.querySelectorAll('.cx-section').forEach(section => {
      const rows = [...section.querySelectorAll('.cx-row')];
      const matches = rows.filter(row => (filter === 'all' || row.dataset.cxType === filter)
        && (!query || String(row.querySelector('[data-connection-search]')?.dataset.connectionSearch || row.textContent).includes(query)));
      const limit = section.dataset.expanded === '1' || query || matches.length <= SHOW_FIRST + 1 ? Infinity : SHOW_FIRST;
      rows.forEach(row => { row.hidden = true; });
      matches.forEach((row, i) => { row.hidden = i >= limit; });
      const count = section.querySelector('.cx-section-count');
      if (count) count.textContent = matches.length;
      const more = section.querySelector('.cx-more');
      const rest = matches.length - Math.min(matches.length, limit);
      if (more) { more.hidden = rest <= 0; more.textContent = `Show ${rest} more`; }
      section.hidden = !matches.length;
      if (query && matches.length) section.open = true;
      visible += matches.length;
    });
    const empty = explorer.querySelector('.codex-connection-no-results');
    if (empty) empty.hidden = visible > 0;
  };

  // Remove the old tall relationship sections. Their data now appears in the
  // shared compact hub appended by the existing Codex wrappers.
  Components.familySection = () => '';
  Components.romanceSection = () => '';
  Components.shipRoleSection = () => '';
  Components.playerCaptaincySection = () => '';
  Components.playerCommodoreSection = () => '';
  Components.characterShipRoleSections = () => '';
  Components.codexBacklinkSection = ref => Components.codexConnectionsHub(ref);
  Components.playerProfileRelationshipOverview = r => Components.codexConnectionsHub({type:'player',id:r.id},{limit:3}) || '<div class="empty empty-compact">No visible related Codex records yet.</div>';

  // DM dossiers use exactly the same resolver and cards as normal profiles.
  const oldPlayerDossierConnections = Utils.playerDossierConnections;
  Utils.playerDossierConnections = function(r) {
    const old = typeof oldPlayerDossierConnections === 'function' ? oldPlayerDossierConnections(r) : {};
    const data = Utils.codexConnectionData({type:'player',id:r.id});
    return { ...old, total:data.totalRecords, connectionData:data };
  };
  Components.characterConnections = r => Components.codexConnectionsHub({type:'player',id:r.id},{limit:4}) || '<div class="empty empty-compact dossier-no-connections">No visible character connections.</div>';

  // The Codex overview count now reflects the same deduplicated, visible set.
  Utils.codexConnectionCount = row => Utils.codexConnectionData({type:row.type,id:row.id}).totalRecords;

  // Holdings were not part of the original backlink wrapper list. Add the
  // shared hub once, without changing the operational Holding card itself.
  const originalHoldingDetail = Components.holdingDetailCard;
  if (typeof originalHoldingDetail === 'function') Components.holdingDetailCard = function(record,...args) {
    const html = originalHoldingDetail.call(Components,record,...args);
    const section = Components.codexConnectionsHub({type:'holding',id:record.id});
    if (!section || String(html).includes('data-codex-connections')) return html;
    const close = String(html).lastIndexOf('</article>');
    return close >= 0 ? `${html.slice(0,close)}${section}${html.slice(close)}` : `${html}${section}`;
  };
})();

