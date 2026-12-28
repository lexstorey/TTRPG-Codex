/* web-v45.5: deleting a campaign, its 30-day cloud backup, and importing a
   backup as a new campaign (design/structure step 9; PLAN D31, D31a, D32).

   Deleting (DM or dev mode, never the first campaign):
     1. type the campaign's name, 2. type the alphabet, 3. "Are you sure you
     want to delete all campaign files for [name]?"
   Then, in this order, each step only if the one before worked:
     a. the whole campaign row is copied to `__trash:<slug>` in the same
        table (ids starting "__" can't be campaign slugs), with its registry
        entry, who deleted it and when;
     b. the copy is read back and compared; if it isn't there, nothing else
        happens;
     c. the campaign's own row is overwritten with a marker
        ({ __deleted: true }): production's anon role can update rows but
        has no delete policy (tools/sync/schema.sql), so the row can't go;
     d. the campaign leaves the campaign list (registry);
     e. this device's own copies of it are removed (localStorage keys and
        the IndexedDB mirror). Backups are never kept on a device.
   Pictures stay in Storage under <slug>/ for the 30 days, so a restore
   brings them back.

   Any device that still has the campaign open sees the marker (realtime, a
   pull, or the conflict a save then meets) and stops: it shows "This
   campaign was deleted" and never saves again, so it can't write the old
   campaign back over the marker.

   The deleted list (Settings › Switch campaign, dev mode): each backup
   with its days left and Restore. Opening the list removes backups older
   than 30 days: their pictures (Storage allows anon deletes), then the row
   (deleted if the table allows it, otherwise emptied to a "purged"
   marker). Nothing runs on a schedule; for that, see
   design/structure/REUSE.md › Deleting after 30 days (pg_cron).

   Import as a new campaign (DM or dev): name, short name and password as
   for Create a campaign, plus the backup file. The campaign is registered,
   the file waits in this device's IndexedDB (only until it is used), and
   the first time that campaign opens here 10's restoreBackupData() fills
   it, then the file is removed.

   CampaignVault.backend is the only thing that talks to Supabase; a check
   replaces it with an in-memory one. */
