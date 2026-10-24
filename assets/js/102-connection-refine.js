/* web-v44.25: connections, refined (Alex, 2026-10-24).
   - A person's own location is already a fact at the top of their sheet, so it
     is no longer listed again under their connections (it showed as "Roles").
   - A record that is already a recorded tie is not listed a second time under
     description references / mentioned in notes.
   - "Referenced by" rows carry the same small round picture as every other row.
   (Showing more in place, not by opening the full view, is in 16.) */
(()=>{
 const keyFor=(type,id)=>`${String(type||'')}:${String(id||'')}`;
 const PEOPLE=new Set(['npc','player','pc']);
 const original=Utils.codexConnectionData;
 Utils.codexConnectionData=function(ref){
  const data=original.call(this,ref);
  if(!data||!Array.isArray(data.categories))return data;
  const own=PEOPLE.has(data.ref?.type)?Utils.locationKey(Utils.tidyLocation(data.record?.location||'')):'';
  const isOwnPlace=item=>own&&['location','placeName'].includes(item.type)&&Utils.locationKey(item.name||item.record?.name||'')===own;
  const direct=new Set();
  data.categories.forEach(c=>{if(c.group==='direct')c.items.forEach(i=>{if(!i.alias&&!isOwnPlace(i))direct.add(keyFor(i.type,i.id));});});
  const categories=data.categories.map(c=>{
   let items=c.items;
   if(c.group==='direct')items=items.filter(i=>!isOwnPlace(i));
   else if(c.group==='reference')items=items.filter(i=>i.alias||!direct.has(keyFor(i.type,i.id)));
   return items===c.items?c:{...c,items};
  }).filter(c=>c.items.length);
  if(categories.length===data.categories.length&&categories.every((c,i)=>c===data.categories[i]))return data;
  const keys=list=>new Set(list.flatMap(c=>c.items.filter(i=>!i.alias).map(i=>keyFor(i.type,i.id))));
  const semanticCounts=Object.fromEntries(['recorded','context','reference','suggestion'].map(kind=>[kind,keys(categories.filter(c=>c.semantics===kind)).size]));
  return {...data,categories,totalRecords:keys(categories).size,semanticCounts,totalCategories:categories.length,
   currentCount:keys(categories.filter(c=>c.group!=='past')).size,pastCount:keys(categories.filter(c=>c.group==='past')).size};
 };

 // Rows drawn as a passage (66) had no picture; give them the one every other row has.
 const item=Components.codexConnectionItem;
 Components.codexConnectionItem=function(row,options){
  const html=item.call(this,row,options);
  if(!row||row.alias||html.includes('codex-connection-avatar')||!CodexEntries.types?.[row.type])return html;
  const rec=row.record||CodexEntries.get?.(row.type,row.id);
  const src=rec?Utils.safeImageUrl(CodexEntries.image(row.type,rec,'connection')||''):'';
  const name=String(row.name||rec?.name||'?').trim();
  const avatar=`<span class="codex-connection-avatar type-${Utils.esc(row.type)}${src?' has-image':''}" aria-hidden="true">${src?`<img src="${Utils.esc(src)}" alt="" loading="lazy" decoding="async">`:Utils.esc(name.charAt(0).toUpperCase())}</span>`;
  return html.replace(/(<button[^>]*class="codex-connection-item[^"]*"[^>]*>)/,`$1${avatar}`);
 };
})();
