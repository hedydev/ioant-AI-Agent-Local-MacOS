import {assistantOfficeSpots2D,assistantOfficeSpots3D,createAssistantWander} from './team-office-leisure.js';
import {buildKeyboardTypingRig,keyboardTap} from './team-office-voxel-kit.js';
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
const lime='#a6d95f',dark='#242a34',white='#dbffb6',shellGreen='#82b75c',trimGreen='#4b6954';
const tones={working:'#83e5ba',waiting:'#f0bf69',queued:'#f0bf69',idle:'#a5c8a0',paused:'#a6afbe',reported:'#a6afbe',unknown:'#8795a5',step_succeeded:'#83e5ba',step_failed:'#ef9697'};
export function assistantMotion(state,now,fixed=false){
 const t=Math.max(0,Number(now)||0),working=state==='working',waiting=state==='waiting'||state==='queued',idle=state==='idle';
 const wave=fixed?0:working?Math.sin(t/185)*.045:waiting?Math.sin(t/600)*.025:idle?Math.max(0,Math.sin(t/1800))**8*.075:0;
 return {scaleX:1-wave*.75,scaleY:1+wave,hop:fixed?0:idle?wave*1.4:working?Math.abs(wave)*.60:0,tone:tones[state]??tones.unknown,animated:!fixed&&(working||waiting||idle)};
}
// A short sip during a cosmetic coffee visit. Never reported as real work.
export function assistantCoffeeSip(pose,now=0,fixed=false){
 if(fixed||pose?.moving||pose?.behavior!=='coffee')return {visible:false,lift:0};
 const phase=((Math.max(0,Number(now)||0)%2800)/2800),lift=Math.max(0,Math.sin(phase*Math.PI))**2;
 return {visible:true,lift};
}
export function assistantDeskHit(l){
 const spot=assistantOfficeSpots2D(l).desk,w=Math.min(116,2*(l.w-l.pad-spot.x),2*(spot.x-l.pad));
 return {x:spot.x-w/2,y:spot.z-15,w,h:42,assistant:true,assistantDesk:true};
}
// An original stylized keepsake: a generic smiling CEO and the lime robot.
// No camera image, external asset, or real person's likeness is used.
export function paintAssistantPortrait(c,x,y,w,h){
 c.save();c.translate(x,y);c.scale(w/384,h/256);
 const rect=(a,b,ww,hh,color)=>{c.fillStyle=color;c.fillRect(a,b,ww,hh);};
 const circle=(a,b,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(a,b,r,0,Math.PI*2);c.fill();};
 rect(0,0,384,256,'#a87c54');rect(9,9,366,238,'#e5d2aa');rect(17,17,350,222,'#b7d3c9');
 circle(300,52,24,'#f7e5ae');
 rect(17,185,350,54,'#93b7aa');
 // Smiling CEO's simple face and blue jacket.
 rect(45,177,154,62,'#466580');circle(121,119,65,'#f1c36f');
 circle(101,107,6,'#354452');circle(141,107,6,'#354452');
 c.strokeStyle='#354452';c.lineWidth=7;c.lineCap='round';c.beginPath();c.arc(121,121,24,.2,Math.PI-.2);c.stroke();
 // Familiar frog robot visor and green brow pods.
 rect(208,180,123,59,'#78a95c');rect(222,186,95,36,'#d5edb6');
 rect(200,70,134,115,'#476958');rect(205,76,124,101,'#a6d95f');
 rect(207,53,37,29,'#82b75c');rect(290,53,37,29,'#82b75c');
 rect(215,91,104,66,'#242a34');rect(231,108,19,15,'#dbffb6');rect(283,108,19,15,'#dbffb6');
 rect(254,138,26,5,'#a6d95f');rect(249,132,5,6,'#a6d95f');rect(280,132,5,6,'#a6d95f');
 c.restore();
}
// Cut boards on the original global X grid; shade repeats exactly as in the main floor.
export function assistantFloorPlanks(L,r){
 const left=r.x-r.w/2+.05,right=r.x+r.w/2-.05,origin=-L.w/2+.16,boards=[];
 for(let i=Math.floor((left-origin-.18)/.38);origin+i*.38-.18<right;i++){
  const center=origin+i*.38,lo=Math.max(left,center-.359/2),hi=Math.min(right,center+.359/2);
  if(hi>lo)boards.push({x:(lo+hi)/2-r.x,w:hi-lo,index:i});
 }
 return boards;
}
export function paintOfficeAssistantRoom(c,l,theme='dark',name='CEO 助理'){
 const {room:r,home}=assistantOfficeSpots2D(l),day=theme==='light',center=r.x+r.w/2;
 const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),w,h);};
 // Use the existing scene's continuous tiled floor, not a separate green fill.
 const wall=day?'#95aaa7':'#5b6c87';
 c.save();
 // Cutaway wall with a doorway facing the adjacent office; no floating overlay.
 rect(r.x,r.y,(r.w-48)/2,5,wall);rect(center+24,r.y,(r.w-48)/2,5,wall);
 rect(r.x,r.y,5,r.h,wall);rect(r.x+r.w-5,r.y,5,r.h,wall);rect(r.x,r.y+r.h-5,r.w,5,wall);
 c.textAlign='center';c.textBaseline='top';c.font='700 13px system-ui';c.fillStyle=day?'#193328':'#e8f0ff';c.fillText(name+'办公室',center,r.y+10,r.w-12);
 paintAssistantPortrait(c,r.x+8,r.y+26,Math.min(66,r.w*.28),Math.min(44,r.w*.28*2/3));
 // Low shelf and plant clarify this is a room, not an empty corridor.
 if(r.w>=210){rect(r.x+12,r.y+112,26,35,'#806d51');rect(r.x+14,r.y+113,22,3,'#bd9c71');for(let i=0;i<3;i++)rect(r.x+16+i*6,r.y+121,4,13,i%2?'#a8c493':'#d3c4a5');rect(r.x+r.w-29,r.y+117,15,12,'#99745c');rect(r.x+r.w-24,r.y+102,5,17,'#587951');rect(r.x+r.w-30,r.y+103,16,8,'#9aca78');}
 // Seat and backrest are centred behind the desk, on their own floor tile.
 rect(home.x-18,home.z-4,36,30,day?'#778d75':'#26372e');rect(home.x-15,home.z-2,30,23,'#85ac74');
 rect(home.x-18,home.z+21,36,7,wall);rect(home.x-12,home.z+28,4,5,wall);rect(home.x+8,home.z+28,4,5,wall);
 c.restore();
}
export function paintOfficeAssistantDesk(c,l,theme='dark',seated=false){
 const h=assistantDeskHit(l),x=Math.round(h.x),y=Math.round(h.y),w=Math.round(h.w),cx=Math.round(x+w/2),day=theme==='light';
 const rect=(a,b,ww,hh,color)=>{c.fillStyle=color;c.fillRect(Math.round(a),Math.round(b),ww,hh);};
 c.save();
 rect(x,y,w,42,day?'#d1dfcb':'#253548');
 rect(x+2,y+2,w-4,38,day?'#edf3e5':'#30485a');
 rect(cx-34,y+20,68,15,'#6c5546');rect(cx-36,y+18,72,5,'#bb9267');
 rect(cx-33,y+34,4,6,'#435548');rect(cx+29,y+34,4,6,'#435548');
 rect(cx-15,y+7,30,12,dark);rect(cx-13,y+9,26,8,seated?'#90d9a5':'#10151e');
 rect(cx-5,y+19,10,2,trimGreen);rect(cx-11,y+24,22,4,dark);
 rect(cx-32,y+25,64,2,lime);
 // The room sign identifies the dedicated workstation without overlapping the actor.
 c.restore();return h;
}
export function officeAssistantHit(l,pose=null){const home=assistantOfficeSpots2D(l).home,x=pose?.x??home.x,z=pose?.z??home.z;return {x:x-32,y:z-30,w:64,h:60,assistant:true};}
export function paintOfficeAssistant(c,l,state,now=0,fixed=false,pose=null,name='CEO 助理'){
 const h=officeAssistantHit(l,pose),x=h.x+h.w/2,y=h.y+22,m=assistantMotion(state,now,fixed),walking=Boolean(pose?.moving&&!fixed);
 const seated=Boolean(pose?.atHome&&!pose?.moving),stride=walking?(Math.sin(pose.phase)>0?2:-2):0,hop=seated?-4:walking?Math.abs(Math.sin(pose.phase))*2:m.hop*11,sip=assistantCoffeeSip(pose,now,fixed);
 c.save();c.fillStyle='#263e3e';c.fillRect(x-12,y+24,24,4);c.translate(Math.round(x),Math.round(y-hop));
 // Match the native 2D employee's pixel geometry and silhouette; frog motif is the armor, not animal anatomy.
 const rect=(a,b,w,h,color)=>{c.fillStyle=color;c.fillRect(Math.round(a),Math.round(b),w,h);};
 const typing=pose?.behavior==='work'&&pose?.atHome&&!walking;
 if(typing){for(const [i,yy] of [6,12].entries()){const tap=Math.round(keyboardTap(now,i,fixed)*2);rect(9,yy,15,3,'#a5b7c8');rect(23,yy-1,7,4,'#82b75c');for(const digit of [0,1])rect(29,yy-1+digit*3-tap,5,2,'#d5edb6');}}
 const lift=pose?.behavior==='stretch'&&!fixed?4:0;
 for(const side of [-1,1]){rect(side<0?-8:-1,16+side*stride,8,7,dark);rect(side<0?-9:3,22+side*stride,6,4,trimGreen);const armLift=side===1&&sip.visible?Math.round(sip.lift*12):lift;rect(side<0?-12:8,9+side*stride-armLift,4,10,'#a5b7c8');rect(side<0?-12:8,16+side*stride-armLift,4,3,lime);}
 rect(-8,8,16,12,dark);rect(-6,9,12,9,lime);rect(-4,10,8,5,'#d5edb6');
 rect(-11,-10,22,19,dark);rect(-10,-11,20,17,shellGreen);rect(-9,-11,18,2,'#c4e69b');
 for(const side of [-1,1]){rect(side<0?-10:4,-15,6,5,trimGreen);rect(side<0?-9:5,-16,4,5,lime);}
 rect(-9,-7,18,12,dark);rect(-7,-6,14,1,'#435548');rect(-5,-4,3,3,white);rect(2,-4,3,3,white);
 rect(-3,0,1,1,lime);rect(-2,1,4,1,lime);rect(2,0,1,1,lime);
 if(pose?.behavior==='work'&&!typing){rect(6,10,8,10,dark);rect(7,11,6,6,'#8ce8bb');}
 if(sip.visible){const b=11-Math.round(sip.lift*12);rect(10,b,7,11,'#c2d6d7');rect(11,b+3,5,7,'#744327');rect(11,b+1,2,3,'#d9f4f6');rect(14,b+2,2,3,'#a7dce7');rect(9,b-1,9,2,'#cce9e9');rect(14,b-4,1,4,'#536b69');}
 c.restore();
 c.save();c.font='600 10px system-ui';c.textBaseline='middle';c.textAlign='center';c.fillStyle='#10232e';c.fillRect(x-32,h.y+46,64,14);c.fillStyle='#f7f9f4';c.fillText(name,x,h.y+53,60);c.fillStyle=m.tone;c.beginPath();c.arc(x+19,h.y+10,3,0,Math.PI*2);c.fill();c.restore();return h;
}
export function buildOfficeAssistant(T,scene,L,roleBadge,{random=Math.random,roomDecor=null}={}){
 const spots=assistantOfficeSpots3D(L),director=createAssistantWander({random}),root=new T.Group(),body=new T.Group();root.position.set(spots.home.x,.04,spots.home.z);scene.add(root);root.add(body);
 // Same voxel proportions, panel materials and stance as spaceRobot (scale 4).
 // A frog-themed green shell with two compact brow pods and a dark LED visor.
 const cube=new T.BoxGeometry(1,1,1),shadowGeo=new T.CircleGeometry(.22,20),markerGeo=new T.BoxGeometry(.72,1.03,.56),tabletGeo=new T.BoxGeometry(.13,.15,.025);
 const mat=(color,roughness=.88)=>new T.MeshStandardMaterial({color,roughness});
 const materials=[mat(lime),mat(shellGreen),mat(dark),mat(trimGreen),mat('#a5b7c8'),mat('#d5edb6'),new T.MeshBasicMaterial({color:white}),new T.MeshBasicMaterial({color:lime}),new T.MeshBasicMaterial({color:tones.unknown}),new T.MeshBasicMaterial({visible:false}),new T.MeshBasicMaterial({color:'#19352c',opacity:.23,transparent:true,depthWrite:false})];
 const [accent,armor,black,trim,metal,panel,eyes,led,indicator,invisible,shadowMat]=materials;
 const woodMat=mat('#aa825b'),screenMat=mat('#10151e'),coffeeMat=mat('#633a25'),iceMat=mat('#d0eff5'),cupMat=mat('#bdd9dc'),glassMat=new T.MeshStandardMaterial({color:'#b8dce8',roughness:.25,transparent:true,opacity:.32,depthWrite:false});
 materials.push(woodMat,screenMat,coffeeMat,iceMat,cupMat,glassMat);
 const colors=roomDecor?.colors??{outline:'#2c414c',wall:'#455c65',tile:'#54615f',tileAlt:'#4c5857',design:'#486d82',ink:'#d2e5dd'};
 const roomMaterials=new Map(),roomAsset=roomDecor?.box??((parent,w,h,d,x,y,z,color)=>{
  if(!roomMaterials.has(color)){const m=mat(color);roomMaterials.set(color,m);materials.push(m);}
  return block(parent,w,h,d,x,y,z,roomMaterials.get(color));
 });
 let portraitTexture=null,portraitGeometry=null;
 function block(parent,w,h,d,x,y,z,material){const q=new T.Mesh(cube,material);q.position.set(x,y,z);q.scale.set(w,h,d);parent.add(q);return q;}
 const shadow=new T.Mesh(shadowGeo,shadowMat);shadow.rotation.x=-Math.PI/2;shadow.scale.set(1.22,.75,1);shadow.position.set(spots.home.x,.074,spots.home.z);scene.add(shadow);
 block(body,.38,.26,.26,0,.32,0,accent);
 block(body,.31,.15,.015,0,.34,.137,panel);
 block(body,.40,.045,.26,0,.192,0,black);
 block(body,.44,.34,.36,0,.63,0,armor);
 block(body,.46,.04,.36,0,.79,0,accent);
 block(body,.48,.245,.038,0,.645,.183,black);
 block(body,.40,.026,.008,0,.747,.205,trim);
 const arms=[],legs=[];
 for(const side of [-1,1]){
  block(body,.111,.108,.115,side*.145,.855,.007,trim);
  block(body,.092,.064,.119,side*.145,.889,.007,accent);
  block(body,.099,.077,.015,side*.112,.674,.211,eyes);
  block(body,.028,.026,.012,side*.19,.576,.208,led);
  const arm=new T.Group();arm.position.set(side*.245,.391,0);body.add(arm);
  block(arm,.095,.20,.14,0,-.075,0,metal);block(arm,.104,.075,.15,0,-.176,0,accent);arms.push(arm);
  const leg=new T.Group();leg.position.set(side*.103,.19,0);body.add(leg);
  block(leg,.085,.15,.14,0,-.058,0,trim);block(leg,.125,.065,.17,0,-.14,.027,armor);legs.push(leg);
 }
 // Three tiny LED pixels form a friendly expression within the visor.
 block(body,.035,.016,.012,0,.594,.211,led);
 for(const side of [-1,1])block(body,.012,.024,.012,side*.024,.608,.211,led);
 // Extend the main floor beyond its former front boundary. Low cutaway
 // walls preserve the isometric view; the middle doorway opens to the aisle.
 const room=new T.Group(),r=spots.room;room.position.set(r.x,0,r.z);scene.add(room);
 if(!roomDecor?.sharedFloor){roomAsset(room,r.w+.36,.35,r.d+.36,0,-.23,0,colors.outline);
 const floor=roomAsset(room,r.w,.07,r.d,0,-.017,0,colors.tile);floor.userData.assistantFloor=true;
 for(const b of assistantFloorPlanks(L,r)){
  const color=b.index%4===0?colors.tileAlt:b.index%7===2&&colors.tileShade?colors.tileShade:colors.tile;
  const plank=roomAsset(room,b.w,.008,r.d-.1,b.x,.023,0,color);plank.userData.assistantPlank=true;
 }}
 for(const side of [-1,1]){
  roomAsset(room,.10,.93,r.d,side*r.w/2,.465,0,colors.wall);
  roomAsset(room,.16,.06,r.d,side*r.w/2,.955,0,colors.outline);
  roomAsset(room,1.13,.93,.10,side*1.16,.465,-r.d/2,colors.wall);
  roomAsset(room,1.15,.06,.16,side*1.16,.955,-r.d/2,colors.outline);
 }
 roomAsset(room,r.w,.22,.10,0,.11,r.d/2,colors.wall);
 roomAsset(room,r.w,.06,.16,0,.26,r.d/2,colors.outline);
 // Framed joint portrait on the inner left wall, facing into the office.
 const portraitFrame=roomAsset(room,.065,.67,.94,-r.w/2+.084,.54,.00,'#725747');portraitFrame.userData.assistantPortrait=true;
 if(typeof document!=='undefined'){
  const sheet=document.createElement('canvas');sheet.width=384;sheet.height=256;paintAssistantPortrait(sheet.getContext('2d'),0,0,384,256);
  portraitTexture=new T.CanvasTexture(sheet);portraitTexture.colorSpace=T.SRGBColorSpace;
  portraitGeometry=new T.PlaneGeometry(.88,.59);
  const portraitMat=new T.MeshBasicMaterial({map:portraitTexture,toneMapped:false});materials.push(portraitMat);
  const portrait=new T.Mesh(portraitGeometry,portraitMat);portrait.position.set(-r.w/2+.121,.54,0);portrait.rotation.y=Math.PI/2;portrait.userData.assistantPortrait=true;room.add(portrait);
 }
 // Shelving and a small plant sit behind the work zone, clear of the doorway.
 block(room,.36,.68,.70,1.30,.34,1.04,woodMat);
 block(room,.32,.035,.65,1.30,.71,1.04,trim);
 for(let i=0;i<4;i++)block(room,.16,.22,.10,1.30,.52,.80+i*.14,i%2?panel:accent);
 block(room,.23,.18,.23,-1.30,.14,1.16,woodMat);
 block(room,.045,.30,.045,-1.30,.37,1.16,trim);
 block(room,.28,.10,.21,-1.30,.52,1.16,accent);
 const roomLabel=(roomDecor?.sign??roleBadge)(room,'CEO 助理办公室',-1.13,1.30,-1.05,colors.ink);roomLabel.userData.assistantRoomLabel=true;
 // Desk and chair are separate scene objects, never employee slots.
 const desk=new T.Group();desk.position.set(spots.desk.x,.04,spots.desk.z);desk.rotation.y=spots.desk.face;scene.add(desk);
 const chair=new T.Group();chair.position.set(spots.home.x,.04,spots.home.z);chair.rotation.y=-Math.PI/2;room.add(chair);chair.position.set(spots.home.x-r.x,.04,spots.home.z-r.z);
 block(chair,.39,.09,.39,0,.275,0,armor);
 block(chair,.40,.35,.075,0,.485,-.18,trim);
 block(chair,.34,.25,.025,0,.485,-.13,armor);
 block(chair,.065,.215,.065,0,.127,0,black);
 block(chair,.46,.045,.07,0,.035,0,black);block(chair,.07,.045,.46,0,.035,0,black);
 for(const side of [-1,1])block(chair,.055,.061,.08,side*.20,.025,0,black);
 block(desk,1.10,.065,.54,0,.56,0,woodMat);
 for(const a of [-1,1])for(const b of [-1,1])block(desk,.052,.52,.052,a*.49,.265,b*.22,black);
 block(desk,1.02,.028,.026,0,.52,.26,accent);
 block(desk,.43,.255,.045,-.03,.742,-.105,black);
 block(desk,.40,.22,.009,-.03,.742,-.077,screenMat);
 block(desk,.03,.10,.04,-.03,.61,-.105,trim);
 block(desk,.20,.022,.15,-.03,.60,-.08,trim);
 block(desk,.29,.025,.115,.01,.602,.10,black);
 for(let i=0;i<6;i++)block(desk,.025,.01,.025,-.10+i*.044,.62,.10,panel);
 // Small desk lamp in the same green shell colours.
 block(desk,.12,.035,.13,.40,.60,-.12,trim);
 block(desk,.04,.23,.04,.40,.72,-.12,armor);
 block(desk,.12,.045,.14,.40,.84,-.09,accent);
 const deskMarker=block(desk,1.15,.72,.59,0,.39,0,invisible);deskMarker.userData.officeAssistant=true;deskMarker.userData.assistantDesk=true;
 const cup=new T.Group();cup.visible=false;body.add(cup);
 // A clear-cup style pixel tumbler: dark coffee, pale ice, lid and straw.
 block(cup,.098,.11,.10,0,0,0,coffeeMat);
 block(cup,.108,.012,.11,0,-.059,0,cupMat);
 for(const a of [-1,1])block(cup,.010,.104,.108,a*.053,0,0,glassMat);
 for(const a of [-1,1])block(cup,.106,.104,.010,0,0,a*.053,glassMat);
 block(cup,.112,.012,.112,0,.057,0,glassMat);
 block(cup,.035,.028,.034,-.022,.046,.015,iceMat);
 block(cup,.031,.025,.032,.022,.044,-.018,iceMat);
 block(cup,.012,.076,.012,.030,.090,-.020,trim);
 const typing=buildKeyboardTypingRig(T,body,roomAsset,{accent:'#a5b7c8',shell:lime,shoulderY:.391,reach:.47});
 const tablet=new T.Mesh(tabletGeo,black);tablet.position.set(.19,.33,.19);tablet.rotation.z=-.12;tablet.visible=false;body.add(tablet);
 block(tablet,.10,.105,.004,0,0,.014,accent);
 const light=block(root,.06,.06,.06,.29,.89,0,indicator);
 const label=roleBadge(root,'CEO 助理',0,1.17,0,'#b8eb56');
 const marker=new T.Mesh(markerGeo,invisible);marker.position.y=.54;marker.userData.officeAssistant=true;root.add(marker);
 let lastName='CEO 助理';
 return {marker,root,room,chair,desk,deskMarker,setDisplayName(name='CEO 助理'){if(name===lastName)return;lastName=name;roomLabel.userData.setText?.(name+'办公室');label.userData.setText?.(name);},update(state,now,fixed,heading,neighbors=[]){const pose=director.sample({state,now,spots,fixed,neighbors}),m=assistantMotion(state,now,fixed),stride=pose.moving?Math.sin(pose.phase):0,hop=pose.moving?Math.abs(Math.sin(pose.phase))*.055:m.hop*.35;root.position.x=shadow.position.x=pose.x;root.position.z=shadow.position.z=pose.z;root.rotation.y=pose.moving?pose.heading:pose.atHome?-Math.PI/2:pose.behavior==='observe'?-Math.PI/2:heading;const rest=pose.behavior==='rest'&&!fixed,sip=assistantCoffeeSip(pose,now,fixed);body.scale.set(1+(m.scaleX-1)*.35,1+(m.scaleY-1)*.35-(rest?.025:0),1+(m.scaleX-1)*.35);const seated=pose.atHome&&!pose.moving;body.position.y=seated?.13:hop;screenMat.color.set(seated?'#619d81':'#10151e');screenMat.emissive.set(seated?'#75dbae':'#000000');screenMat.emissiveIntensity=seated?.32:0;const typingNow=pose.behavior==='work'&&seated;typing.update(typingNow,now,fixed,{keyY:.61-body.position.y,keyReach:.47});tablet.visible=pose.behavior==='work'&&!seated;cup.visible=sip.visible;for(const arm of arms)arm.visible=!typingNow;for(let i=0;i<2;i++){legs[i].rotation.x=seated?-1.32:(i?1:-1)*stride*.40;arms[i].rotation.x=pose.moving?(i?-1:1)*stride*.44:pose.behavior==='work'&&!fixed?-.42+Math.sin(now/220+i)*.12:pose.behavior==='stretch'&&!fixed?-.95:rest?-.16:0;}if(sip.visible){const angle=-.55-1.60*sip.lift;arms[1].rotation.x=angle;cup.position.set(arms[1].position.x,arms[1].position.y-.176*Math.cos(angle)+.035,-.176*Math.sin(angle)+.085);}indicator.color.set(m.tone);return {animated:!fixed&&(pose.moving||m.animated||sip.visible),...pose,coffee:sip.visible,seated,typing:typingNow};},dispose(){for(const g of [cube,shadowGeo,markerGeo,tabletGeo,portraitGeometry])g?.dispose();portraitTexture?.dispose();for(const m of materials)m.dispose();}};
}

