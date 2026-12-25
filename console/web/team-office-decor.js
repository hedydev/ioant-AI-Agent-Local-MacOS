import {assistantOfficeSpots3D,createAssistantWander} from './team-office-leisure.js';
import {paintOfficeHealthBoard} from './team-office-health.js';
// Small original office graphics; no image network requests.
function poster(T,kind,textures){
 const sheet=document.createElement('canvas');sheet.width=192;sheet.height=142;
 const q=sheet.getContext('2d'),colors=['#d8c6a8','#bacab5','#a9bbcd'];
 q.fillStyle=colors[kind];q.fillRect(0,0,192,142);q.lineWidth=3;q.strokeStyle='#334c4b';q.strokeRect(9,9,174,124);
 q.fillStyle=kind===1?'#627460':'#9a6349';
 q.beginPath();q.moveTo(52,104);q.lineTo(56,40);q.lineTo(79,56);q.quadraticCurveTo(96,44,113,56);q.lineTo(137,40);q.lineTo(141,103);q.quadraticCurveTo(97,128,52,104);q.fill();
 q.fillStyle='#f4e9da';q.beginPath();q.ellipse(96,90,30,21,0,0,Math.PI*2);q.fill();
 q.fillStyle='#2b3540';for(const x of [79,113]){q.beginPath();q.arc(x,76,4,0,Math.PI*2);q.fill();}
 q.beginPath();q.moveTo(92,88);q.lineTo(101,88);q.lineTo(96,94);q.fill();
 q.strokeStyle='#2d3b3e';q.lineWidth=2;for(const x of [59,133])for(const y of [87,94]){q.beginPath();q.moveTo(x-10,y-2);q.lineTo(x+10,y+2);q.stroke();}
 const t=new T.CanvasTexture(sheet);t.colorSpace=T.SRGBColorSpace;textures.add(t);return t;
}
export function decorateOfficeRoom(T,{scene,walls,L,c,box,textures}){
 const {w,depth:d,lounge:l}=L,geo=new T.PlaneGeometry(1,1),materials=[];
 for(const [i,z,y] of [[0,-d*.23,1.68],[1,d*.13,1.34],[2,d*.29,1.55]]){
  const size=i===0?1.06:.74;
  const frame=box(walls.left,.069,size*.78,size*1.05,-w/2+.11,y,z,i===0?'#725747':'#445750');
  const mat=new T.MeshBasicMaterial({map:poster(T,i,textures),toneMapped:false});materials.push(mat);
  const print=new T.Mesh(geo,mat);print.position.set(frame.position.x+.038,y,z);print.rotation.y=Math.PI/2;print.scale.set(size,size*.74,1);walls.left.add(print);
 }
 for(let x=-w/2+1.25,i=0;x<w/2-2.55;x+=2.14,i++){
  if(Math.abs(x-L.meeting.x)<2.15)continue;
  const z=-d/2+.41,y=.98;
  box(walls.rear,.63,.15,.28,x,y,z,'#a66e58');
  box(walls.rear,.60,.025,.25,x,y+.077,z,'#5b4a3a');
  for(const [k,dx,h] of [[0,-.20,.20],[1,0,.27],[2,.20,.18]]){
   box(walls.rear,.026,h,.026,x+dx,y+.06+h*.5,z,'#486e4d');
   const color=['#6c965e','#8bab6e','#51865e'][(i+k)%3];
   const leaf=box(walls.rear,.15,.048,.075,x+dx+.03,y+.105+h*.55,z,color);leaf.rotation.z=k===1?.55:-.44;
   if((k+i)%2===0)box(walls.rear,.095,.07,.085,x+dx,y+.088+h,z,i%2?'#deb36b':'#e1958f',true);
  }
 }
 const sx=l.x+1.70,sz=l.z-.72;
 const stereo=box(scene,.52,.68,.34,sx,.35,sz,'#3c4b57');
 stereo.userData.officeStereo=true;
 for(const [y,size] of [[.46,.21],[.22,.29]]){box(scene,size,size,.021,sx,y,sz+.18,'#18232e');box(scene,size*.4,size*.4,.02,sx,y,sz+.195,'#6b8790');}
 box(scene,.045,.025,.028,sx+.18,.60,sz+.18,'#edc077',true);
 const sheet=document.createElement('canvas');sheet.width=840;sheet.height=450;
 const paint=sheet.getContext('2d'),screen=new T.CanvasTexture(sheet);screen.colorSpace=T.SRGBColorSpace;textures.add(screen);
 const mat=new T.MeshBasicMaterial({map:screen,toneMapped:false});materials.push(mat);
 const healthBoard=new T.Mesh(geo,mat);
 // Mounted against solid wall behind meeting area; not in or behind windows.
 box(walls.rear,2.5,1.36,.09,L.meeting.x,1.70,-d/2+.14,'#725747');
 healthBoard.position.set(L.meeting.x,1.70,-d/2+.205);healthBoard.scale.set(2.40,1.29,1);
 healthBoard.userData.officeHealth=true;walls.rear.add(healthBoard);
 let healthSignature='';
 return {stereo,healthBoard,updateHealth(rows,now,fixed){
  const key=JSON.stringify([rows.map(r=>[r.name,r.status,r.tone]),fixed?0:Math.floor(now/180)]);
  if(healthSignature===key)return;
  healthSignature=key;paintOfficeHealthBoard(paint,0,0,840,450,rows,now,fixed);screen.needsUpdate=true;
 },dispose(){geo.dispose();for(const m of materials)m.dispose();}};
}
export function createOfficeMoodMaps(T,textures){
 return Object.fromEntries([['happy','😊'],['sing','🎵']].map(([key,glyph])=>{
  const cn=document.createElement('canvas');cn.width=64;cn.height=64;
  const q=cn.getContext('2d');q.fillStyle='rgba(9,15,24,.78)';q.beginPath();q.roundRect(4,4,56,56,16);q.fill();
  q.font='33px system-ui, sans-serif';q.textAlign='center';q.textBaseline='middle';q.fillStyle='#fff';q.fillText(glyph,32,33);
  const tex=new T.CanvasTexture(cn);tex.colorSpace=T.SRGBColorSpace;textures.add(tex);return [key,tex];
 }));
}

