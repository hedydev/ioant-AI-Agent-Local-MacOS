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
