/* Shared native-scroll carousel, informed by Embla interaction/accessibility patterns. */
const CharacterPhotos = {
  previewWidgets:new Set(),
  // v43.2: two album kinds share this — NPCs ('npcs') and gods ('gods'), three pictures each.
  photos(record,kind='npcs') {
    if(!record)return [];
    if(Array.isArray(record.photos)&&record.photos.length)return record.photos.filter(p=>p&&p.id).slice(0,3);
    if(record.photoAlbumVersion===1)return [];
    const legacy=record.imageUrl||record.imagePath||ImageCache._urls.has(ImageCache.cacheKey(kind,record.id));
    return legacy?[{id:record.id,imageUrl:record.imageUrl||'',imagePath:record.imagePath||'',imageUploadedFrom:record.imageUploadedFrom||''}]:[];
  },
  primary(record,kind='npcs'){const photos=this.photos(record,kind);return photos.find(p=>p.id===record?.primaryPhotoId)||photos[0]||null;},
  sync(record){const primary=Array.isArray(record.photos)?record.photos.find(p=>p.id===record.primaryPhotoId)||record.photos[0]||null:this.primary(record);record.primaryPhotoId=primary?.id||'';for(const key of ['imageUrl','imagePath','imageUploadedFrom'])record[key]=primary?.[key]||'';},
  async prepare(record,input,kind,limit){
    const prefix=kind==='npcs'?'npc':kind==='gods'?'god':'roster';
    const photos=(kind==='roster'?App.rosterPhotos(record):this.photos(record,kind)).map(p=>({...p}));
    let deleted=[];try{deleted=JSON.parse(document.getElementById(prefix+'DeletedPhotoIds')?.value||'[]')}catch(_){}
    if(!Array.isArray(deleted))deleted=[];
    const kept=photos.filter(p=>!deleted.includes(p.id));
    const files=[...(input?.files||[])];
    if(kept.length+files.length>limit)throw Error('Maximum of '+limit+' pictures. Remove a picture before adding another.');
    const added=[];
    for(const file of files){if(!file.type.startsWith('image/'))throw Error('Choose image files only.');const blob=await (kind==='roster'?ImageTools.compressPortrait(file):ImageTools.compress(file));added.push({photo:{id:Utils.uid(kind+'-'+record.id),imageUrl:'',imagePath:'',imageUploadedFrom:''},blob,hash:await ImageCache.hashBlob(blob)});}
    return {kept,removed:photos.filter(p=>deleted.includes(p.id)),added,choice:document.getElementById(prefix+'PrimaryPhotoId')?.value||record.primaryPhotoId||''};
  },
  async apply(record,album,kind){
    for(const entry of album.added)await ImageCache.set(ImageCache.cacheKey(kind,entry.photo.id),entry.blob,entry.hash);
    record.photoAlbumVersion=1;
    record.photos=[...album.kept,...album.added.map(x=>x.photo)];
    record.primaryPhotoId=album.choice.startsWith('new:')?album.added[Number(album.choice.slice(4))]?.photo.id:album.choice;
    this.sync(record);
    for(const photo of album.removed){if(photo.imagePath&&!record.photos.some(p=>p.imagePath===photo.imagePath))Cloud.queueImageDelete(photo.imagePath);await ImageCache.delete(ImageCache.cacheKey(kind,photo.id));}
  }
};
(() => {
  const saveRoster=Actions.saveRosterMember;
  let rosterSaving=false;
  Actions.saveRosterMember=async function(...args){
    if(rosterSaving)return;
    const record=App.rosterEntries().find(r=>r.id===args[0]);
    if(!App.canEditRosterProfile(record))return saveRoster.apply(this,args);
    const buttons=[...document.querySelectorAll('#modal .form-actions button')];
    rosterSaving=true;buttons.forEach(b=>b.disabled=true);
    try{return await saveRoster.apply(this,args);}catch(error){console.error('Character album save failed',error);App.toast(error.message||'Picture save failed. Your editor is still open; try again.');}
    finally{rosterSaving=false;buttons.forEach(b=>{if(b.isConnected)b.disabled=false;});}
  };
  const resolve=ImageCache.resolve.bind(ImageCache);
  ImageCache.resolve=function(kind,record){if((kind==='npcs'||kind==='gods')&&Array.isArray(record?.photos))return resolve(kind,CharacterPhotos.primary(record,kind));return resolve(kind,record);};
  // Sheet readers and editor bodies can be replaced independently of Modal.open.
  new MutationObserver(()=>{App.bindProfileGalleryDrag?.(document);for(const widget of CharacterPhotos.previewWidgets){if(!widget.isConnected){for(const url of widget._previewUrls||[])URL.revokeObjectURL(url);CharacterPhotos.previewWidgets.delete(widget);}}}).observe(document.body,{childList:true,subtree:true});
  App.previewProfileUploads=function(input,widgetId){
    const widget=document.getElementById(widgetId),gallery=widget?.querySelector('.profile-photo-carousel');if(!gallery)return;
    CharacterPhotos.previewWidgets.add(widget);widget._previewUrls ||= new Set();
    const incoming=[...(input.files||[])],queued=input._photoFiles||[],existing=gallery.querySelectorAll('.profile-photo-slide:not(.is-deleted):not(.is-new)').length,limit=Number(widget.dataset.photoLimit||10);
    const restore=()=>{const dt=new DataTransfer();(input._photoFiles||[]).forEach(f=>dt.items.add(f));input.files=dt.files;};
    if(incoming.some(file=>!file.type.startsWith('image/'))||existing+queued.length+incoming.length>limit){restore();App.toast('Choose images within the '+limit+' picture limit.');return;}
    input._photoFiles=[...queued,...incoming];
    incoming.forEach((file,i)=>{const slide=document.createElement('figure');slide.className='profile-photo-slide is-new';slide.dataset.photoId='new:'+(queued.length+i);const img=document.createElement('img');img.src=URL.createObjectURL(file);widget._previewUrls.add(img.src);img.alt='New picture preview';slide.append(img);const badge=document.createElement('span');badge.className='profile-primary-badge';badge.hidden=true;badge.textContent='Primary';slide.append(badge);const remove=document.createElement('button');remove.type='button';remove.className='profile-photo-delete';remove.setAttribute('aria-label','Remove new picture');remove.textContent='×';remove.onclick=()=>App.removeProfilePhotoPreview(widgetId,slide.dataset.photoId);slide.append(remove);(gallery.querySelector('.embla-photo-track')||gallery).append(slide);});
    restore();const field=widget.querySelector('[data-profile-primary]');if(field&&!field.value&&input._photoFiles.length)field.value='new:0';
    widget.querySelectorAll('.profile-primary-badge').forEach(b=>b.hidden=b.closest('.profile-photo-slide').dataset.photoId!==field?.value);
    App.refreshProfilePhotoInput(widgetId);requestAnimationFrame(()=>{const slide=gallery.querySelector('.profile-photo-slide.is-new:last-child');if(slide)App.scrollProfileGallery(widgetId,slide.dataset.photoId);App.updateProfileGallery(gallery);});
  };
  const remove=App.removeProfilePhotoPreview;
  App.removeProfilePhotoPreview=function(widgetId,photoId){
    const widget=document.getElementById(widgetId),gallery=widget?.querySelector('.profile-photo-carousel');if(!gallery)return;
    if(!photoId.startsWith('new:'))return remove.call(App,widgetId,photoId);
    const input=(widget.closest('.modal')||document).querySelector('[data-profile-upload]'),slides=[...gallery.querySelectorAll('.profile-photo-slide.is-new')],slide=slides.find(s=>s.dataset.photoId===photoId);if(!input||!slide)return;
    const index=Number(photoId.slice(4)),field=widget.querySelector('[data-profile-primary]'),choice=field?.value||'';URL.revokeObjectURL(slide.querySelector('img').src);slide.remove();input._photoFiles.splice(index,1);
    [...gallery.querySelectorAll('.profile-photo-slide.is-new')].forEach((s,i)=>s.dataset.photoId='new:'+i);
    if(field&&choice.startsWith('new:')){const selected=Number(choice.slice(4));field.value=selected===index?(gallery.querySelector('.profile-photo-slide:not(.is-deleted)')?.dataset.photoId||''):'new:'+(selected>index?selected-1:selected);}
    const dt=new DataTransfer();input._photoFiles.forEach(file=>dt.items.add(file));input.files=dt.files;
    widget.querySelectorAll('.profile-primary-badge').forEach(b=>b.hidden=b.closest('.profile-photo-slide').dataset.photoId!==field?.value);
    App.refreshProfilePhotoInput(widgetId);App.updateProfileGallery(gallery);
  };
})();

