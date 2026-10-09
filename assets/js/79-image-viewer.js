/* PhotoSwipe 5.4.4 integration. The zoom, swipe and focus behavior is upstream code.
   API: https://photoswipe.com/data-sources/#without-lightbox-module */
const AppImageViewer = (() => {
  const dimensions = new Map();
  let current = null;
  let requestId = 0;
  let pending = false;
  const allowed = record => !!record && (!Utils.canViewSecret || Utils.canViewSecret(record));

  async function measure(src) {
    if (dimensions.has(src)) return dimensions.get(src);
    const rendered = [...document.images].find(image => image.src === src && image.naturalWidth > 0);
    if (rendered) return { width: rendered.naturalWidth, height: rendered.naturalHeight };
    const size = await new Promise(resolve => {
      const image = new Image();
      const timer = setTimeout(() => finish(null), 8000);
      function finish(value) { clearTimeout(timer); image.onload = image.onerror = null; resolve(value); }
      image.onload = () => finish({width:image.naturalWidth,height:image.naturalHeight});
      image.onerror = () => finish(null);
      image.src = src;
    });
    if (size) dimensions.set(src, size);
    return size;
  }

  function close() {
    ++requestId;
    pending = false;
    current?.close();
  }

  async function open(images, {index=0, authorize=()=>true, actions=()=>[]} = {}) {
    if (!authorize()) return;
    if (current) current.destroy();
    const token = ++requestId;
    const trigger = document.activeElement;
    const entries = images.filter(image => Utils.safeImageUrl(image.src));
    if (!entries.length) return App.toast('No picture is available.');
    pending = true;
    try {
      if (typeof PhotoSwipe !== 'function') throw new Error('PhotoSwipe core did not load.');
      const slides = await Promise.all(entries.map(async image => {
          const src = Utils.safeImageUrl(image.src);
          const size = await measure(src);
          const data = {...image,src,alt:image.caption||image.alt||'Picture'};
          if (size) return {...data,...size};
          return {...data,type:'html',html:`<div class="image-viewer-error">This picture could not be loaded.<a href="${Utils.esc(src)}" target="_blank" rel="noopener">Open original picture</a></div>`};
        }));
      if (token !== requestId || !authorize()) {if(token===requestId)pending=false;return;}
      const viewer = new PhotoSwipe({
        dataSource:slides,index:Math.max(0,Math.min(index,slides.length-1)),
        showHideAnimationType:'fade',showAnimationDuration:120,hideAnimationDuration:120,
        bgOpacity:0.97,loop:false,wheelToZoom:true,
        counter:slides.length>1,arrowPrev:slides.length>1,arrowNext:slides.length>1,
        paddingFn:()=>({top:60,bottom:actions(slides[0]).length?110:60,left:12,right:12})
      });
      current = viewer;
      pending = false;
      viewer.on('uiRegister', () => {
        viewer.ui.registerElement({name:'caption',order:9,isButton:false,appendTo:'root',onInit:element=>{
          element.className='pswp__custom-caption image-viewer-footer';
          const caption=document.createElement('div');caption.className='image-viewer-caption';caption.setAttribute('aria-live','polite');
          const toolbar=document.createElement('div');toolbar.className='image-viewer-actions';
          element.append(caption,toolbar);
          const update=()=>{
            const slide=viewer.currSlide?.data;if(!slide)return;
            caption.textContent=slide.caption||slide.alt||'';
            toolbar.replaceChildren();
            for(const action of actions(slide)){
              const button=document.createElement('button');button.type='button';button.className='button small '+(action.tone||'secondary');button.textContent=action.label;
              button.addEventListener('click',()=>{if(!authorize())return;viewer.destroy();action.run(slide);});
              toolbar.append(button);
            }
          };
          viewer.on('change',update);update();
        }});
      });
      const surfaces=[...document.body.children].filter(element=>!['SCRIPT','STYLE','LINK'].includes(element.tagName));
      const previousInert=surfaces.map(surface=>surface.inert);
      viewer.on('afterInit',()=>surfaces.forEach(surface=>{surface.inert=true;}));
      viewer.on('destroy',()=>{
        surfaces.forEach((surface,i)=>{surface.inert=previousInert[i];});
        if(current===viewer)current=null;
        if(trigger?.isConnected)trigger.focus({preventScroll:true});
      });
      viewer.init();
    } catch(error) {
      if(token===requestId)pending=false;
      if(token===requestId)App.toast('The picture viewer could not open. Please try again.');
      console.error('PhotoSwipe could not open',error);
    }
  }

  function album(type, id, photoId='') {
    const record=type==='player'?App.rosterEntries().find(r=>String(r.id)===String(id)):CodexEntries.get(type,id);
    if(!allowed(record))return;
    const npc=type==='npc'||type==='god';   // v43.2: gods have an album too
    const kind=type==='god'?'gods':npc?'npcs':'roster';
    const photos=npc?CharacterPhotos.photos(record,kind):App.rosterPhotos(record);
    if(!photos.length)return npc?undefined:Forms.rosterMember(id);
    const primary=(npc?CharacterPhotos.primary(record,kind):App.rosterPrimaryPhoto(record))?.id;
    const ordered=photos.slice().sort((a,b)=>a.id===primary?-1:b.id===primary?1:0);
    const name=CodexEntries.name(type,record)||record.name||'Character';
    const images=ordered.map((photo,i)=>({id:photo.id,src:ImageCache.resolve(kind,photo),caption:ordered.length>1?`${name} · ${i+1} of ${ordered.length}`:name})).filter(image=>image.src);
    return open(images,{index:Math.max(0,images.findIndex(image=>String(image.id)===String(photoId))),authorize:()=>allowed(record)});
  }

  function single(type,id,{src,caption}={}) {
    const record=CodexEntries.get(type,id);
    if(!allowed(record))return;
    return open([{src:src||CodexEntries.image(type,record),caption:caption||CodexEntries.name(type,record)}],{authorize:()=>allowed(CodexEntries.get(type,id))});
  }

  function chart(id, levelId='') {
    const record=CodexEntries.get('map',id);
    if(!allowed(record))return;
    const images=Utils.mapLevelList(record).map(level=>({id:level.id,src:Utils.mapLevelSrc(record,level),caption:record.name+(level.name?' · '+level.name:'')})).filter(image=>image.src);
    return open(images,{index:Math.max(0,images.findIndex(image=>String(image.id)===String(levelId))),authorize:()=>allowed(CodexEntries.get('map',id))});
  }

  document.addEventListener('keydown',event=>{if(pending && event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();close();}},true);

  return {open,close,album,single,chart,get active(){return !!current || pending;},get instance(){return current;}};
})();

