/* Parchment editor pilot: NPC and quest. Save handlers and field IDs remain owned by Forms/Actions. */
const CodexEditor = {
  kinds: {
    npc:{collection:'npcs',form:'npc',save:'saveNpc',nameField:'nName',nameKey:'name',noteKey:'notes',sections:{nName:'Identity',nAttitude:'Standing',nLocation:'Whereabouts',nNotes:'Notes',nCouncil:'Council'}},
    quest:{collection:'quests',form:'quest',save:'saveQuest',nameField:'qTitle',nameKey:'title',noteKey:'notes',sections:{qTitle:'Identity',qGiver:'Quest details',qNotes:'Notes',questHandoutAdd:'Handouts'}},
    loot:{collection:'loot',form:'loot',save:'saveLoot',nameField:'lootName',nameKey:'name',noteKey:'note',qtyField:'lootQty',sections:{lootName:'Identity',lootType:'Item details',lootImage:'Picture',lootNote:'Description & connections'}},
    playerItem:{collection:'playerItems',form:'playerItem',save:'savePlayerItem',nameField:'pitemName',nameKey:'name',noteKey:'note',qtyField:'pitemQty',sections:{pitemName:'Identity',pitemType:'Item details',pitemImage:'Picture',pitemNote:'Description & connections'}}
  },
  _cleanup: null,
  _lock: null,
  mount(modal, kind) {
    this.unmount();
    modal.classList.toggle('codex-editor', !!kind);
    document.getElementById('modalBackdrop').classList.toggle('codex-editor-backdrop', !!kind);
    if (!kind) return;
    if (!this._lock) {
      this._lock = { y: window.scrollY, css: document.body.style.cssText };
      Object.assign(document.body.style, { position:'fixed', top:`-${this._lock.y}px`, width:'100%', overflow:'hidden' });
    }
    const body = modal.querySelector('[data-modal-body]');
    body.classList.add('editor-body');
    const head = modal.querySelector('.modal-head');
    const original = body.querySelector('.form-actions .primary');
    if (original) {
      const save = document.createElement('button');
      save.type = 'button'; save.className = 'button primary editor-save'; save.textContent = 'Save';
      save.setAttribute('aria-label', original.textContent.trim());
      save.onclick = () => original.click();
      head.append(save);
    }
    const groups = this.kinds[kind]?.sections || {};
    // Batch creation remains available within the single scrolling body.
    body.querySelectorAll('.editor-secondary-actions').forEach(el=>el.remove());
    const alternate = body.querySelector('.form-actions .secondary');
    if (alternate) {
      const actions = document.createElement('div'); actions.className='editor-secondary-actions';
      const button = document.createElement('button'); button.type='button';button.className='button secondary';
      button.textContent=alternate.textContent;button.onclick=()=>alternate.click();
      actions.append(button);body.append(actions);
    }
    const extraActions=[...body.querySelectorAll('.form-actions button:not(.primary):not(.secondary):not(.danger)')];
    for(const originalExtra of extraActions){const area=document.createElement('div');area.className='editor-secondary-actions';const extra=document.createElement('button');extra.type='button';extra.className='button secondary';extra.textContent=originalExtra.textContent;extra.onclick=()=>originalExtra.click();area.append(extra);body.append(area);}
    const danger = body.querySelector('.form-actions .danger');
    if(danger){const area=document.createElement('details');area.className='editor-secondary-actions editor-danger';const label=document.createElement('summary');label.textContent='More actions';const button=document.createElement('button');button.type='button';button.className='button danger';button.textContent=danger.textContent;button.onclick=()=>danger.click();area.append(label,button);body.append(area);}
    const grid = body.querySelector('.modal-form-grid,.form-grid');
    // Existing hidden controls and conditional council/romance sections stay intact.
    body.querySelectorAll('input[id],select[id],textarea[id]').forEach(control => {
      const wrapper = control.closest('.modal-form-grid > div,.form-grid > div');
      const label = [...(wrapper?.querySelectorAll('label') || [])].find(label=>label.htmlFor===control.id || (!label.htmlFor && !label.contains(control)));
      if (label && !label.contains(control) && control.type !== 'checkbox') label.htmlFor = control.id;
      if (control.matches('input:not([type]),input[type="text"],input[type="number"]')) control.enterKeyHint = 'next';
      if (groups[control.id] && grid && !grid.querySelector(`[data-editor-section="${control.id}"]`)) {
        let row = control;
        while (row.parentElement && row.parentElement !== grid) row = row.parentElement;
        if (row.parentElement === grid) {
          const title = document.createElement('h3');
          title.className = 'editor-section-title span-2';
          title.dataset.editorSection = control.id; title.textContent = groups[control.id];
          grid.insertBefore(title, row);
        }
      }
    });
    head.querySelector('h2').tabIndex = -1;
    const vv = window.visualViewport;
    let frame = 0, settle = 0;
    const reveal = () => {
      const active = document.activeElement;
      if (!body.contains(active) || !active.matches('input,textarea,select,[contenteditable="true"]')) return;
      const rect = active.getBoundingClientRect();
      const area = body.getBoundingClientRect();
      // v42.59: the sticky footer covers the bottom of the body; a field
      // revealed behind it is still hidden. Stop above the footer instead.
      const bar = body.querySelector(':scope > .form-actions');
      const barTop = bar && bar.getClientRects().length ? bar.getBoundingClientRect().top : area.bottom;
      const top = area.top + 12, bottom = Math.min(area.bottom, barTop) - 12;
      const delta = rect.top < top ? rect.top - top
        : rect.bottom > bottom ? Math.min(rect.bottom - bottom, Math.max(0, rect.top - top)) : 0;
      if (Math.abs(delta) > 1) body.scrollTop += delta;
    };
    const geometry = () => {
      frame = 0;
      // Pinch zoom is not a keyboard. Keep browser zoom behaviour available.
      if (vv && Math.abs(vv.scale - 1) > .02) return;
      const height = Math.round(vv?.height || window.innerHeight);
      const top = Math.round(vv?.offsetTop || 0);
      if (modal.style.getPropertyValue('--editor-height') !== `${height}px`) modal.style.setProperty('--editor-height', `${height}px`);
      modal.style.setProperty('--editor-top', `${top}px`);
      clearTimeout(settle); settle = setTimeout(reveal, 100);
    };
    const update = () => { if (!frame) frame = requestAnimationFrame(geometry); };
    const focus = () => { clearTimeout(settle); settle = setTimeout(reveal, 160); };
    const enter = e => {
      if (e.key !== 'Enter' || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !e.target.matches('input:not([type="checkbox"]):not([type="file"]):not([type="hidden"])')) return;
      e.preventDefault();
      const fields = [...body.querySelectorAll('input,select,textarea,[contenteditable="true"]')].filter(el => !el.disabled && el.type !== 'hidden' && el.getClientRects().length);
      const next = fields[fields.indexOf(e.target) + 1];
      if (next) next.focus({ preventScroll:true }); else e.target.blur();
    };
    modal.addEventListener('focusin', focus);
    modal.addEventListener('keydown', enter);
    vv?.addEventListener('resize', update); vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    geometry();
    this._cleanup = () => {
      cancelAnimationFrame(frame); clearTimeout(settle);
      modal.removeEventListener('focusin', focus); modal.removeEventListener('keydown', enter);
      vv?.removeEventListener('resize', update); vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
    queueMicrotask(() => {
      if (modal.querySelector('.editor-body') === body && Modal._current?.opts.editor === kind && typeof CodexDrafts !== 'undefined') CodexDrafts.attach(modal, kind);
    });
  },
  unmount() {
    if (typeof CodexDrafts !== 'undefined') CodexDrafts.detach();
    this._cleanup?.(); this._cleanup = null;
  },
  close() {
    this.unmount();
    document.getElementById('modal').classList.remove('codex-editor');
    document.getElementById('modalBackdrop').classList.remove('codex-editor-backdrop');
    if (this._lock) {
      const lock = this._lock; this._lock = null;
      document.body.style.cssText = lock.css;
      window.scrollTo({ top:lock.y, behavior:'instant' });
    }
  }
};
