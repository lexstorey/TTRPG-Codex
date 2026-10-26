/* Tom Select adapter: preserve native values, change events and dynamic forms. */
const AppDropdowns={
 instances:new Map(), pending:false,
 label(el){return el.getAttribute('aria-label')||document.querySelector('label[for="'+CSS.escape(el.id||'__none')+'"]')?.textContent?.trim()||el.parentElement.querySelector('label')?.textContent?.trim()||'Choose an option';},
 freeOptions(el,value=el.value){return [...new Set([...FreeSuggest.valuesFor(el),value].filter(Boolean))].map(value=>({value,text:value,optgroup:el.dataset.freeSuggest==='locations'?(FreeSuggest.metaFor(el,value).isShip?'Ships':'Places'):el.dataset.freeSuggest==='regions'?'Regions':'Home ports'}));},
 signature(el){return el.tagName==='SELECT'?JSON.stringify([...el.querySelectorAll('option,optgroup')].map(o=>[o.tagName,o.value,o.textContent,o.label,o.disabled])):JSON.stringify(FreeSuggest.valuesFor(el));},
 enhance(el){if(el.closest('.mp-shell,.mpc,.nc-flow')&&!el.matches('[data-app-search]'))return;   // v44.8: the chart viewer opts in per select; v46.0.1: the new-campaign flow keeps native selects
 if(!el.isConnected||el.tomselect||el.closest('.ts-wrapper'))return;const free=el.matches('input[data-free-suggest]'),label=this.label(el);let updating=false;
 const initial=el.value;const options=free?this.freeOptions(el,initial):undefined;
 const ts=new TomSelect(el,{dropdownParent:'body',create:free,createOnBlur:free,persist:false,maxItems:el.multiple?null:1,maxOptions:null,allowEmptyOption:true,closeAfterSelect:!el.multiple,hideSelected:el.multiple,selectOnTab:true,plugins:el.multiple?['remove_button']:['dropdown_input'],...(free?{options,optgroups:['Places','Ships','Regions','Home ports'].map(label=>({value:label,label})),items:initial?[initial]:[]}:{}),delimiter:free?'\u001f':',',searchField:['text'],lockOptgroupOrder:true,placeholder:free?'Search or enter a name…':'Search '+label.toLowerCase()+'…',render:{no_results:()=>'<div class="no-results">No matches found</div>',option_create:(data,escape)=>'<div class="create">Use “'+escape(data.input)+'”</div>'}});
 ts.positionDropdown=function(){const r=this.control.getBoundingClientRect(),view=window.visualViewport,top=view?.offsetTop||0,bottom=top+(view?.height||innerHeight),anchorTop=Math.max(top+4,Math.min(bottom-4,r.top)),anchorBottom=Math.max(top+4,Math.min(bottom-4,r.bottom)),below=bottom-anchorBottom-16,above=anchorTop-top-16,up=below<180&&above>below,height=Math.max(60,Math.min(280,(up?above:below)-(el.multiple?0:48)));this.dropdown_content.style.setProperty('max-height',height+'px','important');Object.assign(this.dropdown.style,{position:'fixed',left:r.left+'px',width:r.width+'px',top:up?'auto':anchorBottom+4+'px',bottom:up?innerHeight-anchorTop+4+'px':'auto'});};
 const close=ts.close;ts.close=function(...args){this.setTextboxValue('');return close.apply(this,args);};
 ts.control_input.setAttribute('aria-label',label);ts.control_input.setAttribute('autocomplete','off');ts.on('dropdown_open',()=>{ts.control_input.placeholder='Search '+label.toLowerCase()+'…';ts.positionDropdown();});ts.control_input.setAttribute('autocapitalize','none');ts.wrapper.dataset.appDropdown='true';
 if(free)el._freeSuggestBound=true;
 const descriptor=Object.getOwnPropertyDescriptor(free?HTMLInputElement.prototype:HTMLSelectElement.prototype,'value');
 Object.defineProperty(el,'value',{configurable:true,get(){return descriptor.get.call(this);},set(value){descriptor.set.call(this,value);if(updating||String(value??'')===String(ts.getValue()))return;updating=true;try{if(free&&value&&!ts.options[value])ts.addOption({value:String(value),text:String(value)});ts.setValue(String(value??''),true);}finally{updating=false;}}});
 el.addEventListener('change',()=>{if(!updating&&el.isConnected&&JSON.stringify(ts.getValue())!==JSON.stringify(el.multiple?[...el.selectedOptions].map(o=>o.value):el.value)){updating=true;try{ts.sync();}finally{updating=false;}}});
 el.addEventListener('invalid',()=>ts.focus());
 const entry={ts,signature:this.signature(el),free};this.instances.set(el,entry);
 if(el.disabled||el.readOnly)ts.disable();
 },
 refresh(){this.pending=false;for(const [el,entry] of this.instances){if(!el.isConnected){delete el.value;entry.ts.destroy();this.instances.delete(el);continue;}const signature=this.signature(el);if(signature!==entry.signature){entry.signature=signature;if(entry.free){const value=el.value;entry.ts.clearOptions();entry.ts.addOptions(this.freeOptions(el,value));entry.ts.setValue(value,true);}else{const value=el.multiple?[...el.selectedOptions].map(o=>o.value):el.value,values=new Set([...el.options].map(o=>o.value));for(const key of Object.keys(entry.ts.options))if(!values.has(key))entry.ts.removeOption(key,true);for(const option of el.options){const old=entry.ts.options[option.value];if(old&&(old.text!==option.text||!!old.disabled!==option.disabled))entry.ts.updateOption(option.value,{...old,text:option.text,disabled:option.disabled,$option:option});}entry.ts.sync();entry.ts.setValue(value,true);}}if((el.disabled||el.readOnly)!==entry.ts.isDisabled){if(el.disabled||el.readOnly)entry.ts.disable();else entry.ts.enable();}}
 document.querySelectorAll('select,input[data-free-suggest]').forEach(el=>this.enhance(el));},
 schedule(){if(this.pending)return;this.pending=true;requestAnimationFrame(()=>this.refresh());}
};
FreeSuggest.bindInput=input=>AppDropdowns.schedule();
new MutationObserver(()=>AppDropdowns.schedule()).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled','readonly','multiple','label','selected']});
document.addEventListener('reset',()=>requestAnimationFrame(()=>{for(const [el,{ts}] of AppDropdowns.instances)if(el.isConnected)ts.sync();}));
AppDropdowns.schedule();

