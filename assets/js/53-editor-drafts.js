/* Device-local, campaign/profile-scoped text drafts. No files, credentials or shared publication. */
const CodexDrafts = {
  active: null,
  key(kind, id) {
    const viewer = App.currentRosterEntry()?.id || state.settings.playerName || 'guest';
    return Campaign.localKey(`shacklesEditorDraftV1:${encodeURIComponent(viewer)}:${kind}:${encodeURIComponent(id || 'new')}`);
  },
  read(key) {
    try {
      const draft = JSON.parse(localStorage.getItem(key) || 'null');
      if (!draft || draft.version !== 1 || !Array.isArray(draft.fields) || !Array.isArray(draft.known) || !Array.isArray(draft.handouts) || Date.now() - draft.at > 14 * 86400000) {
        if (draft) localStorage.removeItem(key);
        return null;
      }
      return draft;
    } catch (_) { return null; }
  },
  attach(modal, kind) {
    this.detach();
    if (!modal.classList.contains('codex-editor')) return;
    const body = modal.querySelector('.editor-body');
    body.querySelectorAll('.editor-draft-banner').forEach(el => el.remove());
    const action = body.querySelector('.form-actions .primary')?.getAttribute('onclick') || '';
    const id = Modal._current?.opts.editorRecordId ?? (action.match(/save(?:Npc|Quest)\('([^']*)'\)/)?.[1] || '');
    const key = this.key(kind, id);
    const config = CodexEditor.kinds[kind];
    if (!config) return;
    const recordId=(config.parentRecord||['placeView','marker','level'].includes(kind))?Modal._current?.opts.editorArgs?.[0]:id;
    const record = (state[config.collection] || []).find(row => row.id === recordId);
    const banner = document.createElement('div');
    banner.className = 'editor-draft-banner'; banner.setAttribute('role', 'status');
    const text = document.createElement('span');
    const restore = document.createElement('button'); restore.type = 'button'; restore.textContent = 'Restore';
    const discard = document.createElement('button'); discard.type = 'button'; discard.textContent = 'Discard draft';
    banner.append(text, restore, discard); body.prepend(banner);
    let pending = this.read(key), dirty = false, timer = 0, needsFile = false;
    if(['orgMembers','orgShips'].includes(kind))body.querySelectorAll('.org-pick input').forEach(el=>el.id='orgPick-'+encodeURIComponent(el.value));
    if(kind==='markerLinks')body.querySelectorAll('input[name=markerLocationView]').forEach(el=>el.id='markerView-'+encodeURIComponent(el.value));
    body.querySelectorAll('input[name=rosterFamilyLink],input[name=rosterRomanceLink]').forEach(el=>{if(!el.id)el.id=el.name+'-'+encodeURIComponent(el.value);});
    const fields = () => [...body.querySelectorAll('input[id],select[id],textarea[id]')]
      .filter(el => !['file','password'].includes(el.type) && el.id !== 'questHandoutAdd' && !el.matches('[data-profile-primary],[data-profile-deleted]'));
    const capture = () => ({
      version:1, at:Date.now(), baseUpdatedAt:record?.updatedAt || '',
      fields:fields().map(el => ({ id:el.id, value:el.value, checked:el.checked, touched:el.dataset.touched === '1' })),
      known:[...body.querySelectorAll('[data-secret-known-prefix]:checked')].map(el => el.value),
      handouts:kind === 'quest' ? [...(App._questHandoutPick || [])] : [],
      hasFile:needsFile || [...body.querySelectorAll('input[type="file"]')].some(el=>el.files?.length)
    });
    const status = message => { text.textContent = message; };
    const flush = () => {
      clearTimeout(timer);
      if (!dirty) return;
      try {
        const draft = capture();
        localStorage.setItem(key, JSON.stringify(draft));
        pending = draft; restore.hidden = true; discard.hidden = false;
        status(draft.hasFile ? 'Draft saved on this device. Reselect the photo after reopening.' : 'Draft saved on this device. Not published.');
      } catch (_) { status('Draft could not be stored. Keep this editor open until saved.'); }
    };
    const change = e => {
      if (e.type === 'click' && !e.target.closest('#handoutChosen button')) return;
      if (!e.target.matches('input,textarea,select,button')) return;
      if (e.target.closest('.editor-draft-banner')) return;
      if(e.target.type==='file') needsFile=false;
      dirty = true; syncState.hasUnsavedEdit = true; status('Unsaved changes'); clearTimeout(timer); timer = setTimeout(flush, 300);
      if (e.target.id && e.target.value?.trim()) {
        e.target.removeAttribute('aria-invalid');
        body.querySelector(`#${CSS.escape(e.target.id+'Error')}`)?.remove();
        e.target.removeAttribute('aria-describedby');
      }
    };
    restore.onclick = () => {
      if (!pending) return;
      needsFile = !!pending.hasFile;
      pending.fields.forEach(saved => {
        const el = fields().find(el => el.id === saved.id);
        if (!el || el.disabled || ['file','password'].includes(el.type)) return;
        if (el.type === 'checkbox') el.checked = !!saved.checked; else el.value = saved.value;
        if (saved.touched) el.dataset.touched='1'; else delete el.dataset.touched;
      });
      body.querySelectorAll('[data-secret-known-prefix]').forEach(el => { if (!el.disabled) el.checked = pending.known.includes(el.value); });
      if (kind === 'quest') {
        App._questHandoutPick = pending.handouts.filter(id => state.handouts.some(h => h.id === id && Utils.canViewSecret(h)));
        App.renderQuestHandoutPick();
        if(document.getElementById('qNewGiverType')) QuestGivers.updateCreateType();
        if(document.getElementById('qGiverSelection')) QuestGivers.refreshDraftSelection();
      }
      if (kind === 'npc' || kind === 'quest') App.toggleSecretAccess(kind === 'npc' ? 'n' : 'q');
      if (kind === 'npc') {
        body.querySelector('#nRomanticWrap').style.display = body.querySelector('#nAttitude').value === 'Romantic' ? '' : 'none';
        body.querySelector('#nCouncilFields').hidden = !body.querySelector('#nCouncil').checked;
      }
      config.restore?.();
      body.querySelectorAll('[data-secret-panel]').forEach(el=>App.toggleSecretAccess(el.dataset.secretPanel));
      if(typeof CodexCreate!=='undefined')body.querySelectorAll('.codex-create').forEach(el=>CodexCreate.review(el));
      if(typeof CodexRich!=='undefined')CodexRich.refresh();
      dirty = true; syncState.hasUnsavedEdit = true; flush();
    };
    discard.onclick = () => {
      // Deliberately discard the saved draft and reopen the original record, not merely hide the banner.
      dirty = false; clearTimeout(timer);
      try { localStorage.removeItem(key); } catch (_) { status('Could not discard the draft.'); return; }
      Modal.close();
      Forms[config.form](id);
    };
    if (pending) {
      status(pending.baseUpdatedAt !== (record?.updatedAt || '') ? 'A local draft exists; this entry changed since it was started. Review after restoring.' : 'An unfinished draft is available on this device.');
      if (pending.hasFile) text.textContent += ' Reselect its photo after restoring.';
    } else { restore.hidden = true; discard.hidden = true; status('Changes publish only when you press Save.'); }
    body.addEventListener('input', change); body.addEventListener('change', change); body.addEventListener('click', change);
    window.addEventListener('pagehide', flush);
    this.active = {kind,id,key,body,flush,lastWrittenAt:()=>pending?.at,dirty:()=>dirty,cleanup:()=>{
      flush(); body.removeEventListener('input',change); body.removeEventListener('change',change); body.removeEventListener('click',change); window.removeEventListener('pagehide',flush);
    }};
  },
  detach() { this.active?.cleanup(); this.active = null; },
  validate(kind) {
    const config=CodexEditor.kinds[kind];
    const fail=(id,message)=>{
      const field=document.getElementById(id);if(!field)return false;
      field.setAttribute('aria-invalid','true');
      let error=document.getElementById(id+'Error');
      if(!error){error=document.createElement('p');error.id=id+'Error';error.className='editor-field-error';field.after(error);}
      error.textContent=message;field.setAttribute('aria-describedby',error.id);field.focus({preventScroll:true});return false;
    };
    if(config?.noName)return true;
    const field=document.getElementById(config?.nameField);
    if(!field)return false;
    if(!config.optionalName && !field.value.trim()) return fail(config.nameField,kind==='quest'?'Give this quest a title.':'Enter a name before saving.');
    if(config.qtyField){
      const qty=Number(document.getElementById(config.qtyField)?.value);
      if(!Number.isFinite(qty)||qty<1||!Number.isInteger(qty))return fail(config.qtyField,'Enter a whole quantity of at least 1.');
    }
    return true;
  }
};

for (const [kind, config] of Object.entries(CodexEditor.kinds)) {
  const inner = Actions[config.save].bind(Actions);
  let busy = false;
  Actions[config.save] = async function(id, ...args) {
    if (busy) return;
    if (Modal._current?.opts.editor !== kind) return inner(id,...args);
    if (!CodexDrafts.validate(kind)) return;
    const draft = CodexDrafts.active;
    draft?.flush(); busy = true;
    const buttons = [...document.querySelectorAll('.editor-save,.editor-secondary-actions button')];
    buttons.forEach(button=>{button.disabled=true;});
    const button=buttons.find(button=>button.classList.contains('editor-save'));
    if(button)button.textContent='Saving…';
    const before = new Set((state[config.collection]||[]).map(row => row.id));
    try {
      const again=['loot','playerItem'].includes(kind) && args[0]===true;
      const result=await inner(id,...(again ? [false,...args.slice(1)] : args));
      // Item actions return the actual saved stack, including a merge target.
      const rows = state[config.collection] || [];
      const row = result?.id && rows.includes(result) ? result : id ? rows.find(row=>row.id===id) : rows.find(row=>!before.has(row.id));
      if (row && draft) {
        try {
          const persisted = JSON.parse(localStorage.getItem(Campaign.localKey(STORAGE_KEY)) || '{}');
          const saved = (persisted[config.collection] || []).find(saved => saved.id === row.id);
          const keys=['name','title','notes','note','owner','type','rarity','qty','price','consumable','attunement','itemImageHash','imagePath'];
          if(saved && keys.every(key=>saved[key]===row[key])) {
            // A reopened batch form shares the new-record key. Never erase a newer draft.
            const stored=localStorage.getItem(draft.key);
            const snapshot=stored ? JSON.parse(stored) : null;
            if(!snapshot || snapshot.at===draft.lastWrittenAt())localStorage.removeItem(draft.key);
          }
        } catch (_) { /* keep recovery copy */ }
      }
      if(again && result) {
        App.toast(`Added ${result.name}.`);
        Forms[config.form]('',{owner:result.owner,type:result.type});
        setTimeout(()=>{if(Modal._current?.opts.editor===kind) document.getElementById(config.nameField)?.focus();},60);
      }
      return result;
    } catch (error) {
      App.toast('Save could not finish. Your device draft is retained.');
      console.error('Codex editor save failed', error);
    } finally {
      busy = false;
      buttons.forEach(button=>{if(button.isConnected)button.disabled=false;});
      if(button?.isConnected)button.textContent='Save';
    }
  };
}