(()=>{
 const TABLE='shackles_campaign_state',TRASH='__trash:',KEEP_DAYS=30,DAY=86400000;
 const ALPHABET='abcdefghijklmnopqrstuvwxyz';
 let sb=null;
 const supa=()=>{if(sb)return sb;if(!window.supabase?.createClient||!DEFAULT_CLOUD_URL||!DEFAULT_CLOUD_KEY)return null;try{sb=window.supabase.createClient(DEFAULT_CLOUD_URL,DEFAULT_CLOUD_KEY);}catch(e){sb=null;}return sb;};
 const folders=slug=>CAMPAIGN_IMAGE_FOLDERS.map(kind=>`${slug}/${kind}`);

 const supabaseBackend={
  available:()=>!!supa(),
  async getRow(id){const {data,error}=await supa().from(TABLE).select('id,data,updated_at').eq('id',id).maybeSingle();if(error)throw error;return data||null;},
  async putRow(id,data){const {error}=await supa().from(TABLE).upsert({id,data,updated_at:new Date().toISOString()});if(error)throw error;},
  async listRows(prefix){const {data,error}=await supa().from(TABLE).select('id,data').like('id',`${prefix}%`);if(error)throw error;return data||[];},
  async deleteRow(id){const {error}=await supa().from(TABLE).delete().eq('id',id);if(error)throw error;},
  // Removes every file under a folder, sub-folders included.
  async removeFolder(folder){
   const bucket=supa().storage.from(CLOUD_IMAGE_BUCKET);let removed=0;
   const walk=async path=>{
    for(let guard=0;guard<500;guard++){
     const {data,error}=await bucket.list(path,{limit:100});if(error)throw error;
     const items=data||[],files=items.filter(f=>f.id).map(f=>`${path}/${f.name}`),dirs=items.filter(f=>!f.id).map(f=>`${path}/${f.name}`);
     for(const d of dirs)await walk(d);
     if(!files.length)return;
     const r=await bucket.remove(files);if(r.error)throw r.error;removed+=files.length;
     if(files.length<100)return;
    }
   };
   await walk(folder);return removed;
  },
  async getRegistry(){await App.fetchCampaignRegistry?.();return Campaign.registry();},
  async saveRegistry(rows){if(CLOUD_ON_LOCALHOST&&!DEFAULT_CLOUD_URL)return Campaign.cacheRegistry(rows);return App.saveCampaignRegistry(rows);}
 };

 const V=window.CampaignVault={
  backend:supabaseBackend,
  KEEP_DAYS,
  canDelete(slug=Campaign.slug){return App.isDM()&&Campaign.normalizeSlug(slug)!==LEGACY_CAMPAIGN_SLUG;},
  daysLeft(t,now=Date.now()){return Math.max(0,KEEP_DAYS-Math.floor((now-Date.parse(t.deletedAt||0))/DAY));},

  async deleteCampaign(slug=Campaign.slug){
   slug=Campaign.normalizeSlug(slug);
   if(!App.isDM())throw new Error('Only the DM (or dev mode) can delete a campaign.');
   if(slug===LEGACY_CAMPAIGN_SLUG)throw new Error('The first campaign can’t be deleted.');
   const b=V.backend;if(!b.available())throw new Error('Deleting a campaign needs the cloud. Check the connection and try again.');
   const entry=(await b.getRegistry()).find(r=>r.slug===slug)||Campaign.entry(slug)||{slug,name:slug};
   const row=await b.getRow(slug);
   if(row?.data?.__deleted)throw new Error('That campaign has already been deleted.');
   const now=new Date().toISOString(),by=App.displayName?.(state.settings.playerName)||state.settings.playerName||'';
   await DmPassword.seal(row?.data?.roster); // v48.3: never a readable DM password in the copy
   const trash={kind:'trash',slug,entry,deletedAt:now,deletedBy:by,state:row?.data||null,keepDays:KEEP_DAYS};
   await b.putRow(TRASH+slug,trash);
   const check=await b.getRow(TRASH+slug);
   if(!check?.data||check.data.deletedAt!==now||JSON.stringify(check.data.state)!==JSON.stringify(trash.state))throw new Error('The backup copy couldn’t be confirmed, so nothing was deleted.');
   await b.putRow(slug,{__deleted:true,deletedAt:now,deletedBy:by});
   await b.saveRegistry((await b.getRegistry()).filter(r=>r.slug!==slug));
   V.forgetLocal(slug);
   return trash;
  },

  // Remove this device's copies of a campaign: its localStorage keys
  // (Campaign.localKey: base + "::<slug>") and its IndexedDB mirror.
  forgetLocal(slug){
   const suffix=`::${slug}`;
   try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k&&k.endsWith(suffix))localStorage.removeItem(k);}}catch(e){}
   try{sessionStorage&&Object.keys(sessionStorage).forEach(k=>{if(k.endsWith(suffix))sessionStorage.removeItem(k);});}catch(e){}
   try{const req=indexedDB.open(Store.MIRROR_DB,1);req.onsuccess=()=>{try{const db=req.result;const tx=db.transaction(Store.MIRROR_STORE,'readwrite');tx.objectStore(Store.MIRROR_STORE).delete(`${STORAGE_KEY}${suffix}`);}catch(e){}};}catch(e){}
  },

  // Deleted campaigns still inside their 30 days; older ones are removed.
  async listDeleted(now=Date.now()){
   const b=V.backend;if(!b.available())return [];
   const rows=(await b.listRows(TRASH)).filter(r=>r.data&&r.data.kind==='trash'&&!r.data.restored&&!r.data.purged);
   const keep=[];
   for(const r of rows){
    if(V.daysLeft(r.data,now)>0){keep.push(r.data);continue;}
    try{await V.purge(r.data);}catch(e){console.warn('Could not remove an expired campaign backup',r.id,e);}
   }
   return keep.sort((a,b)=>String(b.deletedAt).localeCompare(String(a.deletedAt)));
  },
  async purge(t){
   const b=V.backend;
   for(const f of folders(t.slug))await b.removeFolder(f);
   try{await b.deleteRow(TRASH+t.slug);}catch(e){await b.putRow(TRASH+t.slug,{kind:'trash',slug:t.slug,purged:true,purgedAt:new Date().toISOString()});}
  },
  async restore(slug){
   slug=Campaign.normalizeSlug(slug);
   if(!devMode)throw new Error('Restoring a campaign needs dev mode.');
   const b=V.backend;const t=(await b.getRow(TRASH+slug))?.data;
   if(!t||t.kind!=='trash'||t.restored||t.purged||!t.state)throw new Error('There is no backup of that campaign to restore.');
   const live=(await b.getRow(slug))?.data;
   if(live&&!live.__deleted)throw new Error('A campaign with that short name is in use again, so the backup wasn’t restored.');
   await DmPassword.seal(t.state.roster); // a copy made before v48.3
   await b.putRow(slug,t.state);
   const reg=await b.getRegistry();
   if(!reg.some(r=>r.slug===slug))await b.saveRegistry(reg.concat([t.entry||{slug,name:slug}]));
   await b.putRow(TRASH+slug,{kind:'trash',slug,restored:true,restoredAt:new Date().toISOString()});
   return t.entry||{slug,name:slug};
  }
 };

 // --- a campaign deleted on another device: stop, never save over it ------
 const deletedHere=()=>{
  if(Store._campaignDeleted)return;Store._campaignDeleted=true;
  // v46.5 (shared/Deleted): the board's card; it blocks the app (no ✕, no backdrop).
  try{Modal.open('This campaign was deleted',`<div class="pp-card pp-notice pp-blocking" data-notice="deleted"><span class="pp-disc">${Components.icon?Components.icon('trash-2',{size:22}):''}</span><h3 class="pp-title">This campaign was deleted</h3><p class="pp-body">${Utils.esc(Campaign.displayName())} was deleted on another device. Nothing from this device will be saved to it. A copy is kept in the cloud for 30 days if it needs to come back.</p><div class="pp-actions"><button type="button" class="pp-btn is-primary is-wide" onclick="Campaign.forget()">Choose another campaign</button></div></div>`);}catch(e){}
 };
 Store.isCampaignDeleted=()=>!!Store._campaignDeleted;
 const apply=Store.applyCloudRow.bind(Store);
 Store.applyCloudRow=function(row,opts){if(row?.data?.__deleted){deletedHere();return false;}return apply(row,opts);};
 const retry=Store._mergeAndRetrySave.bind(Store);
 Store._mergeAndRetrySave=function(row,...a){if(row?.data?.__deleted){deletedHere();return Promise.resolve(false);}return retry(row,...a);};
 const now=Store._saveCloudNow.bind(Store);
 Store._saveCloudNow=function(...a){if(Store._campaignDeleted)return Promise.resolve(false);return now(...a);};

 // --- the three confirmations --------------------------------------------
 // design/settings/Delete: step bars, the text to copy, a progress bar for the
 // alphabet, what comes next, and Cancel at the top left (the ✕ is hidden).
 const STEPS=['Its name','The alphabet','Are you sure'];
 const step=(n,body,next,nextLabel='Next',danger=false,info='')=>{
  Modal.open(`Delete ${Campaign.displayName()}`,`<div class="vault-flow"><ol class="vault-steps" aria-label="Step ${n} of 3">${STEPS.map((t,i)=>`<li class="${i<n-1?'is-done':''}${i===n-1?' is-now':''}"><span></span>${t}</li>`).join('')}</ol>${body}${info?`<div class="vault-info">${info}</div>`:''}</div><div class="form-actions vault-actions"><button class="button ${danger?'danger':'primary'}" id="vaultNext" onclick="${next}"${n<3?' disabled':''}>${nextLabel}</button><button class="button secondary vault-cancel" onclick="Modal.close()">Cancel</button></div>`,'',{replace:n>1});
  const head=document.querySelector('#modal .modal-head'),cancel=document.querySelector('#modal .vault-cancel'),spacer=head&&head.querySelector('.modal-back-spacer');
  if(head&&cancel){if(spacer)spacer.replaceWith(cancel);else head.prepend(cancel);}
 };
 Forms.vaultAlphabet=function(input){
  const v=input.value;let k=0;while(k<v.length&&k<ALPHABET.length&&v[k]===ALPHABET[k])k++;
  const bar=document.getElementById('vaultProgress'),count=document.getElementById('vaultCount');
  if(bar)bar.style.width=`${Math.round(k/ALPHABET.length*100)}%`;
  if(count)count.textContent=`${k} of ${ALPHABET.length}`;
  document.getElementById('vaultNext').disabled=v!==ALPHABET;
 };
 Forms.deleteCampaign=function(){
  if(!App.isDM())return App.toast('Only the DM (or dev mode) can delete a campaign.');
  if(!V.canDelete())return App.toast('The first campaign can’t be deleted.');
  const name=Campaign.displayName();
  step(1,`<h3 class="vault-title">Type its name</h3><p class="vault-help">Deleting removes <b>${Utils.esc(name)}</b> for everyone. Type the name exactly as it’s written.</p><div class="vault-copy">${Utils.esc(name)}</div>
   <div><label for="vaultName">Type the campaign's name</label><input id="vaultName" autocomplete="off" oninput="document.getElementById('vaultNext').disabled=this.value!==${Utils.esc(JSON.stringify(name))}"></div>`,'Forms.deleteCampaignStep2()','Next',false,`Next, you type the alphabet. A cloud copy is kept for ${KEEP_DAYS} days, never on anyone’s phone.`);
 };
 Forms.deleteCampaignStep2=function(){
  if(document.getElementById('vaultName')?.value!==Campaign.displayName())return;
  step(2,`<h3 class="vault-title">Type the alphabet</h3><p class="vault-help">Slow down for a moment. Type every letter, a to z, with no spaces.</p><div class="vault-copy vault-alpha">${ALPHABET}</div>
   <div><label for="vaultAlphabet">The alphabet</label><input id="vaultAlphabet" autocomplete="off" autocapitalize="off" spellcheck="false" oninput="Forms.vaultAlphabet(this)"></div>
   <div class="vault-progress" aria-hidden="true"><span id="vaultProgress" style="width:0%"></span></div><div class="vault-count" id="vaultCount" aria-live="polite">0 of ${ALPHABET.length}</div>`,'Forms.deleteCampaignStep3()','Next',false,`Next, the last step asks: are you sure you want to delete all campaign files for ${Utils.esc(Campaign.displayName())}? A cloud copy is kept for ${KEEP_DAYS} days, never on anyone’s phone.`);
 };
 Forms.deleteCampaignStep3=function(){
  if(document.getElementById('vaultAlphabet')?.value!==ALPHABET)return;
  step(3,`<h3 class="vault-title">Are you sure?</h3><p class="vault-help vault-sure"><b>Are you sure you want to delete all campaign files for ${Utils.esc(Campaign.displayName())}?</b></p>`,'App.confirmDeleteCampaign()','Delete',true,`It disappears from everyone’s campaign list now. Dev mode can restore it for ${KEEP_DAYS} days.`);
 };
 App.confirmDeleteCampaign=async function(){
  const btn=document.getElementById('vaultNext');if(btn)btn.disabled=true;
  const name=Campaign.displayName();
  try{await V.deleteCampaign(Campaign.slug);}
  catch(e){Modal.close();return App.toast(e.message||'The campaign couldn’t be deleted. Nothing was changed.');}
  Store._campaignDeleted=true;
  Modal.close();
  App.toast(`${name} was deleted. Dev mode can restore it for ${KEEP_DAYS} days.`);
  setTimeout(()=>Campaign.forget(),1200);
 };

 // --- the deleted list (dev mode) -----------------------------------------
 // design/settings/Deleted: a card each, with who deleted it, when, and the days left.
 const TINTS=['#8fb3a0','#c79a8a','#a8a094','#9fb0c8','#c9b27a','#b39fc2'];
 const tintOf=slug=>TINTS[[...String(slug)].reduce((a,c)=>a+c.charCodeAt(0),0)%TINTS.length];
 const dayMonth=iso=>{const d=new Date(iso);return isNaN(d)?String(iso||'').slice(0,10):d.toLocaleDateString('en-GB',{day:'numeric',month:'long'});};
 Forms.deletedCampaigns=async function(){
  if(!devMode)return App.toast('Deleted campaigns are in dev mode.');
  Modal.open('Deleted','<div class="form-grid"><div class="row-sub">Looking…</div></div>');
  let list=[];try{list=await V.listDeleted();}catch(e){Modal.close();return App.toast('The deleted campaigns couldn’t be read. Check the connection and try again.');}
  const rows=list.map(t=>{const name=t.entry?.name||t.slug,left=V.daysLeft(t),low=left<=7;
   return `<div class="vault-row vault-card${low?' is-low':''}"><div class="vault-card-head"><span class="vault-badge" style="background:${tintOf(t.slug)}" aria-hidden="true">${Utils.esc(name.replace(/^the\s+/i,'').charAt(0).toUpperCase()||'?')}</span><span class="vault-card-text"><span class="vault-card-name">${Utils.esc(name)}</span><span class="vault-card-sub">Deleted${t.deletedBy?` by ${Utils.esc(t.deletedBy)}`:''} on ${Utils.esc(dayMonth(t.deletedAt))}</span></span></div>
    <div class="vault-left"><span class="vault-progress" aria-hidden="true"><span style="width:${Math.max(3,Math.round(left/KEEP_DAYS*100))}%"></span></span><span class="vault-left-text">${left} day${left===1?'':'s'} left</span></div>
    <button class="button secondary vault-restore" onclick="App.restoreDeletedCampaign(decodeURIComponent(${Utils.jsArg(t.slug)}))">Restore ${Utils.esc(name)}</button></div>`;}).join('');
  Modal.open('Deleted',`<div class="vault-flow"><p class="vault-help">Each deleted campaign is kept in the cloud for ${KEEP_DAYS} days, then removed with its pictures. Nothing is kept on a phone.</p>${rows||'<div class="empty empty-compact">No deleted campaigns.</div>'}</div><div class="form-actions"><button class="button secondary" onclick="Modal.close()">Done</button></div>`,'',{replace:true});
 };
 App.restoreDeletedCampaign=async function(slug){
  try{const e=await V.restore(slug);Modal.close();App.toast(`${e.name||slug} is back in the campaign list.`);}
  catch(e){App.toast(e.message||'The campaign couldn’t be restored.');}
 };

 // --- import a backup as a new campaign ------------------------------------
 const PENDING_DB='shackles-pending-import';
 const idb=(mode,fn)=>new Promise((res,rej)=>{const r=indexedDB.open(PENDING_DB,1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onerror=()=>rej(r.error);
  r.onsuccess=()=>{try{const tx=r.result.transaction('files',mode);const out=fn(tx.objectStore('files'));tx.oncomplete=()=>res(out&&out.result!==undefined?out.result:out);tx.onerror=()=>rej(tx.error);}catch(e){rej(e);}};});
 V.pending={
  put:(slug,text)=>idb('readwrite',s=>s.put(text,slug)),
  get:slug=>new Promise((res)=>{const r=indexedDB.open(PENDING_DB,1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onerror=()=>res(null);
   r.onsuccess=()=>{try{const q=r.result.transaction('files','readonly').objectStore('files').get(slug);q.onsuccess=()=>res(q.result??null);q.onerror=()=>res(null);}catch(e){res(null);}};}),
  drop:slug=>idb('readwrite',s=>s.delete(slug)).catch(()=>{})
 };
 Forms.importCampaign=function(){
  if(!App.isDM())return App.toast('Only the DM (or dev mode) can import a campaign.');
  Modal.open('Import as a new campaign',`<div class="form-grid">
   <div class="row-sub">Makes a new campaign from a backup file (Settings › Backup &amp; restore › Export). This campaign is not changed.</div>
   <div><label>Backup file</label><input id="importCampaignFile" type="file" accept=".json,application/json"></div>
   <div><label>Campaign name</label><input id="newCampaignName" autocomplete="off" oninput="Forms.suggestCampaignSlug()"></div>
   <div><label>Short name</label><input id="newCampaignSlug" autocomplete="off" placeholder="letters, numbers and hyphens"></div>
   <div><label>Party password</label><input id="newCampaignPw" type="password" autocomplete="new-password" placeholder="At least 4 characters"></div>
   <div><label>Party password again</label><input id="newCampaignPw2" type="password" autocomplete="new-password"></div>
  </div><div class="form-actions"><button class="button primary" onclick="App.importCampaign()">Import</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
 };
 App.importCampaign=async function(){
  if(!App.isDM())return App.toast('Only the DM (or dev mode) can import a campaign.');
  const file=document.getElementById('importCampaignFile')?.files?.[0];
  if(!file)return App.toast('Choose a backup file first.');
  let text,parsed;try{text=await file.text();parsed=JSON.parse(text);}catch(e){return App.toast('That file is not a valid backup.');}
  const incoming=parsed&&parsed.data?parsed.data:parsed;
  if(!incoming||typeof incoming!=='object'||!incoming.campaign)return App.toast('That file does not look like a Codex+ backup.');
  const name=(document.getElementById('newCampaignName')?.value||'').trim();
  const before=new Set(Campaign.registry().map(r=>r.slug));
  // Create a campaign's own checks and registry write (26).
  await App.createCampaign();
  const made=Campaign.registry().find(r=>!before.has(r.slug)&&r.name===name);
  if(!made)return;
  try{await V.pending.put(made.slug,text);}catch(e){return App.toast('The campaign was made, but the file couldn’t be kept for it. Import it from inside the new campaign.');}
  App.toast(`${name} is ready; its entries arrive the first time it opens on this device.`);
 };
 // The first time an imported campaign opens on this device, fill it.
 const start=App.startApp;
 App.startApp=async function(...a){
  try{
   const text=await V.pending.get(Campaign.slug);
   if(text){const parsed=JSON.parse(text);const incoming=parsed&&parsed.data?parsed.data:parsed;
    await Actions.restoreBackupData(incoming);await V.pending.drop(Campaign.slug);App.toast('The backup was imported into this campaign.');}
  }catch(e){console.warn('Pending import failed',e);}
  return start.apply(this,a);
 };
})();
