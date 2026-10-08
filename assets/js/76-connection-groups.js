/* Reader and explorer share relationship groups and archive categories. */
(() => {
 const original=Utils.codexConnectionData;
 Utils.codexConnectionData=function(ref){const data=original.call(this,ref);if(!data)return data;const categories=[],buckets=new Map(),facts=CodexRelations.forRef(data.ref),key=r=>CodexRelations.key(r);
  const clean=text=>String(text||'').replace(/^(Recorded |Manually linked )/i,'').replace(/^partner$|^romance$/i,'Romantic partner');
  for(const entry of data.categories){if(!['direct','past'].includes(entry.group)){categories.push(entry);continue;}
   for(const item of entry.items){let names;
    if(entry.group==='direct'){const related=facts.filter(f=>[key(f.source),key(f.target)].includes(key(item)));names=[...new Set(related.map(f=>f.definition.group||(['family','sibling','parent'].includes(f.role)?'Family':f.role==='partner'?'Personal':'Roles')))];if(!names.length){const reason=clean(item.reason);names=[/family|sibling|parent|child|guardian|ward/i.test(reason)?'Family':/romantic|partner|spouse/i.test(reason)?'Personal':/friend|ally|rival|mentor|student/i.test(reason)?'Social':'Roles'];}}
    else{const status=String(item.record?.status||item.status||'').toLowerCase();names=[item.type==='npc'?'Dead NPCs':item.type==='quest'?(/failed/.test(status)?'Failed quests':'Completed quests'):item.type==='ship'?(/squib/.test(status)?'Squibbed ships':'Sunk ships'):['player','pc'].includes(item.type)?(/retired/.test(status)?'Retired characters':'Fallen characters'):item.type==='event'?'Completed events':'Other archived records'];}
    for(const name of names){const id=(entry.group==='direct'?'recorded-':'archive-')+name.toLowerCase().replace(/ /g,'-');if(!buckets.has(id))buckets.set(id,{...entry,key:id,title:name,description:'',items:[],_seen:new Set()});const bucket=buckets.get(id),itemKey=key(item);if(!bucket._seen.has(itemKey)){bucket._seen.add(itemKey);bucket.items.push({...item,reason:clean(item.reason)});}}
   }
  }
  categories.push(...[...buckets.values()].map(({_seen,...entry})=>entry));return {...data,categories,totalCategories:categories.length};
 };
})();
