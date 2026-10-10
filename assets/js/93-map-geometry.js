/* web-v43.3: ported from the territory prototype. v44.0 made its borders
   campaign data (97), v44.1 made it the chart viewer (98), and v44.3 removed
   what those replaced. */
// Image-relative MultiPolygon geometry: polygons -> rings -> [x,y].
const TerritoryGeometry = {
  of(t) { return t.geometry || (t.vertices?.length ? [[t.vertices]] : []); },
  area(geometry) {
    const ringArea=r=>Math.abs(r.reduce((a,[x,y],i)=>{const [nx,ny]=r[(i+1)%r.length];return a+x*ny-nx*y;},0)/2);
    return geometry.reduce((total,p)=>total+ringArea(p[0])-p.slice(1).reduce((a,r)=>a+ringArea(r),0),0);
  },
  valid(g) { return Array.isArray(g)&&g.length>0&&g.every(p=>p.length&&p.every(r=>r.length>=3&&r.every(v=>v.length===2&&v.every(n=>Number.isFinite(n)&&n>=-1e-9&&n<=1+1e-9))))&&this.area(g)>1e-10; },
  plan(rows,item,eligibleIds) {
    const shape=this.of(item),eligible=new Set(eligibleIds),changed=[];
    const next=rows.filter(t=>t.id!==item.id).flatMap(t=>{
      if(!eligible.has(t.id)||t.chartId!==item.chartId||String(t.levelId)!==String(item.levelId))return [t];
      const before=this.of(t),overlap=polygonClipping.intersection(before,shape);
      if(this.area(overlap)<1e-10)return [t];
      const geometry=polygonClipping.difference(before,shape);
      changed.push({id:t.id,name:t.name,removed:!geometry.length});
      return geometry.length?[{...t,geometry,vertices:geometry[0][0]}]:[];
    });
    return {rows:next.concat(item),changed};
  }
};
