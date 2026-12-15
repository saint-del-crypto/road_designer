const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const elements=new Map();
function element(){
 return {dataset:{},style:{},classList:{toggle(){}},clientWidth:1100,clientHeight:800,
 append(){},replaceChildren(){},insertAdjacentHTML(){},getAttribute(k){return this[k]},setAttribute(k,v){this[k]=v},
 getContext(){return new Proxy({},{get:()=>()=>{}})},toDataURL(){return 'data:image/png;base64,AAAA'},
 getBoundingClientRect(){return {left:0,top:0}},setPointerCapture(){},click(){this.onclick()}};
}
const document={getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id)},
 createElement:element,querySelectorAll(){return []}};
const context=vm.createContext({document,window:{},Option:function(){},assert,confirm:()=>true,prompt:()=>10,setTimeout(){},clearTimeout(){}});
for(const f of ['geometry.js','markings.js','app.js'])vm.runInContext(fs.readFileSync(__dirname+'/../'+f,'utf8'),context,{filename:f});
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
 if(type==='area')tap(400,420);
 finish();
}
assert.equal(items().length,11);
$('clone').click();choose('text');preset.text='<script>';tap(310,200);
assert.equal(doc.plans[0].items.length,11);
assert.ok($('drawing').innerHTML.includes('&lt;script&gt;'));
assert.ok(!$('drawing').innerHTML.includes('NaN'));
const saved=JSON.stringify(doc);assert.equal(JSON.stringify(validate(JSON.parse(saved))),saved);
assert.throws(()=>validate({...doc,image:'https://example.org'}));
for(const dir of directions)assert.match(renderObject({...defaults('arrow'),p:[[2,3]],dir},10),/<path/);
`,context);
console.log('Geometry and editor state tests passed');
