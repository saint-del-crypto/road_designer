// Additional tools share the existing layer model and project format.
Object.assign(labels,{arc:'三點弧',hatch:'槽化線',island:'庇護島',parking:'停車格',taper:'漸變道',junction:'路口'});
icons.push('M3 19A16 16 0 0 1 19 3M3 17V21M17 3H21','M3 20L12 3L21 20ZM6 15L15 9M9 20L17 14','M10 3H14Q17 3 17 6V18Q17 21 14 21H10Q7 21 7 18V6Q7 3 10 3Z','M3 4H21V20H3ZM10 17V7H14A3 3 0 0 1 14 13H10','M3 20H21V4H15ZM15 4V20','M2 8H8V2M16 2V8H22M2 16H8V22M16 22V16H22');
Object.assign(layerOf,{arc:3,hatch:2,island:2,parking:2,taper:4});
const closedTool=t=>['area','hatch'].includes(t);
const minimum=t=>single.includes(t)?1:closedTool(t)||t==='arc'?3:2;
function geometryOf(o,m){
 if(o.type==='arc')return arc3(o.p)?.points||o.p;
 if(o.type==='curve'||o.type==='road'&&o.bend)return smooth(o.p);
 return fillet(o.p,(o.radius||0)*m,closedTool(o.type))||o.p;
}
function special(o,m,stroke){
 const {type,color}=o,p=geometryOf(o,m),w=o.width*m;
 const poly=(points,fill)=>'<polygon points="'+points.join(' ')+'" fill="'+fill+'"/>';
 if(type==='hatch'){
  const outline=stroke([...p,p[0]],color,.15*m);
  return outline+hatch(p,(o.width+o.spacing)*m,o.angle).map(q=>stroke(q,color,w)).join('');
 }
 if(p.length<2)return '';
 const [a,b]=p,d=sub(b,a),u=unit(d),v=mul(normal(u),o.flip?-1:1),l=len(d);
 const xy=(x,y)=>add(a,add(mul(u,x),mul(v,y)));
 if(type==='parking'){
  const n=Math.min(500,Math.floor(l/w+1e-8)),h=o.depth*m;
  if(!n)return stroke(p,'#e89d57',.1*m);
  let s=stroke([a,xy(n*w,0),xy(n*w,h),xy(0,h),a],color,.1*m);
  for(let i=1;i<n;i++)s+=stroke([xy(i*w,0),xy(i*w,h)],color,.1*m);
  return s;
 }
 if(type==='island'){
  const q=[xy(0,-w/2),xy(l,-w/2),xy(l,w/2),xy(0,w/2)];
  const r=fillet(q,Math.min(l,w)*.49,true)||q;
  return poly(r,color)+stroke([...r,r[0]],'#ffce58',.15*m);
 }
 if(type==='taper'){
  const edge=[xy(0,o.start*m),xy(l,w)];
  return poly([a,b,...edge.slice().reverse()],color)+stroke(edge,'#ffffff',.15*m)+stroke([a,b],'#ffffff',.1*m,3*m+' '+4*m);
 }
 if(type==='cross'&&o.fixed){
  const bar=.4*m,gap=o.spacing*m,step=bar+gap,n=Math.min(2000,Math.floor((l+gap+1e-7)/step));
  const margin=(l-n*step+gap)/2;
  return Array.from({length:n},(_,i)=>{const x=margin+i*step;return poly([xy(x,-w/2),xy(x,w/2),xy(x+bar,w/2),xy(x+bar,-w/2)],color)}).join('');
 }
}
function junctionParts(center,m,o){
 const parts=[],half=o.width*o.lanes/2,angle=o.angle*Math.PI/180;
 function put(type,p,extra={}){parts.push({...defaults(type),p,...extra})}
 function rotate(i,x,y){
  const a=angle+i*Math.PI/2;
  return add(center,mul([x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)],m));
 }
 put('area',Array.from({length:4},(_,i)=>rotate(i,half,half)),{color:o.color});
 for(let i=0;i<4;i++){
  if(i===2&&o.three)continue;
  const at=(x,y)=>rotate(i,x,half+y);
  put('road',[at(0,0),at(0,o.depth)],{width:o.width,lanes:o.lanes,color:o.color});
  put('cross',[at(-half,4.5),at(half,4.5)]);
  put('stop',[at(0,8.2),at(half,8.2)]);
  for(let j=0;j<o.lanes/2;j++)put('arrow',[at((j+.5)*o.width,12)],{angle:(o.angle+i*90)%360,width:3.5});
 }
 return parts;
}
function adjustEnd(o,first,extend){
 const ends=first?o.p.slice().reverse():o.p;
 const bounds=items().filter(t=>t!==o&&!doc.hidden[layerOf[t.type]]&&['line','stop','arc','curve','area','road'].includes(t.type))
 .map(t=>{const p=geometryOf(t,doc.m);return t.type==='area'?[...p,p[0]]:p});
 const hit=endHit(ends.at(-2),ends.at(-1),bounds,extend);
 if(!hit)return hint('該端找不到交點，請檢查可見圖層及線段方向');
 record();o.p[first?0:o.p.length-1]=hit;changed();
}
function extraFields(o,field,panel){
 const t=o.type;
 const note=s=>panel.insertAdjacentHTML('beforeend','<p class="note">'+s+'</p>');
 if(['line','area','road'].includes(t)&&!o.bend){
  field('radius','圓角半徑 (m)',null,0);
  if(o.radius&&!fillet(o.p,o.radius*doc.m,closedTool(t)))note('半徑超過相鄰線段可用長度，暫時顯示直角。');
 }
 if(t==='arc'&&o.p.length){
  const a=arc3(o.p);note(a?'半徑 '+(a.radius/doc.m).toFixed(2)+' m · 圓心角 '+(Math.abs(a.angle)*180/Math.PI).toFixed(1)+'°':'三點共線，請移動中間點。');
 }
 if(t==='junction'){field('three','T 字路口');field('depth','每臂長 (m)',null,15,500);field('angle','旋轉 (°)',null,-360,360);note('點選中心放置。各路臂與標線可分開調整，整組可一次復原。')}
 if(t==='taper'){field('start','起始寬 (m)',null,0);note('沿既有車道邊界點兩端，由起始寬漸變至終點寬。')}
 if(['parking','taper'].includes(t))field('flip','翻到另一側');
 if(t==='parking'){
  field('depth','車格深 (m)');
  if(o.p.length)note('完整車格 '+Math.min(500,Math.floor(dist(...o.p)/(o.width*doc.m)+1e-8))+' 格，最多 500 格');
 }
 if(t==='hatch'){field('spacing','斜紋淨距 (m)');field('angle','斜紋角度 (°)',null,-360,360);note('參考值為斜紋寬 0.20 m、淨距 0.30 m。角度相對畫布，請依路向調整。')}
 if(t==='cross'){
  field('fixed','固定線寬');
  field('spacing',o.fixed?'淨距 (m)':'舊版節距 (m)');
  if(o.fixed)note('枕木寬 0.40 m。'+(o.width<2||o.width>8||o.spacing<.4||o.spacing>.8?'目前超出參考尺寸，帶寬 2–8 m，淨距 0.4–0.8 m。':'每組條紋置中等距排列。'));
 }
 if(t==='stop'&&(o.width<.3||o.width>.4))note('停止線參考寬度為 0.30–0.40 m。');
}

