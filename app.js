'use strict';
const $=id=>document.getElementById(id), click=(id,fn)=>$(id).onclick=fn;
const board=$('board'),guide=$('guide'),single=['text','box','arrow'],two=['island','parking','taper','cross','stop','scale','measure'];
const fresh=()=>({name:'未命名道路',w:1200,h:800,m:12,cal:false,image:'',alpha:100,light:100,hidden:[],locked:[],plans:[{name:'方案 A',items:[]}],index:0});
let doc=fresh(),tool='select',sel=-1,draft=[],mouse,drag,pan=false,zoom=1,origin=[0,0],snap=true,grid=false,magnet;
let undonePoints=[],persisted=0;
let compare='';
let preset=defaults('line'),past=[],future=[],timer,revision=0;
const items=()=>doc.plans[doc.index].items,current=()=>items()[sel],clone=o=>JSON.parse(JSON.stringify(o));
const hint=s=>$('hint').textContent=s;
const snapshot=()=>({...clone({...doc,image:''}),image:doc.image});
function record(before=snapshot()){past.push(before);if(past.length>55)past.shift();future=[]}
function dirty(){
 revision++;$('status').textContent='草稿儲存中';clearTimeout(timer);timer=setTimeout(autosave,350);
}
function changed(){dirty();refresh()}
function drafting(){return layerOf[tool]!=null&&!single.includes(tool)}
function projectData(){
 if(!draft.length||!drafting())return doc;
 return {...doc,unfinished:{...preset,p:draft}};
}
function resumeSketch(){
 if(!doc.unfinished)return false;
 const pending=doc.unfinished;delete doc.unfinished;
 tool=pending.type;draft=pending.p;preset={...pending,p:[]};
 hint('已恢復未完成的'+labels[tool]+'，可繼續描繪');return true;
}
// A narrow painted stroke may be less than one screen pixel at overview zoom.
function pickObject(p,direct){
 const hit=items()[direct];
 if(hit&&!doc.locked[layerOf[hit.type]]&&!['area','road','taper'].includes(hit.type))return direct;
 let best=6/zoom,chosen=hit&&!doc.locked[layerOf[hit.type]]?direct:-1;
 items().forEach((o,i)=>{
  const l=layerOf[o.type];
  if(doc.locked[l]||doc.hidden[l]||!['arc','line','curve','stop','cross'].includes(o.type))return;
  const path=geometryOf(o,doc.m);
  for(let j=1;j<path.length;j++){
   const d=dist(p,project(p,path[j-1],path[j]));
   if(d<=best){best=d;chosen=i}
  }
 });
 return chosen;
}
function draftUI(){
 const active=draft.length>0;
 $('draftBar').hidden=!active;
 $('nodes').textContent=(labels[tool]||'校正比例')+' · '+draft.length+' 點';
 $('finish').disabled=draft.length<minimum(tool);
 $('undo').disabled=!active&&!past.length;
 $('redo').disabled=!undonePoints.length&&(active||!future.length);
}
function editPoint(redo){
 if(redo?!undonePoints.length:!draft.length)return;
 if(redo)draft.push(undonePoints.pop());else undonePoints.push(draft.pop());
 mouse=null;magnet=null;overlay();draftUI();if(drafting())dirty();
}
function abandon(){
 if(draft.length&&drafting()){
  if(!confirm('目前的'+labels[tool]+'還有 '+draft.length+' 個節點未完成。要放棄這些節點嗎？'))return false;
  dirty();
 }
 return true;
}
function cancelDraft(){
 if(drafting()&&draft.length)dirty();
 draft=[];undonePoints=[];mouse=null;magnet=null;draftUI();overlay();hint('已取消本次繪製');
}
click('finish',()=>finish());click('backPoint',()=>editPoint(false));click('cancelDraft',cancelDraft);

