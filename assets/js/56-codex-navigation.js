/* Browsing changes preserve campaign identities and inventories. */
(() => {
  App.normalizeCodexNav = function(nav) {
    const result={...nav,order:[...(nav.order||[])],shown:[...(nav.shown||[])]};
    if (!App.navKeyEnabled('codex')) return result;
    result.order=result.order.filter(k=>k!=='maps');
    if(!result.order.includes('codex'))result.order.splice(Math.max(0,result.order.indexOf('more')),0,'codex');
    result.order.splice(result.order.indexOf('codex'),0,'maps');
    result.shown=Array.from(new Set([...result.shown,'maps','codex']));
    return result;
  };
  App.NAV_DEFS.maps.locked=true;
  App.NAV_DEFS.codex.locked=true;
  const get=App.getNavPrefs,save=App.saveNavPrefs;
  App.getNavPrefs=function(...args){return App.normalizeCodexNav(get.apply(this,args));};
  App.saveNavPrefs=function(nav){return save.call(this,App.normalizeCodexNav(nav));};
})();
