const add=([x,y],[a,b])=>[x+a,y+b], sub=([x,y],[a,b])=>[x-a,y-b],
 mul=([x,y],k)=>[x*k,y*k],len=p=>Math.hypot(...p),dist=(p,q)=>len(sub(p,q)),
 mid=(p,q)=>mul(add(p,q),.5), dot=([x,y],[a,b])=>x*a+y*b,
 unit=p=>mul(p,1/(len(p)||1)),normal=([x,y])=>[-y,x],
 lengthOf=p=>p.slice(1).reduce((s,q,i)=>s+dist(q,p[i]),0);
function project(p,a,b){
 const v=sub(b,a);
 return add(a,mul(v,Math.max(0,Math.min(1,dot(sub(p,a),v)/(dot(v,v)||1)))));
}
// Screen coordinates. Limit the miter near hairpin turns.
function offset(points,d){
 const p=points.filter((q,i)=>!i||dist(q,points[i-1])>1e-6);
 const n=p.slice(1).map((q,i)=>normal(unit(sub(q,p[i]))));
 if(!n.length)return points;
 return p.map((q,i)=>{
 const a=n[i-1]||n[i], b=n[i]||a, v=unit(add(a,b));
 return add(q,mul(v,d/Math.max(.3,dot(a,v))));
 });
}
function smooth(p){
 if(p.length<3)return p;
 const result=[p[0]];
 for(let i=1;i<p.length;i++){
 const a=p[i-2]||p[0],b=p[i-1],c=p[i],d=p[i+1]||c;
 const u=mul(sub(c,a),.5),v=mul(sub(d,b),.5);
 for(let j=1;j<=24;j++){
 const t=j/24,k=t*t*(3-2*t);
 result.push(add(add(mul(b,1-k),mul(c,k)),add(mul(u,t*(1-t)**2),mul(v,t*t*(t-1)))));
 }}
 return result;
}
if(typeof module!=='undefined')module.exports={offset,smooth,project,lengthOf};

// Sample a signed circular arc. Positive angles run clockwise in image coordinates.
const cross2=(a,b)=>a[0]*b[1]-a[1]*b[0];
function sweep(center,start,angle){
 const v=sub(start,center),n=Math.max(2,Math.ceil(Math.abs(angle)*36/Math.PI));
 return Array.from({length:n+1},(_,i)=>{
  const t=angle*i/n;
  return add(center,add(mul(v,Math.cos(t)),mul(normal(v),Math.sin(t))));
 });
}
function arc3(p){
 if(p.length!==3)return null;
 const [a,b,c]=p,u=sub(b,a),v=sub(c,a),det=2*cross2(u,v);
 if(Math.abs(det)<1e-8*Math.max(1,len(u)*len(v))||dist(b,c)<1e-7)return null;
 const center=add(a,mul(sub(mul(normal(u),dot(v,v)),mul(normal(v),dot(u,u))),1/det));
 const x=sub(a,center),y=sub(c,center);
 let angle=Math.atan2(cross2(x,y),dot(x,y));
 if(angle*det<0)angle+=Math.sign(det)*2*Math.PI;
 return {center,radius:len(x),angle,points:sweep(center,a,angle)};
}
function fillet(p,r,closed=false){
 if(!r||p.length<3)return p;
 const cuts=p.map((b,i)=>{
  if(!closed&&(i===0||i===p.length-1))return null;
  const a=sub(b,p[(i+p.length-1)%p.length]),c=sub(p[(i+1)%p.length],b);
  const angle=Math.atan2(cross2(a,c),dot(a,c));
  if(Math.abs(angle)<1e-6||Math.PI-Math.abs(angle)<1e-6)return null;
  const d=r*Math.tan(Math.abs(angle)/2),start=sub(b,mul(unit(a),d));
  return {d,start,angle,center:add(start,mul(normal(unit(a)),Math.sign(angle)*r))};
 });
 for(let i=0;i<p.length-(closed?0:1);i++){
  const j=(i+1)%p.length;
  if((cuts[i]?.d||0)+(cuts[j]?.d||0)>dist(p[i],p[j])+1e-7)return null;
 }
 return cuts.flatMap((cut,i)=>cut?sweep(cut.center,cut.start,cut.angle):[p[i]]);
}
// Intersect an end segment (or its continuation) with finite boundary segments.
function endHit(a,b,boundaries,extend){
 const v=sub(b,a);let best=Infinity,result=null;
 for(const q of boundaries)for(let i=1;i<q.length;i++){
  const u=sub(q[i],q[i-1]),w=sub(q[i-1],a),det=cross2(v,u);
  if(Math.abs(det)<1e-9)continue;
  const t=cross2(w,u)/det,s=cross2(w,v)/det;
  if(s<0||s>1||t<1e-7||(extend?t<=1+1e-7:t>=1-1e-7))continue;
  if(Math.abs(1-t)<best){best=Math.abs(1-t);result=add(a,mul(v,t))}
 }
 return result;
}
// Even-odd scan conversion clips hatching to concave polygons too.
function hatch(p,step,angle){
 if(p.length<3)return [];
 const t=angle*Math.PI/180,u=[Math.cos(t),Math.sin(t)],v=normal(u);
 const a=p.map(q=>[dot(q,u),dot(q,v)]),out=[];
 let lo=Infinity,hi=-Infinity;
 for(const [,y] of a){lo=Math.min(lo,y);hi=Math.max(hi,y)}
 for(let n=0;n<2000;n++){
  const y=lo+(n+.5)*step;if(y>=hi)break;
  const xs=[];
  a.forEach(([x1,y1],i)=>{
   const [x2,y2]=a[(i+1)%a.length];
   if((y1>y)!==(y2>y))xs.push(x1+(x2-x1)*(y-y1)/(y2-y1));
  });
  xs.sort((a,b)=>a-b);
  for(let i=1;i<xs.length;i+=2)out.push([xs[i-1],xs[i]].map(x=>add(mul(u,x),mul(v,y))));
 }
 return out;
}
