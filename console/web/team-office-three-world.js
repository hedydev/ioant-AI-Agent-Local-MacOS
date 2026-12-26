import {decorateOfficeRoom,createOfficeMoodMaps,buildOfficeAssistant,buildOfficeEntertainment} from './team-office-decor.js';
import {buildKeyboardTypingRig} from './team-office-voxel-kit.js';
import {buildOfficeCat} from './team-office-cat.js';
import {officeRoleLabel} from './team-office-life.js';
import {developerDesk,terminalMonitor,simpleKeyboard,spaceRobot,officeRoleColor,officePlan} from './team-office-voxel-kit.js';

const schemes={
 light:{bg:'#101922',outline:'#71877d',wall:'#b3bbae',tile:'#bf9f7a',tileAlt:'#ad8f70',tileShade:'#b69573',design:'#425b60',pane:'#87b3ba',desk:'#a67851',lounge:'#829a85',seat:'#55776a',rug:'#ded1a7',plant:'#538169',glow:'#f4cf97',ink:'#375353',warm:'#c6966a'},
 dark:{bg:'#101922',outline:'#2c414c',wall:'#455c65',tile:'#54615f',tileAlt:'#4c5857',design:'#486d82',pane:'#52748f',desk:'#94705b',lounge:'#46676a',seat:'#5a7d79',rug:'#797067',plant:'#689e78',glow:'#ffd89e',ink:'#d2e5dd',warm:'#ba8f69'}
};
// Aspect-correct procedural sky. The room lighting conveys daylight, not a giant screen-space sun.
function officeSky(T,day){
 const sky=document.createElement('canvas'),base=document.createElement('canvas'),texture=new T.CanvasTexture(sky);
 texture.colorSpace=T.SRGBColorSpace;
 let key='',hasWeather=false;
 function resize(w,h){
  const scale=Math.min(1,960/Math.max(w,h)),W=Math.max(32,Math.round(w*scale)),H=Math.max(32,Math.round(h*scale));
  const next=W+'x'+H;if(next===key)return W/H;key=next;sky.width=base.width=W;sky.height=base.height=H;
  const c=base.getContext('2d'),gradient=c.createLinearGradient(0,0,0,H);
  for(const [offset,tone] of (day?[[0,'#304e68'],[.49,'#5b7b8e'],[.76,'#435e71'],[1,'#25394a']]:[[0,'#090f20'],[.65,'#192a44'],[1,'#101922']]))gradient.addColorStop(offset,tone);
  c.fillStyle=gradient;c.fillRect(0,0,W,H);
  if(day){
   const u=Math.min(W,H)*.015;
   c.fillStyle='rgba(241,249,248,.19)';
   for(const [x,y,a] of [[.19,.19,1],[.72,.25,.79]]){
    c.beginPath();
    c.roundRect(x*W-3*u*a,y*H,6.8*u*a,1.15*u*a,.57*u*a);
    c.roundRect(x*W-u*a,y*H-.77*u*a,3*u*a,1.35*u*a,.65*u*a);
    c.fill();
   }
  }else{
   let seed=61991;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   const u=Math.min(W,H);
   for(let i=0;i<65;i++){
    const x=rnd()*W,y=rnd()*H*.57,r=.5+rnd()*Math.max(.6,u*.0013);
    c.globalAlpha=.26+rnd()*.51;c.fillStyle=i%6===0?'#ffe3b7':'#dceaff';c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
   }
   c.globalAlpha=1;const x=W*.76,y=H*.19,r=u*.022;
   c.fillStyle='#e1e9f7';c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
   c.fillStyle='#10192d';c.beginPath();c.arc(x+r*.43,y-r*.26,r,0,Math.PI*2);c.fill();
  }
  paintWeather(null,true);return W/H;
 }
 function paintWeather(rain,force=false){
  if(day)rain=null;
  if(!rain&&!hasWeather&&!force)return false;
  const c=sky.getContext('2d');c.drawImage(base,0,0);
  if(rain){c.fillStyle='rgba(15,26,42,.40)';c.fillRect(0,0,sky.width,sky.height);c.drawImage(rain,0,0,sky.width,sky.height);}
  hasWeather=Boolean(rain);texture.needsUpdate=true;return hasWeather;
 }
 return {texture,resize,paintWeather};
}
export function createOfficeWorld(T){
 const cube=new T.BoxGeometry(1,1,1),disc=new T.CircleGeometry(.30,20),shadowMaterial=new T.MeshBasicMaterial({color:'#142632',opacity:.19,transparent:true,depthWrite:false}),materials=new Map(),textures=new Set(),leisureMaps=new Map();
 function material(color,glow=false){
  const key=color+':'+glow;if(materials.has(key))return materials.get(key);
  const m=new T.MeshStandardMaterial({color,roughness:.8,metalness:.02,...(glow?{emissive:color,emissiveIntensity:.23}:{})});
  materials.set(key,m);return m;
 }
 function box(parent,w,h,d,x,y,z,color,glow=false){
  const m=new T.Mesh(cube,material(color,glow));m.scale.set(w,h,d);m.position.set(x,y,z);parent.add(m);return m;
 }
 function asset(parent,parts,x,y,z,scale=1,tint=null){
  const g=new T.Group();g.position.set(x,y,z);g.scale.setScalar(scale);
  parts.forEach((p,i)=>box(g,...p.size,...p.at,i===0&&tint?tint:p.color,p.glow));parent.add(g);return g;
 }
 function sign(scene,value,x,y,z,tint){
  const cn=document.createElement('canvas');cn.width=512;cn.height=128;
  const c=cn.getContext('2d');c.scale(2,2);const paint=value=>{c.clearRect(0,0,256,64);c.font='600 29px system-ui';c.textAlign='center';c.textBaseline='middle';const width=Math.min(244,Math.ceil(c.measureText(value).width)+28);c.fillStyle='rgba(7,12,20,.72)';c.beginPath();c.roundRect((256-width)/2,8,width,48,13);c.fill();c.fillStyle='#fff';c.fillText(value,128,32,width-24);};paint(value);
  const tex=new T.CanvasTexture(cn);tex.colorSpace=T.SRGBColorSpace;textures.add(tex);
  const m=new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false});const sprite=new T.Sprite(m);sprite.position.set(x,y,z);sprite.scale.set(2.22,.555,1);sprite.userData.setText=value=>{paint(value);tex.needsUpdate=true;};scene.add(sprite);return sprite;
 }
 function plant(p,x,z,colors,height=.85){
  box(p,.38,.29,.38,x,.15,z,colors.warm);box(p,.42,.06,.42,x,.31,z,colors.outline);
  box(p,.06,height*.6,.06,x,.54,z,'#8b7557');
  for(const [i,a] of [[0,-.14],[1,.14],[2,0]]){const q=box(p,.25,.18,.25,x+a,.46+i*height*.21,z+(i%2?.075:-.075),colors.plant);q.rotation.y=.25+i*.32;}
 }
 function roleBadge(parent,value,x,y,z,accent,chat=false){
  const canvas=document.createElement('canvas');canvas.width=384;canvas.height=112;
  const ctx=canvas.getContext('2d');ctx.scale(2,2);const paint=value=>{ctx.clearRect(0,0,192,56);ctx.fillStyle=chat?'#2363c7':'rgba(7,12,20,.74)';ctx.beginPath();ctx.roundRect(4,4,184,46,16);ctx.fill();
  ctx.strokeStyle=accent;ctx.lineWidth=3;ctx.stroke();ctx.fillStyle='#fff';
  if(chat){
   for(const p of [75,96,117]){ctx.beginPath();ctx.arc(p,27,4.5,0,Math.PI*2);ctx.fill();}
  }else{ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 24px system-ui';ctx.fillText(value,96,28,168);}};paint(value);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;textures.add(tex);
  const s=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));
  s.position.set(x,y,z);s.scale.set(chat ? .52:1.08,chat ? .22:.31,1);s.renderOrder=5;s.userData.setText=value=>{paint(value);tex.needsUpdate=true;};parent.add(s);return s;
 }
 function leisureMap(action){
  if(leisureMaps.has(action))return leisureMaps.get(action);
  const canvas=document.createElement('canvas');canvas.width=96;canvas.height=64;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#84552a';ctx.beginPath();ctx.roundRect(9,7,78,50,18);ctx.fill();ctx.strokeStyle='#ffe0ae';ctx.lineWidth=2;ctx.stroke();

  ctx.fillStyle='#fff5d7';ctx.strokeStyle='#fff5d7';ctx.lineWidth=3;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();
  if(action==='drink'){
   ctx.moveTo(48,17);ctx.bezierCurveTo(45,23,36,30,36,37);ctx.bezierCurveTo(36,50,60,50,60,37);ctx.bezierCurveTo(60,30,51,23,48,17);ctx.fill();
  }else if(action==='phone'){
   ctx.roundRect(39,17,18,32,4);ctx.stroke();ctx.moveTo(45,43);ctx.lineTo(51,43);ctx.stroke();
  }else if(action==='movie'){
   ctx.roundRect(25,19,46,29,3);ctx.stroke();ctx.beginPath();ctx.moveTo(44,26);ctx.lineTo(44,41);ctx.lineTo(57,33);ctx.closePath();ctx.fill();
  }else if(action==='game'){
   ctx.roundRect(23,23,50,24,9);ctx.stroke();ctx.beginPath();ctx.moveTo(35,29);ctx.lineTo(35,41);ctx.moveTo(29,35);ctx.lineTo(41,35);ctx.stroke();ctx.beginPath();ctx.arc(58,35,2.7,0,Math.PI*2);ctx.arc(65,30,2.7,0,Math.PI*2);ctx.fill();
  }else if(action==='sleep'){
   ctx.arc(48,32,14,.68,5.83);ctx.quadraticCurveTo(42,41,60,41);ctx.fill();
   ctx.beginPath();ctx.arc(63,22,2.1,0,Math.PI*2);ctx.fill();
  }else if(action==='snack'){
   ctx.arc(48,32,13,0,Math.PI*2);ctx.stroke();
   for(const [a,b] of [[44,27],[53,33],[44,39]]){ctx.beginPath();ctx.arc(a,b,2,0,Math.PI*2);ctx.fill();}
  }else if(action==='reading'){
   ctx.moveTo(48,24);ctx.quadraticCurveTo(40,20,33,23);ctx.lineTo(33,42);ctx.quadraticCurveTo(42,39,48,43);ctx.quadraticCurveTo(54,39,63,42);ctx.lineTo(63,23);ctx.quadraticCurveTo(56,20,48,24);ctx.lineTo(48,43);ctx.stroke();
  }else{
   ctx.moveTo(35,35);ctx.lineTo(35,28);ctx.quadraticCurveTo(35,25,40,25);ctx.lineTo(56,25);ctx.quadraticCurveTo(61,25,61,30);ctx.lineTo(61,37);ctx.moveTo(30,35);ctx.lineTo(30,43);ctx.lineTo(66,43);ctx.lineTo(66,35);ctx.moveTo(35,37);ctx.lineTo(61,37);ctx.stroke();
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;textures.add(texture);leisureMaps.set(action,texture);return texture;
 }
 function room(s,L,c,windowView){
  let rainWindows=0;
  const {w,depth:d}=L;
  // One contiguous square floor fills all former recesses around the
  // private room and entertainment annex. The old work-area coordinates stay put.
  const o=L.outer,S=o.side;
  const floor=box(s,S+.36,.35,S+.36,o.x,-.23,o.z,c.outline);floor.userData.officeSquareFloor=true;
  box(s,S,.07,S,o.x,-.017,o.z,c.tile);
  for(let x=o.minX+.16,i=0;x<o.maxX-.1;x+=.38,i++)box(s,.359,.008,S-.1,x,.023,o.z,i%4===0?c.tileAlt:i%7===2&&c.tileShade?c.tileShade:c.tile);
  box(s,S,.10,.12,o.x,.05,o.minZ+.05,c.design);box(s,.12,.10,S,o.minX+.05,.05,o.z,c.design);
  box(s,S,.14,.11,o.x,.07,o.maxZ-.055,c.outline);box(s,.11,.14,S,o.maxX-.055,.07,o.z,c.outline);
  const rear=new T.Group(),left=new T.Group();s.add(rear,left);
  box(rear,S,2.44,.15,o.x,1.22,o.minZ,c.wall);box(left,.15,2.44,S,o.minX,1.22,o.z,c.wall);
  box(rear,S,.12,.20,o.x,2.47,o.minZ,c.outline);box(left,.20,.12,S,o.minX,2.47,o.z,c.outline);
  for(let x=o.minX+1.25;x<o.maxX-2.55;x+=2.14){
   // Reserve unobstructed solid wall at the meeting room health board.
   if(Math.abs(x-L.meeting.x)<2.15)continue;
   box(rear,1.60,1.22,.075,x,1.52,-d/2+.086,c.design);
   box(rear,1.44,1.04,.08,x,1.52,-d/2+.126,c.pane,true);
   if(windowView){const glass=new T.Mesh(windowView.geometry,windowView.material);glass.position.set(x,1.52,-d/2+.169);rear.add(glass);rainWindows++;}
   box(rear,.04,1.05,.09,x,1.52,-d/2+.173,c.design);
   box(rear,1.42,.043,.09,x,1.56,-d/2+.173,c.design);
   box(rear,1.73,.075,.27,x,.93,-d/2+.18,c.outline);
  }
  plant(s,o.maxX-.62,o.minZ+.72,c,1.13);plant(s,o.minX+.72,o.maxZ-.67,c,.95);
  const mx=L.meeting.x,mz=L.meeting.z;
  box(s,3.50,.028,2.55,mx,.045,mz,c.design);
  box(s,2.40,.13,.94,mx,.82,mz,c.desk);for(const a of [-.94,.94])for(const b of [-.33,.33])box(s,.08,.73,.08,mx+a,.39,mz+b,c.outline);
  for(const i of [-1,0,1])for(const edge of [-1,1]){
   box(s,.44,.13,.37,mx+i*.64,.39,mz+edge*.82,c.seat);box(s,.43,.35,.085,mx+i*.64,.59,mz+edge*1.00,c.seat);
   box(s,.38,.08,.32,mx+i*.64,.10,mz+edge*.82,c.outline);
  }
  box(s,.64,.05,.32,mx,.901,mz,c.glow);
  sign(s,'会议区',mx,1.38,mz-.49,c.ink);
  const lx=L.lounge.x,lz=L.lounge.z;box(s,3.8,.027,2.45,lx,.049,lz,c.rug);
  for(const side of [-1,1]){
   const cz=lz+side*.84;
   box(s,1.65,.33,.52,lx+.64,.17,cz,c.lounge);
   box(s,1.60,.43,.12,lx+.64,.40,cz+side*.24,c.seat);
   for(const a of [-.79,.79])box(s,.14,.30,.58,lx+.64+a,.29,cz,c.seat);
   for(const a of [-.42,0,.42])box(s,.40,.05,.44,lx+.64+a,.36,cz,c.lounge);
  }
  box(s,.45,.31,.43,lx-1.33,.16,lz-.62,c.lounge);box(s,.43,.38,.09,lx-1.33,.39,lz-.81,c.seat);
  box(s,.66,.16,.54,lx-.57,.30,lz-.23,c.desk);box(s,.52,.08,.40,lx-.57,.13,lz-.23,c.outline);
  box(s,.12,.11,.12,lx-.59,.43,lz-.22,c.glow);
  box(s,.35,.72,.34,lx-1.28,.36,lz+.94,c.outline);box(s,.23,.30,.21,lx-1.28,.86,lz+.94,c.pane,true);
  box(s,.31,.09,.15,lx-1.28,.47,lz+.71,c.glow);
  for(let i=0;i<3;i++)box(s,.041,.037,.036,lx-.45+i*.06,.411,lz-.15,i%2?c.warm:c.glow);
  plant(s,lx+1.57,lz+.85,c,1.23);plant(s,w/2-.65,-d/2+.72,c,1.25);
  sign(s,'休息区',lx,1.32,lz+.14,c.ink);
  const ex=L.entrance.x,ez=L.entrance.z;
  box(s,3.44,.035,2.40,ex,.055,ez-.14,c.design);
  for(const a of [-1.72,1.72]){box(s,.07,.65,2.42,ex+a,.34,ez-.14,c.outline);box(s,.10,.065,2.44,ex+a,.68,ez-.14,c.pane);}
  box(s,3.43,.25,.08,ex,.14,ez-1.33,c.outline);box(s,1.35,.72,.34,ex,.37,ez-.89,c.warm);
  box(s,.82,.055,.41,ex,.75,ez-.89,c.glow);
  sign(s,'招聘与入职',ex,1.22,ez-.55,c.ink);
  box(s,.68,.69,.37,ex-1.28,.358,ez+.28,c.desk);
  for(let i=0;i<4;i++)box(s,.08,.19,.12,ex-1.48+i*.105,.81,ez+.28,i%2?c.design:c.warm);
  plant(s,ex-1.55,ez-.52,c,.86);
  if(L.desks.length)sign(s,'工作区',-w/2+2.7,.86,-d/2+.85,c.ink);
  return {rear,left,rainWindows};
 }
 function build(staff,theme){
  for(const t of textures)t.dispose();textures.clear();leisureMaps.clear();
  const c=schemes[theme]??schemes.dark,scene=new T.Scene(),L=officePlan(staff);
  const day=theme==='light';
  const sky=officeSky(T,day);textures.add(sky.texture);scene.background=sky.texture;
  scene.add(new T.HemisphereLight(day?0xf1f6ff:0xb8d0ff,day?0x7c8879:0x69576d,day?1.17:1.48));
  const sun=new T.DirectionalLight(day?0xffdb9e:0x9ebaff,day ? 1.58 : .72);
  sun.position.set(-3,7,-9);scene.add(sun);
  const fill=new T.DirectionalLight(day?0xbcd9ff:0xffad65,day ? .34 : 1.10);
  fill.position.set(5,8,6);scene.add(fill);
  const windowView=day?null:{geometry:new T.PlaneGeometry(1.43,1.02),material:new T.MeshBasicMaterial({map:sky.texture,toneMapped:false})};
  const walls=room(scene,L,c,windowView);
  const decor=decorateOfficeRoom(T,{scene,walls,L,c,box,textures});
  const entertainment=buildOfficeEntertainment(T,{scene,L,c,box,sign,textures});
  const moodMaps=createOfficeMoodMaps(T,textures);
  const lights={spots:0,screenMaterial:new Map()};
  // Two task lights illuminate surfaces at night without adding a roof
  // to the orbitable dollhouse or allocating per-light shadow maps.
  if(!day)for(const [x,z] of [[L.desks[0].x+.7,L.desks[0].z+.75],[L.meeting.x,L.meeting.z]]){
   const y=3.31;
   box(scene,.055,.34,.055,x,y+.33,z,'#435064');
   box(scene,.39,.15,.39,x,y+.11,z,'#293746');
   box(scene,.28,.022,.28,x,y+.021,z,'#ffdfa9',true);
   const spot=new T.SpotLight(0xffca87,18,6.5,.58,.62,2);
   spot.position.set(x,y,z);spot.target.position.set(x,.18,z+.16);spot.castShadow=false;
   scene.add(spot,spot.target);lights.spots++;
  }

  // Low-poly light pools follow the calendar theme, without changing the scene hit targets.
  const lightKey=day?'office-day-pool':'office-night-pool';
  if(!materials.has(lightKey))materials.set(lightKey,new T.MeshBasicMaterial({
   color:day?'#ffe6a6':'#f8b873',transparent:true,opacity:day ? .23 : .20,depthWrite:false
  }));
  const drawPool=(x,z,width,length,angle)=>{const pool=new T.Mesh(cube,materials.get(lightKey));
   pool.scale.set(width,.006,length);pool.position.set(x,.040,z);pool.rotation.y=angle;scene.add(pool);};
  if(day){for(let x=-L.w/2+2.1;x<L.w/2-1.1;x+=1.9)drawPool(x,-L.depth/2+1.13,.82,1.82,-.34);}
  else {for(const desk of L.desks)if(desk.id)drawPool(desk.x,desk.z+.48,1.4,1.32,0);}
  const actors=new Map(),staffById=new Map(staff.map(m=>[m.id,m])),deskScreens=new Map();
  const occupiedScreen=new T.MeshStandardMaterial({color:'#406c7d',emissive:'#5dbed6',emissiveIntensity:day?.24:.46,roughness:.84});
  const offScreen=new T.MeshStandardMaterial({color:'#10151e',emissive:'#000000',emissiveIntensity:0,roughness:.84});
  lights.screenMaterial.set('occupied',occupiedScreen);lights.screenMaterial.set('off',offScreen);
  for(const d of L.desks){
   box(scene,1.74,.024,1.33,d.x,.045,d.z+.16,c.lounge);
   asset(scene,developerDesk,d.x,0,d.z,1,c.desk);
   const monitor=asset(scene,terminalMonitor,d.x,.60,d.z-.17,.97),screen=monitor.children[1];
   screen.material=offScreen;if(d.id)deskScreens.set(d.id,screen);

   asset(scene,simpleKeyboard,d.x,.60,d.z+.25,1);
   box(scene,.14,.12,.14,d.x+.52,.67,d.z+.10,d.id?c.glow:c.outline);
   box(scene,.58,.14,.56,d.x,.29,d.z+.66,c.seat);box(scene,.57,.40,.09,d.x,.53,d.z+.89,c.seat);
   box(scene,.52,.08,.52,d.x,.10,d.z+.66,c.outline);
  }
  const positions=[...L.desks.filter(x=>x.id).map(d=>({...d,z:d.z+.64,reception:false})),...L.reception.map(x=>({...x,reception:true}))];
  for(const d of positions){
   const m=staffById.get(d.id);if(!m)continue;
   const accent=officeRoleColor(m.role),obj=asset(scene,spaceRobot(accent),d.x,d.reception?0:.27,d.z,4.0);
   const shell=new T.Group();shell.position.copy(obj.position);obj.position.set(0,-.10,0);shell.add(obj);scene.add(shell);
   const shadow=new T.Mesh(disc,shadowMaterial);shadow.rotation.x=-Math.PI/2;shadow.position.set(d.x,.069,d.z);scene.add(shadow);
   const marker=box(shell,.90,.95,.68,0,.44,0,accent);const invisible=new T.MeshBasicMaterial({visible:false});marker.material=invisible;marker.userData.employeeId=m.id;
   if(m.persona){
    const colors={curious:'#ffc978',calm:'#a9ddcc',outgoing:'#ff8da9',focused:'#79bdf5',playful:'#f0adef',thoughtful:'#cbc5ff'};
    const trim=colors[m.persona.personality]??accent;
    box(shell,.40,.068,.21,0,.88,0,trim);
    if(m.persona.hobbies.includes('music')){for(const side of [-1,1])box(shell,.085,.14,.115,.24*side,.68,0,trim);}
    if(m.persona.hobbies.includes('plants')){box(shell,.055,.105,.045,.083,.96,0,'#7bc99a');box(shell,.083,.045,.045,.105,1.00,0,'#9ee7a8');}
   }
   const typing=buildKeyboardTypingRig(T,shell,box,{accent:'#a5b7c8',shell:accent,shoulderY:.29,shoulderX:.26,reach:.39});
   const label=(m.persona?Array.from(m.persona.name).slice(0,10).join('')+' · ':'')+officeRoleLabel(m.role);
   const job=roleBadge(shell,label,0,1.17,0,accent);
   if(m.persona)job.scale.x=1.55;
   const bubble=roleBadge(shell,'',0,1.54,0,'#78b1ff',true);bubble.visible=false;
   const toolBadge=roleBadge(shell,'>_',0,1.54,0,'#99dfc7');toolBadge.scale.set(.52,.23,1);toolBadge.visible=false;
   const cup=box(shell,.090,.13,.088,.32,.49,.13,c.glow);cup.visible=false;
   const phone=box(shell,.101,.145,.025,.28,.51,.19,c.pane,true);phone.visible=false;
   const controller=box(shell,.26,.07,.15,0,.42,.24,'#263547');controller.visible=false;for(const side of [-1,1])box(controller,.18,.2,.24,side*.31,.5,.0,accent);
   const leisure=new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false}));
   leisure.position.set(0,1.51,0);leisure.scale.set(.47,.32,1);leisure.visible=false;leisure.renderOrder=5;shell.add(leisure);
   const setLeisure=action=>{
    const show=Boolean(action);if(show&&leisure.userData.activity!==action){leisure.material.map=leisureMap(action);leisure.material.needsUpdate=true;leisure.userData.activity=action;}
    leisure.visible=show;
   };
   const mood=new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false,toneMapped:false}));
   mood.position.set(0,1.58,0);mood.scale.set(.40,.4,1);mood.visible=false;mood.renderOrder=6;shell.add(mood);
   const setMood=kind=>{if(kind&&mood.material.map!==moodMaps[kind]){mood.material.map=moodMaps[kind];mood.material.needsUpdate=true;}mood.visible=!!kind;};
   actors.set(m.id,{setMood,shell,marker,invisible,member:m,home:{x:d.x,z:d.z},reception:d.reception,job,bubble,toolBadge,cup,phone,controller,setLeisure,shadow,typing,
    arms:[obj.children[5],obj.children[8]],legs:[obj.children[4],obj.children[7]],seed:Math.random(),last:null});
  }
  const cat=buildOfficeCat(T,scene,L,box);
  const assistant=buildOfficeAssistant(T,scene,L,roleBadge,{roomDecor:{colors:c,box,sign,sharedFloor:true}});
  const labelSprites=[];scene.traverse(n=>{if(n.isSprite)labelSprites.push({sprite:n,base:n.scale.clone()});});
  return {assistant,deskScreens,updateDeskScreen(id,seated){const screen=deskScreens.get(id);if(screen)screen.material=seated?occupiedScreen:offScreen;return Boolean(screen&&seated);},entertainment,labelSprites,labelZoom:null,updateEntertainment:entertainment.update,stereo:decor.stereo,healthBoard:decor.healthBoard,updateHealth:decor.updateHealth,scene,L,actors,walls,cat,sky,spotlights:lights.spots,dispose(){assistant.dispose();windowView?.geometry.dispose();windowView?.material.dispose();decor.dispose();entertainment.dispose();for(const m of lights.screenMaterial.values())m.dispose();for(const x of actors.values())x.invisible.dispose();scene.traverse(o=>{if(o.isSprite)o.material.dispose();});}};
 }
 return {build,dispose(){cube.dispose();disc.dispose();shadowMaterial.dispose();for(const m of materials.values())m.dispose();for(const t of textures)t.dispose();}};
}
