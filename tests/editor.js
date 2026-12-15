const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const elements=new Map();
function element(){
 return {dataset:{},style:{},classList:{toggle(){}},clientWidth:1100,clientHeight:800,
 querySelector:element,append(){},replaceChildren(){},insertAdjacentHTML(){},getAttribute(k){return this[k]},setAttribute(k,v){this[k]=v},
 getContext(){return new Proxy({},{get:()=>()=>{}})},toDataURL(){return 'data:image/png;base64,AAAA'},
 getBoundingClientRect(){return {left:0,top:0}},setPointerCapture(){},click(){this.onclick()}};
}
const document={getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id)},
 createElement:element,querySelectorAll(){return []}};
const context=vm.createContext({document,window:{},Option:function(){},assert,confirm:()=>true,prompt:()=>10,setTimeout(){},clearTimeout(){}});
for(const f of ['geometry.js','markings.js','advanced.js','app.js'])vm.runInContext(fs.readFileSync(__dirname+'/../'+f,'utf8'),context,{filename:f});
vm.runInContext(`
assert.equal(items().length,22);
const example=items().find(o=>o.type==="arrow");example.p[0][0]+=8;alignArrow(example);assert.equal(example.p[0][0],632.5);
assert.ok($('drawing').innerHTML.includes('polyline'));
assert.deepEqual(offset([[0,0],[10,0],[10,15]],2).map(p=>p.map(Math.round)),[[0,2],[8,2],[8,15]]);
assert.deepEqual(project([2,4],[0,0],[4,0]),[2,0]);
assert.equal(lengthOf([[0,0],[3,4]]),5);
assert.equal(smooth([[0,0],[3,4],[9,1]]).length,49);
validate(demo());
replace(fresh());
function tap(x,y){board.onpointerdown({clientX:x,clientY:y,button:0,target:{closest:()=>null}});board.onpointerup()}
choose('scale');tap(100,200);tap(300,200);assert.ok(Math.abs(doc.m*zoom-20)<1e-6);
choose('road');tap(100,200);tap(300,200);tap(400,250);finish();
assert.equal(items().length,1);
choose('select');sel=0;duplicate();assert.equal(items().length,2);
$('undo').click();assert.equal(items().length,1);$('redo').click();assert.equal(items().length,2);
for(const type of Object.keys(layerOf)){
 choose(type);tap(120,300);
 if(!single.includes(type))tap(340,400);
 if(closedTool(type)||type==='arc')tap(400,420);
 finish();
}
assert.equal(items().length,16);
$('clone').click();choose('text');preset.text='<script>';tap(310,200);
assert.equal(doc.plans[0].items.length,16);
assert.ok($('drawing').innerHTML.includes('&lt;script&gt;'));
assert.ok(!$('drawing').innerHTML.includes('NaN'));
const saved=JSON.stringify(doc);assert.equal(JSON.stringify(validate(JSON.parse(saved))),saved);
assert.throws(()=>validate({...doc,image:'https://example.org'}));
for(const dir of directions)assert.match(renderObject({...defaults('arrow'),p:[[2,3]],dir},10),/<path/);
`,context);
console.log('Geometry and editor state tests passed');
vm.runInContext(`
const arc=arc3([[1,0],[0,1],[-1,0]]);
assert.equal(arc.radius,1);assert.equal(arc.angle,Math.PI);
assert.equal(arc3([[0,0],[1,1],[2,2]]),null);
assert.ok(arc3([[1,0],[-1,0],[0,1]]).angle < -Math.PI);
const corner=fillet([[0,0],[10,0],[10,10]],2);
assert.ok(dist(corner[1],[8,0])<1e-8);
assert.ok(dist(corner.at(-2),[10,2])<1e-8);
assert.equal(fillet([[0,0],[10,0],[10,10]],11),null);
const lines=[[[6,-2],[6,2]],[[14,-2],[14,2]]];
assert.deepEqual(endHit([0,0],[10,0],lines,false),[6,0]);
assert.deepEqual(endHit([0,0],[10,0],lines,true),[14,0]);
assert.equal(hatch([[0,0],[10,0],[10,5],[0,5]],1,0).length,5);
const stripes=renderObject({...defaults('cross'),p:[[0,0],[40,0]],spacing:.4},10);
assert.equal(stripes.match(/<polygon/g).length,5);
const old=fresh();old.plans[0].items.push({...defaults('cross'),p:[[0,0],[40,0]]});
delete old.plans[0].items[0].fixed;assert.equal(validate(old).plans[0].items[0].fixed,false);
replace(fresh());choose('junction');tap(500,380);assert.equal(items().length,21);
$('undo').click();assert.equal(items().length,0);
choose('junction');preset.three=true;tap(500,380);assert.equal(items().length,16);
validate(doc);
`,context);
console.log('Advanced geometry and intersection tests passed');
vm.runInContext(`
replace(fresh());doc.m=1;
items().push({...defaults('road'),lanes:1,p:[[0,0],[40,0],[40,50]]});
const seed={...defaults('arrow'),p:[[10,0]],angle:90};
const batch=repeatedArrows(seed,20,6);
assert.equal(batch.length,4);assert.deepEqual(batch[0].p[0],[30,0]);assert.deepEqual(batch[1].p[0],[40,10]);
assert.equal(batch[1].angle,180);
assert.equal(repeatedArrows({...seed,angle:-90},5,6).length,2);
`,context);
vm.runInContext(`
replace(fresh());choose('line');tap(200,200);tap(400,300);finish();
tap(200,500);tap(400,600);
$('undo').click();
assert.equal(items().length,1);assert.equal(draft.length,1);
$('redo').click();assert.equal(draft.length,2);
$('layers').onclick({target:{dataset:{show:'6'}}});
assert.equal(tool,'line');assert.equal(draft.length,2);
const backup=validate(JSON.parse(JSON.stringify(projectData())));
replace(backup);
assert.equal(draft.length,2);assert.equal(tool,'line');
$('finish').click();assert.equal(items().length,2);
assert.equal(projectData().unfinished,undefined);
board.clientHeight=120;fit();assert.ok(zoom>0);
`,context);
console.log('Sketch recovery and resize tests passed');
vm.runInContext(`
replace(fresh());zoom=.1;
items().push({...defaults('line'),p:[[100,100],[200,100]]});
assert.equal(pickObject([150,150],-1),0);
assert.equal(pickObject([150,180],-1),-1);
doc.locked[3]=true;assert.equal(pickObject([150,100],-1),-1);
doc.locked[3]=false;sel=0;
const orig=current().p,initialHistory=past.length;
drag={kind:'node',original:orig,moved:true,before:snapshot()};
current().p=[[150,130],[200,100]];stopDrag(true);
assert.deepEqual(current().p,orig);assert.equal(past.length,initialHistory);
assert.throws(()=>validate({...doc,unfinished:{...defaults('arc'),p:[[0,1],[1,0],[3,3]]}}));
`,context);
console.log('Selection and drag cancellation tests passed');
