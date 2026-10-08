/* Item artwork uses the same binary cache and compressor as NPC portraits. */
const ItemPictures = {
  field(it,kind,prefix) {
    const src=ImageCache.resolve(kind,it);
    return `<div class="span-2 item-picture-field"><label for="${prefix}Image">Picture (optional)</label>${src?`<img class="item-picture-preview" src="${Utils.esc(src)}" alt="Current item picture">`:''}<input id="${prefix}Image" type="file" accept="image/*">${src?`<label class="check-row"><input id="${prefix}RemoveImage" type="checkbox">Remove current picture</label>`:''}<small class="row-sub">Compressed automatically, just like NPC portraits. Mention Codex names in the description to connect them.</small></div>`;
  },
  thumbnail(it,kind) {
    const src=ImageCache.resolve(kind,it);
    return src ? `<span class="item-thumbnail" aria-hidden="true"><img src="${Utils.esc(src)}" alt="" loading="lazy" decoding="async"></span>` : '';
  },
  hero(it,kind) {
    const src=ImageCache.resolve(kind,it);
    return src?`<figure class="item-picture-hero"><button type="button" data-item-kind="${Utils.esc(kind)}" data-item-id="${Utils.esc(it.id)}" aria-label="View ${Utils.esc(it.name||'item')} picture" onclick="AppImageViewer.single(this.dataset.itemKind==='loot'?'loot':'playerItem',this.dataset.itemId)"><img src="${Utils.esc(src)}" alt="${Utils.esc(it.name||'Item')}" decoding="async"></button></figure>`:'';
  },
  async save(it,kind,prefix) {
    const file=document.getElementById(`${prefix}Image`)?.files?.[0];
    if (!file) {
      if(document.getElementById(`${prefix}RemoveImage`)?.checked) {
        await ImageCache.delete(ImageCache.cacheKey(kind,it.id));
        for(const field of ['imageUrl','imagePath','imageUploadedFrom','itemImageHash']) delete it[field];
      }
      return;
    }
    const blob=await ImageTools.compress(file);
    const hash=await ImageCache.hashBlob(blob);
    await ImageCache.set(ImageCache.cacheKey(kind,it.id),blob,hash);
    it.itemImageHash=hash;
  },
  same(a,b) {
    const identity=x=>x.itemImageHash||x.imageUploadedFrom||x.imagePath||x.imageUrl||'';
    return (a.note||'')===(b.note||'') && identity(a)===identity(b);
  },
  async copy(from,fromKind,to,toKind) {
    for (const field of ['imageUrl','imagePath','imageUploadedFrom','itemImageHash']) if (from[field]) to[field]=from[field];
    const blob=await ImageCache.getBlob(ImageCache.cacheKey(fromKind,from.id));
    if(blob) {
      const hash=ImageCache._hashes.get(ImageCache.cacheKey(fromKind,from.id))||await ImageCache.hashBlob(blob);
      await ImageCache.set(ImageCache.cacheKey(toKind,to.id),blob,hash);
      to.itemImageHash=hash;
    }
  }
};

// Prevent repeated taps from creating duplicate records while artwork compresses.
for(const name of ['saveLoot','savePlayerItem']) {
  const original=Actions[name];let pending=false;
  Actions[name]=async function(...args){if(pending)return;pending=true;try{return await original.apply(this,args);}finally{pending=false;}};
}