// Original silent miniature screen graphics. The displays are decorative,
// not media players or network requests, and update only when occupied.
export function paintEntertainmentScreen(c,x,y,w,h,kind,frame=0){
 c.save();c.translate(x,y);c.scale(w/192,h/108);c.beginPath();c.rect(0,0,192,108);c.clip();
 const rect=(a,b,ww,hh,color)=>{c.fillStyle=color;c.fillRect(Math.round(a),Math.round(b),ww,hh);};
 const polygon=(color,points)=>{c.fillStyle=color;c.beginPath();points.forEach(([px,py],i)=>i?c.lineTo(px,py):c.moveTo(px,py));c.closePath();c.fill();};
 if(kind==='movie'){
  rect(0,0,192,108,'#263a59');rect(0,63,192,45,'#1a3943');
  c.fillStyle='#f6d181';c.beginPath();c.arc(141,22,13,0,Math.PI*2);c.fill();
  for(let i=0;i<10;i++)rect((17+i*37)%188,(7+i*19)%39,2,2,(i+frame)%5===0?'#fff1c9':'#b0d1de');
  polygon('#4e777b',[[0,62],[27,30],[54,63],[87,23],[127,66],[150,40],[192,70],[192,86],[0,86]]);
  polygon('#839e93',[[69,44],[87,23],[103,44],[88,39]]);
  polygon('#345759',[[0,67],[39,49],[83,80],[121,54],[192,82],[192,108],[0,108]]);
  rect(0,83,192,25,'#4f4656');for(let i=0;i<7;i++)rect(((i*31-frame*3)%217+217)%217-15,96,15,2,'#e4b879');
  const car=19+(frame*3)%140;rect(car,80,27,11,'#e98d53');rect(car+6,76,15,6,'#b9e3da');rect(car+4,91,5,4,'#223244');rect(car+20,91,5,4,'#223244');
 }else{
  rect(0,0,192,108,'#162d44');for(let i=0;i<12;i++)rect(95,i*10,2,5,'#4b6984');
  rect(10,10,172,1,'#6f95ac');rect(10,97,172,1,'#6f95ac');
  const pos=(n,range)=>range-Math.abs((n%(2*range)+2*range)%(2*range)-range);
  const bx=14+pos(frame*4,164),by=17+pos(frame*3,73);
  rect(10,Math.max(12,Math.min(76,by-10)),5,22,'#a2e8c2');rect(177,Math.max(12,Math.min(76,by-10)),5,22,'#f6b779');
  rect(bx,by,5,5,'#f6f7da');rect(83,4,3,6,'#a2e8c2');rect(85,4,3,6,'#a2e8c2');rect(104,4,3,6,'#f6b779');
 }
 c.restore();
}
export function buildOfficeEntertainment(T,{scene,L,c,box,sign,textures}){
 const e=L.entertainment,room=new T.Group();room.position.set(e.x,0,e.z);scene.add(room);
 // The entertainment room now rests on the common square floor.
 box(room,e.w,.95,.11,0,.475,-e.d/2,c.wall);box(room,e.w,.07,.17,0,.98,-e.d/2,c.outline);
 box(room,.12,.76,e.d,e.w/2,.38,0,c.wall);box(room,.17,.065,e.d,e.w/2,.79,0,c.outline);
 box(room,e.w,.18,.10,0,.09,e.d/2,c.outline);
 box(room,1.90,.026,2.14,-.87,.042,.06,c.rug);
 box(room,1.70,.026,2.14,1.03,.042,.06,c.design);
 // Cinema sofa and separate game chair, facing their own screens.
 for(const [x,width] of [[-.87,1.50],[1.02,.62]]){
  box(room,width,.32,.52,x,.16,.46,c.lounge);box(room,width,.43,.11,x,.39,.69,c.seat);
  for(const side of [-1,1])box(room,.10,.31,.54,x+side*(width/2-.05),.28,.46,c.seat);
 }
 box(room,1.42,.13,.36,-.87,.44,-1.05,c.desk);
 box(room,1.18,.08,.51,1.02,.54,-.92,c.desk);
 for(const side of [-1,1])box(room,.06,.49,.06,1.02+side*.50,.25,-.92,c.outline);
 box(room,.28,.06,.13,1.02,.61,-.65,'#273547');
 for(const dir of [-1,1])box(room,.065,.018,.05,1.02+dir*.08,.65,-.65,dir<0?'#a2e8c2':'#efb879');
 const geometry=new T.PlaneGeometry(1,1),screens=[];
 for(const [kind,x,width,y,z] of [['movie',-.87,1.47,.95,-1.28],['game',1.02,.91,.91,-1.08]]){
  const height=width*.57;
  box(room,width+.09,height+.09,.08,x,y,z,c.outline);
  const canvas=document.createElement('canvas');canvas.width=384;canvas.height=216;
  const ctx=canvas.getContext('2d');const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;textures.add(tex);
  const material=new T.MeshBasicMaterial({map:tex,toneMapped:false});const screen=new T.Mesh(geometry,material);
  screen.position.set(x,y,z+.048);screen.scale.set(width,height,1);screen.userData.entertainmentScreen=kind;room.add(screen);
  screens.push({kind,canvas,ctx,tex,material,last:null});paintEntertainmentScreen(ctx,0,0,384,216,kind,0);tex.needsUpdate=true;
 }
 sign(room,'娱乐区',0,1.35,1.10,c.ink);
 let revision=0;
 return {room,screens,update(guests,now,fixed=false){
  for(const s of screens){
   const active=guests[s.kind]>0&&!fixed,frame=active?Math.floor(now/140)%600:0;
   if(s.last===frame)continue;s.last=frame;
   paintEntertainmentScreen(s.ctx,0,0,s.canvas.width,s.canvas.height,s.kind,frame);
   s.tex.needsUpdate=true;revision++;
  }
  return revision;
 },dispose(){geometry.dispose();for(const s of screens)s.material.dispose();}};
}
