/* Shared parchment relationship panel for player and NPC editors. */
(() => {
 const character=type=>['npc','player','pc'].includes(type);
 const render=CodexRelations.render;
 CodexRelations.render=function(ref){
  const html=render.call(this,ref);if(!character(ref.type))return html;
  const wrapper=document.createElement('div');wrapper.innerHTML=html;
  const editor=wrapper.querySelector('.codex-relation-editor');editor.classList.add('character-relationship-panel');
  editor.querySelector(':scope > .field-hint')?.remove();
  const notice=document.createElement('p');notice.className='relationship-save-notice';notice.textContent='Relationship changes save immediately.';editor.prepend(notice);
  const recorded=editor.querySelector('.recorded-roles');
  const list=document.createElement('section');list.className='character-relationship-list';
  const count=recorded.querySelectorAll('.family-connection-option').length;
  list.innerHTML='<div class="relationship-list-heading"><b>Recorded relationships</b><span class="chip">'+count+'</span></div>';
  for(const row of recorded.querySelectorAll('.family-connection-option')){
   const buttons=[...row.querySelectorAll(':scope > button')];
   const menu=document.createElement('details');menu.className='relationship-row-menu';menu.innerHTML='<summary aria-label="Relationship options">•••</summary><div class="relationship-row-actions"></div>';if(buttons[0]&&Object.values(CodexRelations.definitions[ref.type]).some(d=>d.inverseRole===buttons[0].dataset.role)||buttons[0]&&CodexRelations.definitions[ref.type][buttons[0].dataset.role]){const edit=buttons[0].cloneNode(true);edit.textContent='Edit';edit.setAttribute('onclick','CodexRelations.beginEdit(JSON.parse(this.dataset.source),this.dataset.role,JSON.parse(this.dataset.target))');menu.lastElementChild.append(edit);}menu.lastElementChild.append(...buttons);row.append(menu);
   const button=buttons[0];if(button){const source=JSON.parse(button.dataset.source),target=JSON.parse(button.dataset.target),other=CodexRelations.key(source)===CodexRelations.key(ref)?target:source;
    const record=CodexEntries.get(other.type,other.id),src=record?.imageUrl||record?.photos?.find(p=>p.primary)?.imageUrl;
    if(src){const image=document.createElement('img');image.src=src;image.alt='';image.className='relationship-row-portrait';image.loading='lazy';row.prepend(image);}}
   list.append(row);
  }
  if(!count){const empty=document.createElement('p');empty.className='field-hint';empty.textContent='No recorded relationships yet.';list.append(empty);}recorded.replaceWith(list);
  const add=document.createElement('details');add.className='character-relationship-add';add.innerHTML='<summary><span>＋ Add relationship</span><span class="relationship-add-chevron" aria-hidden="true">⌄</span></summary><div class="relationship-add-fields"></div>';
  const fields=add.lastElementChild;const heading=editor.querySelector(':scope > h3');let child=heading?.nextElementSibling;heading?.remove();
  while(child&&!child.matches('.broken-relations')){const next=child.nextElementSibling;fields.append(child);child=next;}
  fields.querySelector('#relationRoleHint')?.remove();const results=fields.querySelector('#relationResults');results.setAttribute('aria-live','polite');results.textContent='Type a name to find a character.';
  editor.append(add);return wrapper.innerHTML;
 };
 const search=CodexRelations.search;
 CodexRelations.search=function(...args){const editor=document.querySelector('.character-relationship-panel');if(!editor)return search.apply(this,args);
  const query=editor.querySelector('#relationSearch').value.trim(),results=editor.querySelector('#relationResults');
  // The shared search still mounts create-and-link; its instructions expect this hint.
  let hint=editor.querySelector('#relationRoleHint');if(!hint){hint=document.createElement('p');hint.id='relationRoleHint';hint.hidden=true;editor.querySelector('#relationRole').after(hint);}
  if(!query){results.innerHTML='<p class="field-hint">Type a name to find a character.</p>';CodexCreate.mount();return;}
  const result=search.apply(this,args);const rows=[...results.querySelectorAll('.family-connection-option')];rows.slice(12).forEach(row=>row.remove());
  results.querySelector(':scope > .field-hint')?.remove();if(rows.length>12){const note=document.createElement('p');note.className='field-hint';note.textContent='Showing 12 matches. Keep typing to narrow the list.';results.prepend(note);}return result;
 };
})();

