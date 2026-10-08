/* Embla core v9.0.0-rc03: shared looping picture galleries. */
(() => {
  const widgets=new Set();
  const slidesFor=gallery=>[...gallery.querySelectorAll('.profile-photo-slide:not(.is-deleted)')];
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sync=gallery=>{
    const api=gallery?._embla,widget=gallery?.closest('.profile-photo-widget');if(!api||!widget)return;
    const slides=api.slideNodes(),index=api.selectedSnap(),active=slides[index];gallery.dataset.activePhotoId=active?.dataset.photoId||'';
    const multiple=slides.length>1;widget.dataset.multiplePhotos=String(multiple);
    const nav=widget.querySelector('.profile-photo-nav');if(nav)nav.hidden=!multiple;
    const primaryButton=widget.querySelector('.profile-primary-button');if(primaryButton)primaryButton.hidden=!multiple;
    const primaryId=widget.querySelector('[data-profile-primary]')?.value||widget.dataset.primaryPhotoId;
    widget.querySelectorAll('.profile-primary-badge').forEach(badge=>{badge.hidden=!multiple||badge.closest('.profile-photo-slide')?.dataset.photoId!==primaryId;});
    gallery.tabIndex=multiple?0:-1;gallery.setAttribute('aria-label',multiple?'Pictures: use Left and Right arrow keys':'Picture');
    App.hydrateProfileGallery(gallery,index);
    const dots=widget.querySelector('.profile-photo-dots');
    if(dots){const signature=slides.map(s=>s.dataset.photoId).join('|');if(dots.dataset.signature!==signature){dots.dataset.signature=signature;dots.replaceChildren(...slides.map((slide,i)=>{const dot=document.createElement('button');dot.type='button';dot.className='profile-photo-dot';dot.dataset.photoId=slide.dataset.photoId;dot.setAttribute('aria-label','Show picture '+(i+1));dot.onclick=()=>App.scrollProfileGallery(widget.id,slide.dataset.photoId);return dot;}));}dots.querySelectorAll('button').forEach((dot,i)=>{dot.classList.toggle('active',i===index);dot.setAttribute('aria-current',i===index?'true':'false');});}
    const counter=widget.querySelector('.profile-photo-counter');if(counter){const text=slides.length?(index+1)+' / '+slides.length:'0 / 0';if(counter.textContent!==text)counter.textContent=text;counter.setAttribute('aria-live','polite');counter.setAttribute('aria-atomic','true');}
    const prev=widget.querySelector('.photo-prev'),next=widget.querySelector('.photo-next');if(prev)prev.disabled=!api.canGoToPrev();if(next)next.disabled=!api.canGoToNext();
    const field=widget.querySelector('[data-profile-primary]'),button=widget.querySelector('.profile-primary-button');if(button){button.disabled=!active||field?.value===active.dataset.photoId;button.textContent=field?.value===active?.dataset.photoId?'Primary photo':'Use as primary';}
    slides.forEach((slide,i)=>{slide.setAttribute('role','group');slide.setAttribute('aria-roledescription','slide');slide.setAttribute('aria-label',(i+1)+' of '+slides.length);});
  };
  const ensure=gallery=>{
    if(!gallery||typeof EmblaCarousel!=='function')return;
    const widget=gallery.closest('.profile-photo-widget');if(!widget)return;
    let track=gallery.querySelector('.embla-photo-track');
    if(!track){track=document.createElement('div');track.className='embla-photo-track';while(gallery.firstChild)track.append(gallery.firstChild);gallery.append(track);gallery.setAttribute('onscroll','');gallery.tabIndex=0;gallery.setAttribute('aria-label','Pictures: use Left and Right arrow keys');widgets.add(widget);}
    const slides=slidesFor(gallery),signature=slides.map(s=>s.dataset.photoId).join('|');
    widget.dataset.pictureCount=String(slides.length);
    if(gallery._emblaSignature===signature&&gallery._embla)return;
    const activeId=gallery.dataset.activePhotoId,start=Math.max(0,slides.findIndex(s=>s.dataset.photoId===activeId));
    gallery._emblaSignature=signature;
    const options={container:track,slides,loop:slides.length>1,align:'center',containScroll:false,startSnap:start,slideChanges:false,draggable:true};
    if(gallery._embla){gallery._embla.reInit(options);}else{
      gallery.scrollLeft=0;gallery._embla=EmblaCarousel(gallery,options);gallery._embla.on('select',()=>sync(gallery)).on('reInit',()=>sync(gallery));
      gallery.addEventListener('keydown',event=>{if(event.target!==gallery||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const api=gallery._embla;if(event.key==='Home')api.goTo(0,reduced());else if(event.key==='End')api.goTo(api.slideNodes().length-1,reduced());else if(event.key==='ArrowLeft')api.goToPrev(reduced());else api.goToNext(reduced());});
    }
    sync(gallery);
  };
  App.bindProfileGalleryDrag=function(root=document){root.querySelectorAll?.('.profile-photo-widget').forEach(widget=>{
    const gallery=widget.querySelector('.profile-photo-carousel'),nav=widget.querySelector('.profile-photo-nav');if(!gallery||!nav)return;
    if(!widget.dataset.emblaControls){widget.dataset.emblaControls='1';const make=(label,cls,delta)=>{const button=document.createElement('button');button.type='button';button.className='button small secondary '+cls;button.setAttribute('aria-label',label+' picture');button.textContent=delta<0?'‹':'›';button.onclick=()=>App.stepProfileGallery(widget.id,delta);return button;};nav.prepend(make('Previous','photo-prev',-1));nav.append(make('Next','photo-next',1));}
    ensure(gallery);
  });};
  App.updateProfileGallery=function(gallery){ensure(gallery);sync(gallery);};
  App.onProfileGalleryScroll=function(gallery){if(!gallery?._embla)ensure(gallery);};
  App.scrollProfileGallery=function(widgetId,photoId){const gallery=document.getElementById(widgetId)?.querySelector('.profile-photo-carousel');ensure(gallery);const api=gallery?._embla;if(!api)return;const index=api.slideNodes().findIndex(s=>s.dataset.photoId===photoId);if(index>=0){App.hydrateProfileGallery(gallery,index);api.goTo(index,reduced());sync(gallery);}};
  App.stepProfileGallery=function(widgetId,delta){const gallery=document.getElementById(widgetId)?.querySelector('.profile-photo-carousel');ensure(gallery);const api=gallery?._embla;if(!api)return;delta<0?api.goToPrev(reduced()):api.goToNext(reduced());sync(gallery);};
  new MutationObserver(()=>{for(const widget of widgets)if(!widget.isConnected){const gallery=widget.querySelector('.profile-photo-carousel');gallery?._embla?.destroy();widgets.delete(widget);}App.bindProfileGalleryDrag(document);}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
})();
