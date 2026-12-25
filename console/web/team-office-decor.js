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
export function officeAssistantHit(l){return {x:l.w/2-46,y:l.height-205,w:92,h:72,assistant:true};}
export function paintOfficeAssistant(c,l,state,now=0,fixed=false){
 const h=officeAssistantHit(l),x=h.x+h.w/2,y=h.y+27,m=assistantMotion(state,now,fixed);
 c.save();c.globalAlpha=.8;c.fillStyle='#263e3e';c.beginPath();c.ellipse(x,y+16,34,10,0,0,Math.PI*2);c.fill();c.globalAlpha=1;
 c.translate(x,y-m.hop*35);c.scale(m.scaleX,m.scaleY);
 const oval=(a,b,rx,ry,color)=>{c.fillStyle=color;c.beginPath();c.ellipse(a,b,rx,ry,0,0,Math.PI*2);c.fill();};
 oval(0,0,25,18,lime);for(const side of [-1,1]){oval(side*15,-12,11,11,lime);oval(side*15,-13,7,8,white);oval(side*15,-13,5,6,'#101714');}
 c.fillStyle=dark;c.beginPath();c.moveTo(0,14);c.lineTo(-15,8);c.lineTo(-15,21);c.closePath();c.moveTo(0,14);c.lineTo(15,8);c.lineTo(15,21);c.closePath();c.fill();oval(0,14,3,3,dark);c.restore();
 c.save();c.font='600 10px system-ui';c.textBaseline='middle';c.textAlign='center';c.fillStyle='#10232e';c.fillRect(x-42,h.y+53,84,15);c.fillStyle='#f7f9f4';c.fillText('小跳蛙 · 助理',x,h.y+60);c.fillStyle=m.tone;c.beginPath();c.arc(x+33,h.y+12,4,0,Math.PI*2);c.fill();c.restore();return h;
}
export function buildOfficeAssistant(T,scene,L,roleBadge){
 const root=new T.Group();root.position.set(0,.04,L.depth/2-1.02);scene.add(root);
 const body=new T.Group();root.add(body);
 const sphere=new T.SphereGeometry(1,16,12),bowGeo=new T.ConeGeometry(.15,.30,3),standGeo=new T.CylinderGeometry(.53,.57,.08,24),markerGeo=new T.BoxGeometry(1.15,1.20,1.05);
 const materials=[new T.MeshStandardMaterial({color:lime,roughness:.88}),new T.MeshStandardMaterial({color:white,roughness:.84}),new T.MeshStandardMaterial({color:dark,roughness:.65}),new T.MeshStandardMaterial({color:'#34534d',roughness:.9}),new T.MeshBasicMaterial({color:tones.unknown}),new T.MeshBasicMaterial({visible:false})];
 const [green,eyes,black,pad,indicator,invisible]=materials;
 function ball(parent,x,y,z,sx,sy,sz,mat){const q=new T.Mesh(sphere,mat);q.position.set(x,y,z);q.scale.set(sx,sy,sz);parent.add(q);return q;}
 const stand=new T.Mesh(standGeo,pad);stand.position.y=.045;root.add(stand);
 ball(body,0,.38,0,.47,.34,.31,green);
 for(const side of [-1,1]){ball(body,side*.25,.64,.01,.23,.22,.22,green);ball(body,side*.25,.65,.183,.14,.148,.085,eyes);ball(body,side*.25,.65,.253,.105,.108,.056,black);const bow=new T.Mesh(bowGeo,black);bow.position.set(side*.135,.20,.27);bow.rotation.z=side*Math.PI/2;bow.scale.set(.86,1,.50);body.add(bow);}
 ball(body,0,.20,.31,.063,.064,.055,black);
 const light=ball(root,.46,.84,0,.060,.060,.060,indicator);
 const label=roleBadge(root,'小跳蛙 · CEO 助理',0,1.04,0,'#b8eb56');label.scale.set(1.52,.31,1);
 const marker=new T.Mesh(markerGeo,invisible);marker.position.y=.55;marker.userData.officeAssistant=true;root.add(marker);
 return {marker,root,update(state,now,fixed,heading){const m=assistantMotion(state,now,fixed);body.scale.set(m.scaleX,m.scaleY,m.scaleX);body.position.y=.07+m.hop;root.rotation.y=heading;indicator.color.set(m.tone);return m.animated;},dispose(){for(const g of [sphere,bowGeo,standGeo,markerGeo])g.dispose();for(const m of materials)m.dispose();}};
}