const repositionDropdowns=()=>{for(const {ts} of AppDropdowns.instances.values())if(ts.isOpen)ts.positionDropdown();};document.addEventListener('scroll',repositionDropdowns,true);window.addEventListener('resize',repositionDropdowns);window.visualViewport?.addEventListener('resize',repositionDropdowns);
/* History snapshots must contain the native form, not generated widget markup. */
const snapshotDropdowns=Modal._snapshotCurrent;
Modal._snapshotCurrent=function(...args){const modal=document.getElementById('modal');for(const [el,entry] of [...AppDropdowns.instances]){if(!modal?.contains(el))continue;const value=entry.ts.getValue(),html=el.tagName==='SELECT'?el.innerHTML:null;delete el.value;entry.ts.destroy();AppDropdowns.instances.delete(el);if(html!==null){el.innerHTML=html;if(el.multiple){for(const option of el.options)option.selected=value.includes(option.value);}else el.value=value;}else el.value=value;}const result=snapshotDropdowns.apply(this,args);AppDropdowns.schedule();return result;};


/* Restore native control indexes before applying a saved form draft. */
const restoreDropdownUi=Modal._restoreUiState;
Modal._restoreUiState=function(root,uiState,scrollOnly=false){if(!scrollOnly){for(const [el,entry] of [...AppDropdowns.instances]){if(!root?.contains(el))continue;const value=entry.ts.getValue(),html=el.tagName==='SELECT'?el.innerHTML:null;delete el.value;entry.ts.destroy();AppDropdowns.instances.delete(el);if(html!==null){el.innerHTML=html;if(el.multiple){for(const option of el.options)option.selected=value.includes(option.value);}else el.value=value;}else el.value=value;}}const result=restoreDropdownUi.call(this,root,uiState,scrollOnly);AppDropdowns.schedule();return result;};