// A reduced preview is for display only. Project coordinates and downloads use the original.
let previewSource='',previewURL='',previewFailed=false;
function displaySource(){
 return previewURL&&zoom<.45?previewURL:doc.image;
}
function refreshPhoto(){
 if(previewSource!==doc.image){
  previewSource=doc.image;previewURL='';previewFailed=false;
  if(doc.image&&Math.max(doc.w,doc.h)>4096)makePreview(doc.image);
 }
 const src=displaySource();
 for(const id of ['photo','rawPhoto']){
  const image=$(id);
  if(image&&image.getAttribute('href')!==src)image.setAttribute('href',src);
 }
 $('quality').textContent=!src?'未匯入影像':doc.w+' × '+doc.h+' px · '+(previewFailed?'原圖模式':previewURL&&src===previewURL?'快速預覽':'原圖');
}
async function makePreview(src){
 try{
  const im=new Image();im.src=src;await im.decode();
  if(previewSource!==src)return;
  const canvas=document.createElement('canvas'),s=3072/Math.max(im.naturalWidth,im.naturalHeight);
  canvas.width=Math.max(1,Math.round(im.naturalWidth*s));canvas.height=Math.max(1,Math.round(im.naturalHeight*s));
  canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);
  const data=canvas.toDataURL('image/webp',.9);
  if(data.length>10)previewURL=data;
 }catch{if(previewSource===src)previewFailed=true}
 refreshPhoto();
}

function repeatedArrows(o,step,count){
 const lane=nearestLane(o);
 if(!lane)return [];
 const {path,j,target,angle,forward}=lane;
 const points=[target,...(forward?path.slice(j):path.slice(0,j).reverse())];
 let remaining=step,results=[];
 for(let i=1;i<points.length&&results.length<count;i++){
  const a=points[i-1],v=sub(points[i],a),l=len(v);
  if(l<1e-7)continue;
  while(remaining<=l+1e-8&&results.length<count){
   results.push({...o,p:[add(a,mul(v,remaining/l))],angle:+(Math.atan2(v[1],v[0])*180/Math.PI+90).toFixed(2)});
   remaining+=step;
  }
  remaining-=l;
 }
 return results;
}
function repeatPanel(o,panel){
 const form=document.createElement('div');
 form.innerHTML='<label>間距 (m)<input type="number" min=".1" max="5000" step="any" value="10"></label><label>新增數量<input type="number" min="1" max="100" value="3"></label><button>沿車道排列</button>';
 form.querySelector('button').onclick=()=>{
  const [spacing,count]=Array.from(form.querySelectorAll('input'),i=>i.valueAsNumber);
  if(!(spacing>=.1&&spacing<=5000&&Number.isInteger(count)&&count>=1&&count<=100))return hint('請輸入有效間距與 1–100 個箭頭');
  const batch=repeatedArrows(o,spacing*doc.m,count);
  if(!batch.length)return hint('請檢查附近車道、箭頭方向與剩餘長度');
  record();items().push(...batch);changed();hint('沿車道新增 '+batch.length+' 個箭頭，遇道路端點即停止');
 };
 panel.append(form);
}
