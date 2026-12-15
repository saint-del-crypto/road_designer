const labels={select:'選取',line:'標線',curve:'曲線',area:'輪廓',road:'道路',arrow:'箭頭',cross:'行穿線',stop:'停止線',box:'待轉區',text:'文字',measure:'測量',hand:'平移'};
const icons=['M5 3L20 13L13 14L10 21Z','M3 20L21 4M3 13L13 4','M3 20C3 2 21 22 21 4M2 18H5V21H2ZM19 3H22V6H19Z','M3 8L14 3L21 12L16 21L4 18Z','M3 21L8 3M21 21L16 3M12 4V7M12 11V14M12 18V21','M12 21V3M6 9L12 3L18 9M12 15L20 7M15 7H20V12','M4 5V19M9 5V19M14 5V19M19 5V19','M3 9H21V15H3Z','M3 4H21V20H3ZM7 15L16 8M10 8H16V13','M5 8V4H19V8M12 4V20M8 20H16','M2 15L15 2L22 9L9 22ZM6 11L9 14M10 7L13 10','M2 12H22M12 2V22M5 9L2 12L5 15M19 9L22 12L19 15M9 5L12 2L15 5M9 19L12 22L15 19'];
const directions=['直行','左轉','右轉','直行左轉','直行右轉','左右轉','直行左右轉','迴轉'];
const styles=['實線','虛線','雙實線','雙黃線','黃虛線','紅線','黃線'];
const layers=['文字','方向箭頭','特殊標線','車道標線','道路','鋪面','底圖'];
const layerOf={text:0,arrow:1,box:2,cross:2,stop:2,line:3,curve:3,road:4,area:5};
const escapeXML=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function defaults(type){
 return {type,p:[],radius:0,start:0,flip:false,three:false,fixed:true,tw:true,color:({junction:'#424c57',taper:'#424c57',island:'#98b49a',road:'#424c57',area:'#65737d',box:'#ffffff'})[type]||'#ffffff',
 width:({taper:3.25,junction:3.25,hatch:.2,parking:2.5,island:1.8,road:3.25,cross:3,arrow:4,stop:.4,text:1.8,box:3})[type]||.15,
 angle:type==='hatch'?45:0,style:'實線',dir:'直行',text:'慢',lanes:4,dash:3,gap:4,spacing:type==='hatch'?.3:.5,depth:type==='junction'?20:type==='parking'?5:2,divide:true,bend:false};
}
function marking(o,m){
 const {p,type,color,angle}=o,w=o.width*m,[x,y]=p[0];
 const local=body=>'<g transform="translate('+x+' '+y+') rotate('+angle+')" fill="'+color+'">'+body+'</g>';
 if(type==='text')return local('<text text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-weight="bold" font-size="'+w+'">'+escapeXML(o.text)+'</text>');
 if(type==='box')return local('<rect x="'+(-w/2)+'" y="'+(-o.depth*m/2)+'" width="'+w+'" height="'+o.depth*m+'" stroke="'+color+'" stroke-width="'+(.15*m)+'" fill="none" pointer-events="all"/><text font-family="sans-serif" font-weight="bold" font-size="'+Math.min(w/4,o.depth*m/2)+'" text-anchor="middle" dominant-baseline="central">待轉</text>');
 if(type==='arrow'){
 let d='M-4 50V-6H4V50Z';
 if(o.dir.includes('直行'))d+='M-4 0V-23H-14L0-50L14-23H4V0Z';
 if(o.dir.includes('左'))d+='M4 22L-21-9L-13-14L-40-22L-35 6L-28-2L-4 32Z';
 if(o.dir.includes('右'))d+='M-4 22L21-9L13-14L40-22L35 6L28-2L4 32Z';
 if(o.dir==='迴轉')d='M12 50V-24A14 14 0 0 0-16-24V-10H-6L-20 14L-34-10H-24V-24A22 22 0 0 1 20-24V50Z';
 return local('<g transform="scale('+w/100+')">'+d.split('M').filter(Boolean).map(s=>'<path d="M'+s+'"/>').join('')+'</g>');
 }
 if(type==='cross'){
 const v=sub(p[1],p[0]),l=len(v),n=Math.min(1500,Math.max(1,Math.round(l/(m*o.spacing)))),step=l/n;
 return '<g fill="'+color+'" transform="translate('+x+' '+y+') rotate('+Math.atan2(v[1],v[0])*180/Math.PI+')">'+Array.from({length:n},(_,i)=>'<rect x="'+((i+.22)*step)+'" y="'+(-w/2)+'" width="'+step*.56+'" height="'+w+'"/>').join('')+'</g>';
 }
}
function renderObject(o,m){
 const {type,color,style}=o,w=o.width*m;
 const p=geometryOf(o,m);
 const stroke=(q,c,width,dash='')=>'<polyline fill="none" points="'+q.join(' ')+'" stroke="'+c+'" stroke-width="'+width+'" stroke-linejoin="round" '+(dash?'stroke-dasharray="'+dash+'"':'')+'/>';
 if(['island','taper','parking','hatch'].includes(type)||type==='cross'&&o.fixed)return special(o,m,stroke);
 if(type==='area')return '<polygon points="'+p.join(' ')+'" fill="'+color+'"/>';
 if(type==='road'){
 let s=stroke(p,color,w*o.lanes);
 for(let i=0;i<=o.lanes;i++){
 const d=(i-o.lanes/2)*w,edge=!i||i===o.lanes;
 if(!d&&o.divide)for(const side of [-1,1])s+=stroke(offset(p,side*(o.tw?.10:.14)*m),'#ffc94f',(o.tw?.10:.12)*m);
 else s+=stroke(offset(p,d),'#fafafa',.13*m,edge?'':m*o.dash+' '+m*o.gap);
 }
 return s;
 }
 if(['line','curve','arc','stop'].includes(type)){
 if(style.includes('雙'))return [-1,1].map(i=>stroke(offset(p,i*w),color,w)).join('');
 return stroke(p,color,w,style.includes('虛')?m*o.dash+' '+m*o.gap:'');
 }
 return marking(o,m);
}
