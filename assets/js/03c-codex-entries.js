/* Shared persistent-entry adapters. Virtual places/markers keep their specialised resolvers. */
const CodexEntries = {
  types: {
    loot:{collection:'loot',label:'Ship items',singular:'Ship item',glyph:'◇',screen:'treasure',form:'loot',open:'openLoot',media:'loot',text:r=>r.note||''},
    playerItem:{collection:'playerItems',label:'Player items',singular:'Player item',glyph:'◇',screen:'treasure',form:'playerItem',open:'openPlayerItem',media:'playerItems',text:r=>r.note||''},
    quest:{collection:'quests',label:'Quests',singular:'Quest',glyph:'Q',screen:'quests',form:'quest',open:'openQuest',name:r=>r.title,text:r=>`${r.giver||''}\n${r.notes||''}`},
    npc:{collection:'npcs',label:'NPCs',singular:'NPC',glyph:'N',screen:'npcs',form:'npc',open:'openNpc',media:'npcs'},
    ship:{collection:'ships',label:'Ships',singular:'Ship',glyph:'S',screen:'ships',form:'ship',open:'openShip',media:'ships'},
    event:{collection:'timeEvents',label:'Events',singular:'Event',glyph:'◷',screen:'calendar',form:'timeEvent',open:'openTimeEvent'},
    location:{collection:'locations',label:'Places',singular:'Place',glyph:'P',screen:'maps',form:'location',open:'openLocation',media:'locations',text:r=>r.summary||''},
    map:{collection:'maps',label:'Charts',singular:'Chart',glyph:'M',screen:'maps',form:'map',media:'maps'},
    pc:{collection:'pcs',label:'Characters',singular:'Character',glyph:'†',screen:'npcs',form:'pc',open:'openPc',media:'pcs',text:r=>`${r.reason||''}\n${r.notes||''}`},
    player:{collection:'roster',label:'Characters',singular:'Player character',glyph:'PC',screen:'admin',open:'openRosterProfile',name:r=>r.character||r.name},
    handout:{collection:'handouts',label:'Handouts',singular:'Handout',glyph:'H',screen:'codex',form:'handout',open:'openHandout',media:'handouts'},
    org:{collection:'orgs',label:'Organisations',singular:'Organisation',glyph:'⚑',screen:'codex',form:'org',open:'openOrg',media:'orgs'},
    god:{collection:'gods',label:'Gods',singular:'God',glyph:'☉',screen:'codex',form:'god',open:'openGod',media:'gods',text:r=>r.description||''}   // v42.63, 91-gods.js
  },
  records(type) {
    const meta=this.types[type];if(!meta)return [];
    const rows=type==='player'?App.rosterEntries():(state[meta.collection]||[]);
    return rows.filter(r=>r && (type!=='player'||r.role!=='dm'));
  },
  get(type,id){
    const meta=this.types[type],want=String(id);if(!meta)return null;
    return (type==='player'?App.rosterEntries():(state[meta.collection]||[])).find(r=>r&&String(r.id)===want&&(type!=='player'||r.role!=='dm'))||null;
  },
  visible(type,record){return !!record && (typeof Utils.canViewSecret!=='function'||Utils.canViewSecret(record));},
  name(type,record){return String(this.types[type]?.name?.(record)||record?.name||'').trim();},
  text(type,record){if(!record)return '';return this.types[type]?.text?.(record) ?? record.notes ?? '';},
  image(type,record,context='reader'){
    if(!this.visible(type,record))return '';
    // v49.6: 'reader' is the picture itself, to look at; anything else is a face or a thumbnail.
    const whole=context==='reader';
    if(type==='player'){const photo=App.rosterPrimaryPhoto?.(record);return photo?ImageCache[whole?'resolve':'small']('roster',photo):'';}
    if(type==='location')return Components.locationImageSrc?.(record,!whole)||ImageCache.resolve('locations',record)||'';
    if(type==='ship'&&context==='connection')return ImageCache.resolveAlt('shipFlags',record,'flagImageUrl')||ImageCache.resolve('ships',record)||'';
    const kind=this.types[type]?.media;return kind?ImageCache[whole?'resolve':'small'](kind,record)||'':'';
  },
  open(type,id){
    const meta=this.types[type],record=this.get(type,id);
    if(!this.visible(type,record))return App.toast('That entry is unavailable.');
    if(type==='map'){Modal.close();return MapEditor.open(id);}
    if(meta?.open && typeof App[meta.open]==='function')return App[meta.open](id);
    return App.toast('That entry is unavailable.');
  },
  // v48.2: a quest's giver as this person may read it: a linked entry they can't see is never named.
  giverName(q){
    const ref=q?.giverRef,rec=ref&&this.types[ref.type]?this.get(ref.type,ref.id):null;
    return !rec?String(q?.giver||''):this.visible(ref.type,rec)?this.name(ref.type,rec):'';
  },
  mergeSelection(type,existingIds,selectedIds){
    // A form only offers visible endpoints. Preserve links it cannot edit.
    return [...new Set([...(Array.isArray(existingIds)?existingIds:[]).map(String).filter(id=>!this.visible(type,this.get(type,id))),
      ...(selectedIds||[]).map(String).filter(id=>this.visible(type,this.get(type,id)))])];
  },
  mentions(type,record){
    const name=this.name(type,record);
    return [...new Set([name,...(Array.isArray(record.aliases)?record.aliases:[]),...(type==='player'?[record.name,record.character]:[])].filter(Boolean).map(String))];
  }
};
