/* web-v44.26: a see-through picture gets a false white behind it (Alex: a black
   symbol PNG on a god's album vanished into the slide's near-black backing).
   Uploads keep their transparency (WebP), so every frame's own background —
   dark on album slides, brass on tiles — showed through. When a picture loads it
   is sampled once at 24×24; if any pixel is see-through it gets a soft off-white
   behind it. Opaque photos are untouched; chart artwork is skipped. */
(()=>{
 const BG='#fbf7ec',seen=new Map(); // src → true / false
 const skip=img=>!img.src||/\.jpe?g(\?|$)/i.test(img.src)||img.closest('.leaflet-container,.mp-map,.mpc-face,.mpc-party')||img.naturalWidth<2;
 const sample=img=>{const c=document.createElement('canvas');c.width=c.height=24;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,24,24);const d=x.getImageData(0,0,24,24).data;for(let i=3;i<d.length;i+=4)if(d[i]<245)return true;return false;};
 const paint=(img,alpha)=>{if(alpha){img.style.setProperty('background-color',BG,'important');img.classList.add('img-has-alpha');}};
 const test=img=>{
  if(skip(img))return;
  const src=img.currentSrc||img.src;
  if(seen.has(src))return paint(img,seen.get(src));
  try{const a=sample(img);seen.set(src,a);paint(img,a);}
  catch{ // a picture from another origin can't be read directly; read a CORS copy
   seen.set(src,false);const copy=new Image();copy.crossOrigin='anonymous';
   copy.onload=()=>{try{const a=sample(copy);seen.set(src,a);document.querySelectorAll('img').forEach(i=>{if((i.currentSrc||i.src)===src)paint(i,a);});}catch{}};
   copy.src=src;
  }
 };
 document.addEventListener('load',e=>{if(e.target?.tagName==='IMG')test(e.target);},true);
 new MutationObserver(list=>{for(const m of list)for(const n of m.addedNodes){if(n.nodeType!==1)continue;(n.tagName==='IMG'?[n]:n.querySelectorAll?.('img')||[]).forEach(i=>{if(i.complete&&i.naturalWidth)test(i);});}})
  .observe(document.documentElement,{childList:true,subtree:true});
 window.ImageAlpha={test,seen};
})();