function historyStep(from,to){
 if(!from.length)return;
 to.push(snapshot());doc=from.pop();reset();changed();
}
function reset(){undonePoints=[];compare='';sel=-1;draft=[];drag=null;magnet=null;mouse=null;tool='select';hint('選取物件編輯，或拖入空拍圖建立專案')}
function fit(){
 zoom=Math.max(.001,Math.min(120,Math.max(1,board.clientWidth-44)/doc.w,Math.max(1,board.clientHeight-144)/doc.h));
 origin=[(board.clientWidth-doc.w*zoom)/2,(board.clientHeight-doc.h*zoom)/2];camera();
}
function camera(){
 $('view').setAttribute('transform','translate('+origin.join(' ')+') scale('+zoom+')');
 $('percent').textContent=+(zoom*100).toFixed(1)+'%';refreshPhoto();positionSplit();overlay();
}
function scaleBy(f,p=[board.clientWidth/2,board.clientHeight/2]){
 const z=Math.min(120,Math.max(.001,zoom*f));
 origin=sub(p,mul(sub(p,origin),z/zoom));zoom=z;camera();
}
function draw(){
 for(const id of ['paper','photo']){
 const el=$(id);el.setAttribute('width',doc.w);el.setAttribute('height',doc.h);
 }
 const photo=$('photo');
 refreshPhoto();
 photo.style.opacity=doc.hidden[6]?0:doc.alpha/100;photo.style.filter='brightness('+doc.light+'%)';
 $('drawing').innerHTML=renderPlan(items(),true);
 paintComparison();overlay();
}
function renderPlan(list,editable){
 const groups=layers.map(()=>[]);
 list.forEach((o,i)=>{
  const l=layerOf[o.type];
  if(!doc.hidden[l])groups[l].push('<g '+(editable?'data-id="'+i+'" ':'')+(doc.locked[l]?'pointer-events="none"':'')+'>'+renderObject(o,doc.m)+'</g>');
 });
 return groups.reverse().flat().join('');
}
function positionSplit(){
 if(compare==='')return;
 const x=(board.clientWidth*(+$('split').value/100)-origin[0])/zoom;
 const top=-origin[1]/zoom,h=board.clientHeight/zoom;
 const left=-origin[0]/zoom;
 const mask=$('wipeMask'),line=$('wipeLine');
 for(const [k,v] of Object.entries({x:left,y:top,width:Math.max(0,x-left),height:h})){mask.setAttribute(k,v);$('wipeBg').setAttribute(k,v)}
 for(const [k,v] of Object.entries({x1:x,x2:x,y1:top,y2:top+h,'stroke-width':2/zoom}))line.setAttribute(k,v);
}
function paintComparison(){
 const group=$('comparison');
 $('swipe').hidden=compare==='';
 if(compare===''){group.innerHTML='';return}
 const other=compare==='base'?null:doc.plans[Number(compare)];
 $('leftName').textContent=other?other.name:'原始底圖';
 $('rightName').textContent=doc.plans[doc.index].name;
 group.innerHTML='<defs><clipPath id="wipe"><rect id="wipeMask"/></clipPath></defs>'+
  '<g clip-path="url(#wipe)"><rect id="wipeBg" fill="#12181f"/><use href="#paper"/>'+
  (other?'<use href="#photo"/>'+renderPlan(other.items,false):'<image id="rawPhoto"/>')+
  '</g><line id="wipeLine" stroke="#62ffce"/>';
 if(!other){
  const photo=$('rawPhoto');
  photo.setAttribute('width',doc.w);photo.setAttribute('height',doc.h);photo.setAttribute('href',displaySource());
 }
 positionSplit();
}
$('split').oninput=positionSplit;
$('compare').onchange=e=>{
 const value=e.target.value;
 if(!abandon()){$('compare').value=compare;return}
 reset();compare=value;refresh();
 if(compare!=='')hint('比較中 · 拖動畫布平移，可匯出比較 PNG');
};
click('closeCompare',()=>choose('select'));
function overlay(){
 const z=1/zoom,t=current(),points=t?t.p:draft;
 let html='';
 if(grid){
 let s=doc.m;while(s*zoom<18)s*=5;
 html='<defs><pattern id="mesh" width="'+s+'" height="'+s+'" patternUnits="userSpaceOnUse"><path d="M0 '+s+'V0H'+s+'" fill="none" stroke="#a8dbe280" stroke-width="'+z+'"/></pattern></defs><rect width="'+doc.w+'" height="'+doc.h+'" fill="url(#mesh)"/>';
 }
 const q=draft.length&&mouse?[...draft,mouse]:points;
 if(tool==='junction'&&mouse)html+='<g opacity=".72">'+junctionParts(mouse,doc.m,preset).map(o=>renderObject(o,doc.m)).join('')+'</g>';
 if(draft.length&&q.length>1&&layerOf[tool]!=null)html+='<g opacity=".75">'+renderObject({...preset,p:q},doc.m)+'</g>';
 if(t&&['curve','arc','road','line'].includes(t.type)){
  html+='<polyline fill="none" points="'+geometryOf(t,doc.m).join(' ')+'" stroke="#5fffdc" opacity=".35" stroke-width="'+6*z+'"/>';
 }
 if(q.length>1)html+='<polyline fill="none" points="'+q.join(' ')+'" stroke="#55f4cf" stroke-width="'+1.8*z+'" stroke-dasharray="'+5*z+' '+3*z+'"/>';
 for(const [x,y] of points)html+='<circle cx="'+x+'" cy="'+y+'" r="'+5*z+'" fill="#173630" stroke="#65ffe1" stroke-width="'+2*z+'"/>';
 if(t&&t.type==='line')html+='<text x="'+points[0][0]+'" y="'+(points[0][1]-10*z)+'" fill="#61f5d5" stroke="#152434" stroke-width="'+3*z+'" paint-order="stroke" font-size="'+13*z+'">起</text>';
 if(magnet)html+='<circle cx="'+magnet[0]+'" cy="'+magnet[1]+'" r="'+9*z+'" fill="none" stroke="#ffbf44" stroke-width="'+2*z+'"/>';
 guide.innerHTML=html;
}
function refresh(){
 $('name').value=doc.name;$('alpha').value=doc.alpha;$('light').value=doc.light;
 draftUI();
 $('plan').replaceChildren(...doc.plans.map((a,i)=>new Option(a.name,i,false,i===doc.index)));
 $('compare').replaceChildren(new Option('關閉比較',''),new Option('原始底圖','base'),...doc.plans.flatMap((a,i)=>i===doc.index?[]:[new Option(a.name,String(i))]));
 $('compare').value=compare;
 $('ratio').textContent=(doc.cal?'已校正':'示意比例')+' · 1 m = '+(+doc.m.toFixed(3))+' px';
 $('count').textContent=items().length+' 個物件';
 $('layers').innerHTML=layers.map((n,i)=>'<div class="row layer"><span>'+n+'</span><button data-show="'+i+'" class="'+(doc.hidden[i]?'off':'')+'">'+(doc.hidden[i]?'隱藏':'顯示')+'</button>'+(i===6?'固定底圖':'<button data-lock="'+i+'" class="'+(doc.locked[i]?'off':'')+'">'+(doc.locked[i]?'鎖定':'可編輯')+'</button>')+'</div>').join('');
 for(const b of document.querySelectorAll('[data-tool]'))b.classList.toggle('active',b.dataset.tool===tool);
 $('scale').classList.toggle('active',tool==='scale');
 board.style.cursor=compare!==''||tool==='hand'?'grab':tool==='select'?'default':'crosshair';
 properties();draw();
}
function properties(){
 const o=current()||(layerOf[tool]!=null||tool==='junction'?preset:null),panel=$('props');
 panel.replaceChildren();$('title').textContent=o?labels[o.type]+(current()?' · 物件屬性':' · 繪製設定'):'繪圖工作區';
 if(!o){panel.innerHTML='<p>選擇左側工具開始描繪，或點選畫布上的物件調整尺寸。</p>';return}
 const field=(key,label,options,min=.01,max=1000)=>{
 const row=document.createElement('label'),el=document.createElement(options?'select':'input');
 row.textContent=label;
 if(options)el.append(...options.map(v=>new Option(v,v)));
 else if(key==='text'){el.type='text';el.maxLength=100}
 else if(key==='color')el.type='color';
 else if(typeof o[key]==='boolean')el.type='checkbox';
 else {el.type='number';el.min=min;el.max=max;el.step=key==='lanes'?1:'any'}
 el.value=o[key];el.checked=!!o[key];
 el.onchange=()=>{
 if(!el.checkValidity()||!el.value){
  hint(label+'輸入無效，已保留原值'+(el.type==='number'?'（範圍 '+min+'–'+max+'）':''));
  el.value=o[key];return;
 }
 if(current())record();
 o[key]=key==='lanes'?Number(el.value):el.type==='checkbox'?el.checked:el.type==='number'?+el.value:el.value;
 if(key==='style'&&el.value==='雙黃線')o.width=.1;
 if(key==='style')o.color=el.value.includes('黃')?'#ffca42':el.value==='紅線'?'#ff5050':'#ffffff';
 if(current())changed();else {properties();overlay();if(draft.length)dirty()}
 };
 row.append(el);panel.append(row);
 };
 const t=o.type;
 if(t==='arrow')field('dir','方向',directions);
 if(t==='text')field('text','路面文字');
 if(['line','curve','arc'].includes(t))field('style','線型',styles);
 if(t==='junction')field('lanes','雙向車道',[2,4,6,8]);
 if(t==='road'){field('lanes','車道數',null,1,16);field('divide','中央雙黃線');field('bend','平滑彎道')}
 const widthLabel={junction:'車道寬',parking:'車格寬',island:'島寬',hatch:'斜紋寬',taper:'終點寬',road:'車道寬',text:'字高',arrow:'箭頭長',cross:'帶寬',box:'區域寬'};
 if(t!=='area')field('width',(widthLabel[t]||'線寬')+' (m)');
 extraFields(o,field,panel);
 if(t==='box')field('depth','深度 (m)');
 if(single.includes(t))field('angle','旋轉 (°)',null,-360,360);
 if(o.style.includes('虛')||t==='road'){field('dash','實段 (m)');field('gap','間隔 (m)')}
 field('color',t==='road'?'鋪面色':'顏色');
 if(t==='road')panel.insertAdjacentHTML('beforeend','<p>總車道寬 '+(o.width*o.lanes).toFixed(2)+' m</p>');
 if(!current())return;
 if(o.p.length>1){
 const q=geometryOf(o,doc.m);
 panel.insertAdjacentHTML('beforeend','<p>長度 '+(lengthOf(closedTool(t)?[...q,q[0]]:q)/doc.m).toFixed(2)+' m</p>');
 }
 const action=(s,f)=>{const b=document.createElement('button');b.textContent=s;b.onclick=f;panel.append(b,' ')};
 action('複製',duplicate);action('刪除',remove);
 if(['road','line','curve'].includes(t))action('平行偏移',()=>{
 const d=Number(prompt('偏移公尺（負數換側）','3.25'));if(d&&Math.abs(d)<10000)duplicate(offset(o.p,d*doc.m));
 });
 if(t==='line'&&!o.radius){
  for(const first of [true,false])for(const extend of [false,true])
   action((extend?'延伸':'修剪')+(first?'起點':'終點'),()=>adjustEnd(o,first,extend));
  panel.insertAdjacentHTML('beforeend','<p>起點為第一個節點。以最近可見線段、輪廓或道路中心線為界。</p>');
 }
 if(t==='arrow')repeatPanel(o,panel);
 if(t==='arrow')action('車道置中',()=>alignArrow(o));
 if(t==='arrow')action('反轉',()=>{record();o.angle=(o.angle+180)%360;changed()});
}
function nearestLane(o){
 let best=Infinity,target,angle,result;
 for(const road of items()){
 if(road.type!=='road'||doc.hidden[4])continue;
 const p=geometryOf(road,doc.m);
 for(let lane=0;lane<road.lanes;lane++){
 const path=offset(p,(lane+.5-road.lanes/2)*road.width*doc.m);
 for(let j=1;j<path.length;j++){
 const a=path[j-1],b=path[j],q=project(o.p[0],a,b),d=dist(q,o.p[0]);
 if(d>=best||d>road.width*doc.m||dist(a,b)<1e-6)continue;
 const v=sub(b,a);
 best=d;target=q;angle=Math.atan2(v[1],v[0])*180/Math.PI+90;
 const forward=Math.cos((angle-o.angle)*Math.PI/180)>=0;
 if(!forward)angle-=180;
 result={path,j,target,angle,forward};
 }
 }
 }
 return result;
}
function alignArrow(o){
 const {target,angle}=nearestLane(o)||{};
 if(!target)return hint('請將箭頭移至道路工具生成的車道附近');
 record();o.p=[target];o.angle=+angle.toFixed(2);changed();hint('已對準最近車道，可按反轉改變方向');
}
function duplicate(p){if(!current())return;record();const o=clone(current());o.p=Array.isArray(p)?p:o.p.map(q=>add(q,[16/zoom,16/zoom]));sel=items().push(o)-1;changed()}
function remove(){if(current()){record();items().splice(sel,1);sel=-1;changed()}}
function choose(t){
 if(tool===t&&t!=='select')return;
 if(!abandon())return;
 reset();tool=t;preset=defaults(t);
 hint(({arc:'依序點起點、弧上點、終點',junction:'點選路口中心，右側設定可調整角度及臂長',select:'點選物件或拖動節點',scale:'點選已知距離的兩端',measure:'選取兩端測量距離',hand:'拖動平移畫布'})[t]||(single.includes(t)?'點一下放置，可連續放置':two.includes(t)?'點選起點與終點':'逐點描繪 · Enter 完成 · Backspace 退點'));
 refresh();
}
Object.keys(labels).forEach((t,i)=>{
 const b=document.createElement('button');b.dataset.tool=t;b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[i]+'"/></svg>'+labels[t];
 const key=({select:'V',line:'L',curve:'P',road:'R',text:'T',measure:'M',hand:'空白鍵'})[t];b.title=labels[t]+(key?' ('+key+')':'');
 b.onclick=()=>choose(t);$('tools').append(b);
});
function finish(){
 if(draft.length<minimum(tool)){
  if(draft.length)hint('還需要 '+(minimum(tool)-draft.length)+' 個點');
  return;
 }
 if(doc.hidden[layerOf[tool]]||doc.locked[layerOf[tool]])return hint('請先顯示並解鎖對應圖層');
 if(tool==='scale'||tool==='measure'){
 const d=dist(...draft);draft=[];undonePoints=[];magnet=null;draftUI();
 if(tool==='measure')hint('距離 '+(d/doc.m).toFixed(2)+' m'+(doc.cal?'':'（示意比例）'));
 else{
 const n=Number(prompt('兩點實際距離（公尺）'));if(n>0&&d/n>.0001&&d/n<100000){record();doc.m=d/n;doc.cal=true;changed();hint('比例已校正，物件尺寸按公尺重繪')}else hint('未變更比例');
 }
 overlay();return;
 }
 if(layerOf[tool]==null)return;
 if(tool==='arc'&&!arc3(draft)){draft.pop();overlay();return hint('三點不能共線，請重新點選終點')}
 if(tool==='cross'&&preset.fixed&&dist(...draft)<.4*doc.m){draft.pop();overlay();return hint('線段不足 0.4 m，請重新選擇終點')}
 if(tool==='parking'&&dist(...draft)<preset.width*doc.m){draft.pop();overlay();return hint('長度不足一格，請重新選擇終點')}
 record();items().push({...preset,p:draft});draft=[];undonePoints=[];magnet=null;changed();hint('已加入'+labels[tool]+' · 可繼續繪製或按 V 選取');
}
function local(e){const r=board.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
function position(e){
 let p=mul(sub(local(e),origin),1/zoom);magnet=null;
 if(e.shiftKey&&draft.length){
 const a=draft.at(-1),v=sub(p,a),r=Math.round(Math.atan2(v[1],v[0])*4/Math.PI)*Math.PI/4;
 return add(a,mul([Math.cos(r),Math.sin(r)],len(v)));
 }
 if(!snap||tool==='select'&&!drag||drag?.kind==='move')return p;
 let best=9/zoom;
 const test=q=>{const d=dist(q,p);if(d<best){best=d;magnet=q}};
 if(grid){let s=doc.m;while(s*zoom<18)s*=5;test(p.map(v=>Math.round(v/s)*s))}
 items().forEach((o,i)=>{if(i===sel||doc.hidden[layerOf[o.type]])return;
 o.p.forEach((q,j)=>{test(q);if(j&&o.type!=='curve'&&o.type!=='arc'&&!o.bend)test(mid(q,o.p[j-1]))})});
 draft.forEach(test);return magnet||p;
}
board.onwheel=e=>{e.preventDefault();scaleBy(Math.exp(-Math.sign(e.deltaY)*.16),local(e))};
board.onpointerdown=e=>{
 if(e.button>1)return;
 document.activeElement?.blur?.();
 board.setPointerCapture(e.pointerId);
 if(compare!==''||e.button===1||pan||tool==='hand'){drag={kind:'pan',start:local(e),origin};return}
 const p=position(e);
 if(tool!=='select'){
 if(tool==='junction'){
  const parts=junctionParts(p,doc.m,preset);
  if(parts.some(o=>doc.hidden[layerOf[o.type]]||doc.locked[layerOf[o.type]]))return hint('請先顯示並解鎖鋪面、道路、特殊標線與方向箭頭');
  record();items().push(...parts);choose('select');changed();hint('已建立路口，可逐項選取或 Ctrl+Z 整組復原');return;
 }
 const l=layerOf[tool];if(doc.locked[l]||doc.hidden[l])return hint('請先顯示並解鎖「'+layers[l]+'」圖層');
 if(draft.length&&dist(p,draft.at(-1))<.5/zoom)return;
 if(closedTool(tool)&&draft.length>=3&&dist(p,draft[0])<8/zoom)return finish();
 draft.push(p);undonePoints=[];mouse=p;
 if(single.includes(tool)||tool==='arc'&&draft.length===3||two.includes(tool)&&draft.length===2)finish();else {if(drafting())dirty();overlay()}draftUI();return;
 }
 const j=current()?.p.findIndex(q=>dist(p,q)<9/zoom)??-1;
 if(j>=0&&e.altKey){
 const o=current();if(o.p.length>(minimum(o.type))){record();o.p.splice(j,1);changed()}return;
 }
 if(j<0)sel=pickObject(p,Number(e.target.closest('[data-id]')?.dataset.id??-1));
 if(current())drag={kind:j<0?'move':'node',j,start:p,original:current().p};
 refresh();
};
board.onpointermove=e=>{
 if(drag?.kind==='pan'){origin=add(drag.origin,sub(local(e),drag.start));camera();return}
 mouse=position(e);
 $('coords').textContent='X '+(mouse[0]/doc.m).toFixed(2)+'　Y '+(mouse[1]/doc.m).toFixed(2)+' m';
 if(drag&&current()){
 const delta=sub(mouse,drag.start);
 if(!drag.moved){if(len(delta)*zoom<3)return;drag.before=snapshot();drag.moved=true}
 current().p=drag.original.map((p,j)=>drag.j<0?add(p,delta):j===drag.j?mouse:p);
 const group=$('drawing').querySelector('[data-id="'+sel+'"]');
 if(group)group.innerHTML=renderObject(current(),doc.m);
 overlay();
 }else if(tool!=='select')overlay();
};
function stopDrag(cancel=false){
 const state=drag;drag=null;magnet=null;
 if(!state?.moved){overlay();return}
 if(cancel){current().p=state.original;refresh();hint('已還原拖曳前的位置');return}
 record(state.before);changed();
}
board.onpointerup=()=>stopDrag();
board.onpointercancel=()=>stopDrag(true);
board.ondblclick=e=>{
 if(tool!=='select'){if(!two.includes(tool))finish();return}
 const o=current();if(!o||!['line','area','hatch','road','curve'].includes(o.type))return;
 const p=position(e);let best=12/zoom,at,q;
 o.p.slice(1).forEach((b,i)=>{const a=o.p[i],v=project(p,a,b),d=dist(v,p);if(d<best&&Math.min(dist(a,v),dist(b,v))>4/zoom){best=d;at=i+1;q=v}});
 if(q){record();o.p.splice(at,0,q);changed()}
};
function demo(){
 const a=fresh();a.name='示範路口 · 平面配置';a.m=20;
 const c=document.createElement('canvas');c.width=a.w;c.height=a.h;
 const g=c.getContext('2d');
 function rect(x,y,w,h,r,color){g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
 rect(0,0,1200,800,0,'#424c57');
 for(let i=0;i<4;i++){
 g.save();g.translate(i%2?1200:0,i>1?800:0);g.scale(i%2?-1:1,i>1?-1:1);
 rect(-100,-100,570,370,58,'#e1e2da');rect(-100,-100,564,364,55,'#a3afa9');
 rect(-100,-100,510,310,29,'#698d7c');
 for(let j=0;j<3;j++){
 const x=j*143-24,h=120+(j+i)%3*22;
 rect(x+6,-10,117,h+9,4,'#486c63');rect(x,-10,117,h,4,'#c7c9bd');
 rect(x+6,-10,105,h-6,2,'#929f9f');rect(x+16,35,42,30,1,'#b5beb8');
 }
 for(let j=0;j<8;j++){
 const x=j<6?32+j*70:434,y=j<6?235:44+(j-6)*100;
 for(const [dx,dy,r,col] of [[4,6,21,'#6e827c'],[0,0,20,'#39675a'],[-3,-3,16,'#52886c'],[-6,-7,10,'#70a57c']]){
 g.fillStyle=col;g.beginPath();g.arc(x+dx,y+dy,r,0,7);g.fill();
 }}
 g.restore();
 }
 a.image=c.toDataURL();
 const put=(t,p,extra={})=>a.plans[0].items.push({...defaults(t),p,...extra});
 for(let i=0;i<4;i++){
 const rot=([x,y])=>[[600+x,400+y],[600-y,400+x],[600-x,400-y],[600+y,400-x]][i];
 const end=i%2?600:400;
 put('road',[[0,145],[0,end]].map(rot));
 put('cross',[[-125,184],[125,184]].map(rot),{width:2.7});
 put('stop',[[128,229],[0,229]].map(rot));
 for(let j=0;j<2;j++)put('arrow',[rot([32.5+j*65,310])],{angle:i*90,dir:j?'直行':'直行左轉',width:3.5});
 if(i%2)put('text',[rot([94,468])],{text:'慢',angle:i*90});
 }
 return a;
}
function replace(a){
 if(!confirm('將取代目前畫布及本機草稿。請確認已另存需要的專案。'))return;
 doc=a;past=[];future=[];reset();resumeSketch();fit();changed();
}
function validate(a){
 const num=(n,max=1e8)=>Number.isFinite(n)&&Math.abs(n)<=max;
 const fail=()=>{throw Error('專案結構或數值錯誤')};
 if(!a||a.w<1||a.h<1||a.m<.00001||a.m>100000||![a.m,a.w,a.h].every(n=>num(n)&&n>0)||!num(a.light)||!num(a.alpha)||typeof a.name!=='string'||typeof a.image!=='string'||a.image&&!/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(a.image)||!Array.isArray(a.plans)||!Number.isInteger(a.index)||!a.plans[a.index]||![a.hidden,a.locked].every(Array.isArray))fail();
 const plans=a.plans.slice();
 if(a.unfinished!=null){
  const o=a.unfinished;
  if(!Object.hasOwn(layerOf,o.type)||single.includes(o.type)||!Array.isArray(o.p)||!o.p.length||
    ((two.includes(o.type)||o.type==='arc')&&o.p.length>=minimum(o.type)))fail();
  plans.push({name:'',items:[o]});
 }
 for(const plan of plans){
 if(typeof plan.name!=='string'||!Array.isArray(plan.items))fail();
 for(const o of plan.items){
 if(!Object.hasOwn(layerOf,o.type)||!Array.isArray(o.p)||(o!==a.unfinished&&o.p.length<minimum(o.type))||!o.p.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>num(n))))fail();
 if(o!==a.unfinished&&(two.includes(o.type)||single.includes(o.type)||o.type==='arc')&&o.p.length!==minimum(o.type))fail();
 for(const k of ['start','radius','fixed','tw','flip']){
  if(o[k]===undefined)o[k]=['start','radius'].includes(k)?0:false;
  if(['start','radius'].includes(k)?!num(o[k],1000)||o[k]<0:typeof o[k]!=='boolean')fail();
 }
 if(typeof o.color!=='string'||!/^#[\da-f]{6}$/i.test(o.color)||typeof o.text!=='string'||!styles.includes(o.style)||!directions.includes(o.dir)||!num(o.angle)||![o.width,o.depth,o.gap,o.dash,o.spacing,o.lanes].every(n=>num(n,1000)&&n>0)||o.lanes>16||!Number.isInteger(o.lanes))fail();
 }}
 return a;
}
async function loadFile(f){
 if(!f)return;
 try{
 if(/\.roadtw$/i.test(f.name)){
  const project=validate(JSON.parse(await f.text()));
  if(project.image){
   const check=new Image();check.src=project.image;
   try{await check.decode()}catch{throw Error('底圖損毀，已保留目前專案')}
  }
  replace(project);return;
 }
 if(!['image/png','image/jpeg','image/webp'].includes(f.type))throw Error('請選取 PNG、JPG、WebP 或 .roadtw');
 const reader=new FileReader();
 const src=await new Promise((ok,no)=>{reader.onload=()=>ok(reader.result);reader.onerror=no;reader.readAsDataURL(f)});
 const im=new Image();im.src=src;await im.decode();
 const a=fresh();a.image=src;a.w=im.naturalWidth;a.h=im.naturalHeight;a.m=a.w/60;a.name=f.name.replace(/\.[^.]+$/,'');replace(a);
 }catch(e){alert('無法開啟檔案。'+e.message)}
}
const db=new Promise(resolve=>{
 try{
 const r=indexedDB.open('roadcanvas-tw',1);
 r.onupgradeneeded=()=>r.result.createObjectStore('project');
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>resolve(null);
 }catch{resolve(null)}
});
async function autosave(){
 const store=await db,rev=revision;
 if(drag?.moved){timer=setTimeout(autosave,350);return}
 const fail=()=>$('status').textContent='請手動儲存';
 try{
 const t=store.transaction('project','readwrite');t.objectStore('project').put(projectData(),'draft');
 t.oncomplete=()=>{if(revision===rev){persisted=rev;$('status').textContent='草稿已存於本機'}};t.onabort=fail;
 }catch{fail()}
}
function download(blob,ext){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=(doc.name||'道路設計')+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function save(){download(new Blob([JSON.stringify(projectData())],{type:'application/json'}),'roadtw')}
function exportDXF(){
 let body='0\nSECTION\n2\nENTITIES\n';
 const pair=(k,v)=>k+'\n'+v+'\n';
 for(const el of $('drawing').querySelectorAll('polygon,polyline,path,rect,text')){
 const transform=$('drawing').getScreenCTM().inverse().multiply(el.getScreenCTM());
 const point=p=>{const q=new DOMPoint(p.x,p.y).matrixTransform(transform);return pair(10,q.x/doc.m)+pair(20,(doc.h-q.y)/doc.m)};
 const type=el.tagName,obj=items()[+el.closest('[data-id]').dataset.id];
 const layer=pair(8,obj.type);
 if(type==='text'){body+='0\nTEXT\n'+layer+point({x:0,y:0})+pair(40,+el.getAttribute('font-size')/doc.m)+pair(1,el.textContent)+pair(50,-obj.angle);continue}
 let pts=[];
 if(el.points)pts=Array.from(el.points);
 else if(type==='rect'){const {x,y,width:w,height:h}=el.getBBox();pts=[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]}
 else {const l=el.getTotalLength();pts=Array.from({length:100},(_,i)=>el.getPointAtLength(i*l/100))}
 body+='0\nLWPOLYLINE\n'+layer+pair(90,pts.length)+pair(70,type==='polyline'?0:1)+pair(43,Number(el.getAttribute('stroke-width'))/doc.m)+pts.map(point).join('');
 }
 download(new Blob([body+'0\nENDSEC\n0\nEOF\n']),'dxf');
}
async function output(format){
 if(draft.length&&drafting()&&!confirm('未完成的線段或輪廓不會出圖。仍要匯出已完成的物件嗎？'))return;
 if(format==='DXF')return exportDXF();
 const both=format==='比較 PNG';
 if(both&&compare==='')return hint('請先在右側選擇左側比較來源');
 if(both)format='PNG';
 const svg=document.createElementNS(board.namespaceURI,'svg');
 svg.setAttribute('viewBox','0 0 '+doc.w+' '+doc.h);svg.setAttribute('width',doc.w);svg.setAttribute('height',doc.h);
 svg.append($('art').cloneNode(true));if(!doc.image||doc.hidden[6])svg.querySelector('image').remove();
 if(both){
  const group=$('comparison').cloneNode(true),x=doc.w*$('split').value/100;
  for(const rect of group.querySelectorAll('#wipeMask,#wipeBg'))for(const [k,v] of Object.entries({x:0,y:0,width:x,height:doc.h}))rect.setAttribute(k,v);
  const line=group.querySelector('line');
  for(const [k,v] of Object.entries({x1:x,x2:x,y1:0,y2:doc.h,'stroke-width':doc.w/600}))line.setAttribute(k,v);
  svg.append(group);
 }
 for(const photo of svg.querySelectorAll('image'))photo.setAttribute('href',doc.image);
 if(format==='PDF'){document.body.append(svg);window.print();svg.remove();return}
 const source=new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml;charset=utf-8'});
 if(format==='SVG')return download(source,'svg');
 const im=new Image();im.src=URL.createObjectURL(source);
 try{
 await im.decode();const c=document.createElement('canvas'),s=Math.min(1,16000/Math.max(doc.w,doc.h),Math.sqrt(60000000/(doc.w*doc.h)));
 c.width=Math.round(doc.w*s);c.height=Math.round(doc.h*s);c.getContext('2d').drawImage(im,0,0,c.width,c.height);
 c.toBlob(b=>b?download(b,format.toLowerCase()):alert('圖面過大，請使用 SVG'),format==='PNG'?'image/png':'image/jpeg',.95);
 }finally{URL.revokeObjectURL(im.src)}
}
$('export').onchange=e=>{const f=e.target.value;e.target.value='';if(f)output(f).catch(err=>alert('匯出失敗 '+err.message))};
click('undo',()=>draft.length?editPoint(false):historyStep(past,future));click('redo',()=>undonePoints.length?editPoint(true):historyStep(future,past));
click('new',()=>replace(fresh()));click('demo',()=>replace(demo()));
click('open',()=>$('file').click());click('import',()=>$('file').click());click('save',save);
$('file').onchange=e=>{loadFile(e.target.files[0]);e.target.value=''};
window.ondragover=e=>e.preventDefault();window.ondrop=e=>{e.preventDefault();loadFile(e.dataTransfer.files[0])};
click('help',()=>$('dialog').showModal());click('scale',()=>choose('scale'));
click('plus',()=>scaleBy(1.25));click('minus',()=>scaleBy(.8));click('fit',fit);
click('grid',()=>{$('grid').classList.toggle('active',grid=!grid);overlay()});
click('snap',()=>{$('snap').classList.toggle('active',snap=!snap);magnet=null;overlay()});
$('layers').onclick=e=>{
 const d=e.target.dataset,k=d.show!=null?'hidden':'locked',l=d.show??d.lock;
 if(l==null)return;
 if(+l===layerOf[tool]&&draft.length&&!doc[k][l])return hint('請先完成或取消正在描繪的物件');
 record();doc[k][l]=!doc[k][l];
 if(current()&&layerOf[current().type]===+l)sel=-1;
 changed();
};
for(const id of ['alpha','light'])$(id).oninput=e=>{
 const value=+e.target.value;
 if(id==='alpha')$('photo').style.opacity=doc.hidden[6]?0:value/100;
 else $('photo').style.filter='brightness('+value+'%)';
};
for(const k of ['name','alpha','light'])$(k).onchange=e=>{record();doc[k]=k==='name'?e.target.value:+e.target.value;changed()};
$('plan').onchange=e=>{if(!abandon()){$('plan').value=doc.index;return}doc.index=+e.target.value;reset();changed()};
click('clone',()=>{if(!abandon())return;record();doc.index=doc.plans.push({name:'方案 '+(doc.plans.length+1),items:clone(items())})-1;reset();changed()});
click('rename',()=>{const s=prompt('方案名稱',doc.plans[doc.index].name);if(s){record();doc.plans[doc.index].name=s;changed()}});
window.onkeydown=e=>{
 if($('dialog').open||e.isComposing)return;
 if(drag){
  if(e.key==='Escape')stopDrag(true);
  if(e.ctrlKey||e.metaKey)e.preventDefault();
  return;
 }
 const k=e.key.toLowerCase();
 if((e.ctrlKey||e.metaKey)&&k==='s'){e.preventDefault();document.activeElement.blur();return save()}
 if(e.target.matches('input,select,textarea'))return;
 if(e.ctrlKey||e.metaKey){
 if(['z','y','d'].includes(k))e.preventDefault();
 if(k==='z'&&!e.shiftKey)$('undo').click();else if(k==='y'||k==='z')$('redo').click();else if(k==='d')duplicate();return;
 }
 if(k===' '){e.preventDefault();pan=true}
 if(k==='escape'){if(draft.length)cancelDraft();else choose('select')}
 if(k==='enter'){e.preventDefault();finish()}
 if(k==='backspace'){e.preventDefault();editPoint(false)}
 if(k==='delete')remove();
 const t=({v:'select',a:'select',l:'line',p:'curve',r:'road',m:'measure',t:'text'})[k];if(t)choose(t);
};
window.onkeyup=e=>{if(e.key===' ')pan=false};window.onblur=()=>{pan=false;if(drag)stopDrag(true)};
window.onbeforeunload=e=>{
 if(revision!==persisted||drag?.moved){e.preventDefault();e.returnValue=true}
};
document.onvisibilitychange=()=>{if(document.hidden&&revision!==persisted){clearTimeout(timer);autosave()}};
window.onresize=camera;
doc=demo();reset();fit();refresh();hint('示範路口 · 點選箭頭試編輯，或匯入自己的空拍圖');
db.then(store=>{
 if(!store){$('status').textContent='請手動儲存';return}
 const req=store.transaction('project').objectStore('project').get('draft');
 req.onsuccess=()=>{if(req.result&&!revision&&!draft.length&&!drag){
 try{doc=validate(req.result);reset();if(!resumeSketch())hint('已恢復本機草稿');fit();refresh()}catch{hint('草稿格式不符，請開啟專案備份')}
 }};
});
