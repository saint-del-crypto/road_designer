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