// Procedural office frog inspired by the owner's lime avatar; no exported private avatar asset.
const lime='#b8eb56',dark='#17221c',white='#eff4dc';
const tones={working:'#83e5ba',waiting:'#f0bf69',queued:'#f0bf69',idle:'#a5c8a0',paused:'#a6afbe',reported:'#a6afbe',unknown:'#8795a5',step_succeeded:'#83e5ba',step_failed:'#ef9697'};
export function assistantMotion(state,now,fixed=false){
 const t=Math.max(0,Number(now)||0),working=state==='working',waiting=state==='waiting'||state==='queued',idle=state==='idle';
 const wave=fixed?0:working?Math.sin(t/185)*.045:waiting?Math.sin(t/600)*.025:idle?Math.max(0,Math.sin(t/1800))**8*.075:0;
 return {scaleX:1-wave*.75,scaleY:1+wave,hop:fixed?0:idle?wave*1.4:working?Math.abs(wave)*.60:0,tone:tones[state]??tones.unknown,animated:!fixed&&(working||waiting||idle)};
}
export function officeAssistantHit(l,pose=null){const x=pose?.x??l.w/2,z=pose?.z??l.height-173;return {x:x-32,y:z-30,w:64,h:60,assistant:true};}
export function paintOfficeAssistant(c,l,state,now=0,fixed=false,pose=null){
 const h=officeAssistantHit(l,pose),x=h.x+h.w/2,y=h.y+24,m=assistantMotion(state,now,fixed),walking=Boolean(pose?.moving&&!fixed);
 const phase=pose?.phase??0,stride=walking?Math.sin(phase)*2.7:0,hop=walking?Math.abs(Math.sin(phase))*3:m.hop*16;
 c.save();c.globalAlpha=.75;c.fillStyle='#263e3e';c.beginPath();c.ellipse(x,y+22,15,4,0,0,Math.PI*2);c.fill();c.globalAlpha=1;
 c.translate(x,y-hop);c.scale(m.scaleX,m.scaleY);
 const oval=(a,b,rx,ry,color)=>{c.fillStyle=color;c.beginPath();c.ellipse(a,b,rx,ry,0,0,Math.PI*2);c.fill();};
 const raised=pose?.behavior==='stretch'&&!fixed?4:0;
 // 38px standing height, comparable to office employee sprite; four limbs and smaller head.
 for(const side of [-1,1]){oval(side*5,16+side*stride,4,6,'#79b842');oval(side*6,21+side*stride,5,2.7,'#8dcc48');oval(side*10,7+side*stride-raised,3,7,'#8acb45');oval(side*11,13+side*stride-raised,3.3,2.7,lime);}
 oval(0,10,9,10,lime);oval(0,11,6.2,6.6,'#e0f5a0');oval(0,-4,12,9,lime);
 for(const side of [-1,1]){oval(side*7,-10,5.2,5.4,lime);oval(side*7,-10,3.8,4.2,white);oval(side*7,-10,2.8,3.1,'#101714');}
 c.fillStyle=dark;c.beginPath();c.moveTo(0,4);c.lineTo(-6,1);c.lineTo(-6,7);c.closePath();c.moveTo(0,4);c.lineTo(6,1);c.lineTo(6,7);c.closePath();c.fill();oval(0,4,1.8,1.8,dark);if(pose?.behavior==='work'){c.fillStyle=dark;c.fillRect(5,8,9,12);c.fillStyle='#8ce8bb';c.fillRect(6,10,7,6);}c.restore();
 c.save();c.font='600 10px system-ui';c.textBaseline='middle';c.textAlign='center';c.fillStyle='#10232e';c.fillRect(x-32,h.y+46,64,14);c.fillStyle='#f7f9f4';c.fillText('小跳蛙',x,h.y+53);c.fillStyle=m.tone;c.beginPath();c.arc(x+19,h.y+10,3,0,Math.PI*2);c.fill();c.restore();return h;
}
export function buildOfficeAssistant(T,scene,L,roleBadge){
 const spots=assistantOfficeSpots3D(L),director=createAssistantWander(),root=new T.Group(),body=new T.Group();root.position.set(spots.home.x,.04,spots.home.z);scene.add(root);root.add(body);
 const sphere=new T.SphereGeometry(1,16,12),bowGeo=new T.ConeGeometry(.075,.15,3),shadowGeo=new T.CircleGeometry(.22,20),markerGeo=new T.BoxGeometry(.72,1.03,.56),tabletGeo=new T.BoxGeometry(.13,.15,.025);
 const materials=[new T.MeshStandardMaterial({color:lime,roughness:.88}),new T.MeshStandardMaterial({color:white,roughness:.84}),new T.MeshStandardMaterial({color:dark,roughness:.65}),new T.MeshStandardMaterial({color:'#ddf6a4',roughness:.92}),new T.MeshStandardMaterial({color:'#83c744',roughness:.90}),new T.MeshBasicMaterial({color:tones.unknown}),new T.MeshBasicMaterial({visible:false}),new T.MeshBasicMaterial({color:'#19352c',opacity:.23,transparent:true,depthWrite:false})];
 const [green,eyes,black,belly,limb,indicator,invisible,shadowMat]=materials;
 function ball(parent,x,y,z,sx,sy,sz,mat){const q=new T.Mesh(sphere,mat);q.position.set(x,y,z);q.scale.set(sx,sy,sz);parent.add(q);return q;}
 const shadow=new T.Mesh(shadowGeo,shadowMat);shadow.rotation.x=-Math.PI/2;shadow.scale.set(1.22,.75,1);shadow.position.set(spots.home.x,.074,spots.home.z);scene.add(shadow);
 // Standing height about .93 world units, the same as the employee robot recipe.
 ball(body,0,.42,0,.145,.212,.116,green);ball(body,0,.42,.082,.105,.152,.065,belly);ball(body,0,.70,0,.218,.154,.143,green);
 const arms=[],legs=[];
 for(const side of [-1,1]){
  ball(body,side*.117,.845,.014,.102,.095,.094,green);ball(body,side*.117,.849,.087,.071,.077,.046,eyes);ball(body,side*.117,.849,.126,.051,.056,.027,black);
  const bow=new T.Mesh(bowGeo,black);bow.position.set(side*.068,.565,.13);bow.rotation.z=side*Math.PI/2;bow.scale.set(.85,1,.50);body.add(bow);
  const arm=new T.Group();arm.position.set(side*.143,.52,0);body.add(arm);ball(arm,side*.046,-.072,.012,.043,.104,.047,limb);ball(arm,side*.064,-.164,.013,.052,.043,.051,green);arms.push(arm);
  const leg=new T.Group();leg.position.set(side*.081,.242,0);body.add(leg);ball(leg,side*.014,-.084,0,.064,.102,.063,limb);ball(leg,side*.026,-.18,.034,.078,.042,.092,green);legs.push(leg);
 }
 ball(body,0,.565,.154,.036,.036,.031,black);const tablet=new T.Mesh(tabletGeo,black);tablet.position.set(.115,.405,.175);tablet.rotation.z=-.12;tablet.visible=false;body.add(tablet);
 const light=ball(root,.29,.89,0,.037,.037,.037,indicator);
 const label=roleBadge(root,'小跳蛙 · CEO 助理',0,1.12,0,'#b8eb56');label.scale.set(1.30,.28,1);
 const marker=new T.Mesh(markerGeo,invisible);marker.position.y=.54;marker.userData.officeAssistant=true;root.add(marker);
 return {marker,root,update(state,now,fixed,heading,neighbors=[]){const pose=director.sample({state,now,spots,fixed,neighbors}),m=assistantMotion(state,now,fixed),stride=pose.moving?Math.sin(pose.phase):0,hop=pose.moving?Math.abs(Math.sin(pose.phase))*.055:m.hop*.35;root.position.x=shadow.position.x=pose.x;root.position.z=shadow.position.z=pose.z;root.rotation.y=pose.moving?pose.heading:pose.behavior==='observe'?-Math.PI/2:heading;const rest=pose.behavior==='rest'&&!fixed;body.scale.set(m.scaleX,m.scaleY*(rest?.92:1),m.scaleX);body.position.y=hop;tablet.visible=pose.behavior==='work'&&pose.atHome;for(let i=0;i<2;i++){legs[i].rotation.x=(i?1:-1)*stride*.40;arms[i].rotation.x=pose.moving?(i?-1:1)*stride*.44:pose.behavior==='work'&&!fixed?-.42+Math.sin(now/220+i)*.12:pose.behavior==='stretch'&&!fixed?-.95:rest?-.16:0;}indicator.color.set(m.tone);return {animated:!fixed&&state!=='paused',...pose};},dispose(){for(const g of [sphere,bowGeo,shadowGeo,markerGeo,tabletGeo])g.dispose();for(const m of materials)m.dispose();}};
}
