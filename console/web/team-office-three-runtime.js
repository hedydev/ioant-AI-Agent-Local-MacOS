import {advanceOfficeWalk} from './team-office-walking.js';
import {createOfficeLeisureDirector} from './team-office-leisure.js';
import {bindOfficeOrbit,officeMeetingPlan} from './team-office-life.js';
import * as T from './three.module.min.js';
import {createOfficeWorld} from './team-office-three-world.js';

const sleepBand=(v,a,b)=>Math.max(a,Math.min(b,v));
export function createThreeOffice({stage,onMember,onStereo,onHealth,onAssistant,onFallback,onRedraw=()=>{}}){
 const canvas=document.createElement('canvas');canvas.className='office-three-canvas';canvas.setAttribute('aria-label','三维办公室。滚轮或双指缩放，放大后单指移动；桌面右键或Shift拖动。点击员工打开工作聊天。');canvas.tabIndex=0;
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
 const world=createOfficeWorld(T),camera=new T.OrthographicCamera(-1,1,1,-1,.1,180),ray=new T.Raycaster(),pointer=new T.Vector2();
 let model=null,key='',idleProject=null,width=0,height=0,disabled=false,disposed=false;
 const leisure=createOfficeLeisureDirector();
 const orbit=bindOfficeOrbit(canvas,onRedraw);
 const resize=()=>{
  const w=Math.floor(stage.clientWidth),h=Math.floor(stage.clientHeight);
  if(w<1||h<1)return false;
  if(w!==width||h!==height){width=w;height=h;renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2,Math.sqrt(3500000/(w*h))));renderer.setSize(w,h,false);}
  canvas.dataset.officeSkyAspect=String(model.sky.resize(w,h));
  const aspect=w/h,o=model.L.outer,R=Math.hypot(16,17,19);
  const projected=o.side*Math.SQRT2,span=Math.max(projected/aspect,projected*Math.sin(orbit.read().elevation)+3.2)*1.08;
  orbit.setView({span,height:h,limit:o.side/2+2.5});
  const {zoom,azimuth,elevation,panX,panZ}=orbit.read();
  const labelFactor=Math.min(1,2.25/zoom);if(model.labelZoom!==labelFactor){model.labelZoom=labelFactor;for(const {sprite,base} of model.labelSprites)sprite.scale.copy(base).multiplyScalar(labelFactor);}
  camera.left=-span*aspect/(2*zoom);camera.right=-camera.left;camera.top=span/(2*zoom);camera.bottom=-camera.top;
  const x=R*Math.cos(elevation)*Math.sin(azimuth),z=R*Math.cos(elevation)*Math.cos(azimuth);
  const centerZ=panZ+o.z,centerX=panX+o.x;camera.position.set(centerX+x,R*Math.sin(elevation),centerZ+z);camera.lookAt(centerX,.4,centerZ);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  model.walls.left.visible=x>-.8;model.walls.rear.visible=z>-.8;
  canvas.dataset.officeBounds=[o.side,o.x,o.z,span].map(v=>v.toFixed(3)).join(',');canvas.dataset.officeCamera=[azimuth,elevation,panX,panZ,zoom].map(x=>x.toFixed(3)).join(',');
  return true;
 };
 const hand=(evt)=>{
  if(disabled||!model)return null;const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return null;
  pointer.set((evt.clientX-r.left)*2/r.width-1,1-(evt.clientY-r.top)*2/r.height);
  ray.setFromCamera(pointer,camera);
  return ray.intersectObjects([...model.actors.values()].map(a=>a.marker).concat(model.stereo,model.assistant.root.visible?[model.assistant.marker,model.assistant.deskMarker]:[],model.walls.rear.visible?[model.healthBoard]:[]),false).map(x=>x.object.userData).find(x=>x.employeeId||x.officeStereo||x.officeHealth||x.officeAssistant)??null;
 };
 canvas.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')canvas.style.cursor=hand(e)?'pointer':'default';});
 canvas.addEventListener('click',e=>{if(orbit.suppressClick(e))return;const hit=hand(e);if(hit?.officeAssistant)onAssistant?.();else if(hit?.officeHealth)onHealth?.();else if(hit?.officeStereo)onStereo?.();else if(hit?.employeeId)onMember(hit.employeeId);});
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(!disposed){disabled=true;onFallback();}});

 return {
  render({staff,pairs,theme,now,fixed,projectKey,music=false,rain=null,health=[],assistant=null}){
   if(disabled)return null;
   const signature=JSON.stringify([projectKey,theme,staff.map(m=>[m.id,m.role,m.persona,m.onboarded,m.state==='unbound'||m.state==='handoff_pending'||m.state==='replacement_pending'])]);
   if(signature!==key){model?.dispose();model=world.build(staff,theme);key=signature;}
   if(!resize())return null;
   if(idleProject!==projectKey){idleProject=projectKey;leisure.reset();}
   leisure.prune(new Set(staff.map(m=>m.id)),now);
   const around=officeMeetingPlan(pairs,model.L.meeting,new Set([...model.actors].filter(([,a])=>!a.reception).map(([id])=>id)));
   let keep=false,meetingActors=0,walkingActors=0,typingActors=0,litDeskScreens=0,movieGuests=0,gameGuests=0;
   for(const m of staff){
    const a=model.actors.get(m.id);if(!a)continue;
    const idle=m.state==='idle'&&!a.reception&&!around.has(m.id)&&!fixed;
    const leisureGoal=leisure.sample(m,{now,L:model.L,home:a.home,position:a.shell.position,enabled:idle,meetingActive:around.size>0});
    const goal=a.reception?{...a.home,face:.35,c:'reception'}:
     around.get(m.id)??leisureGoal;
    const move=a.last=advanceOfficeWalk(a.last,a.shell.position,goal,now,model.L,{fixed,heading:a.shell.rotation.y});
    a.shell.position.x=move.x;a.shell.position.z=move.z;a.shadow.position.x=move.x;a.shadow.position.z=move.z;
    a.shell.rotation.y=move.heading+(idle&&!fixed&&!move.active ? .14*Math.sin(now/1400+a.seed):0);
    const talk=goal.c==='meet',work=m.state==='working'&&goal.c==='desk'&&!m.inConversation,rest=goal.behavior==='rest';
    const useCup=!move.active&&!fixed&&['drink','snack'].includes(goal.behavior);
    const usePhone=!move.active&&!fixed&&goal.behavior==='phone';
    const watching=idle&&!move.active&&goal.behavior==='movie',gaming=idle&&!move.active&&goal.behavior==='game';if(watching)movieGuests++;if(gaming)gameGuests++;a.controller.visible=gaming;
    a.shell.rotation.x=!move.active&&goal.behavior==='sleep'?-.17:0;
    a.phone.visible=usePhone;
    a.shell.position.y=move.y+(move.walking ? .011*Math.abs(Math.sin(move.phase)):0);
    if(move.walking)walkingActors++;
    a.shell.scale.setScalar(['unbound','unknown','uncertain'].includes(m.state) ? .93:1);
    for(let i=0;i<2;i++){
     const stride=fixed?0:Math.sin((move.walking?move.phase:now/125)+a.seed+(i===0?0:Math.PI));
     a.legs[i].rotation.x=move.walking?stride*.49:0;
     a.arms[i].rotation.x=move.walking ? -stride*.45 : work ? -.5+stride*.20 : talk&&!fixed ? stride*.17 : gaming?-.84+stride*.08:(useCup||usePhone)&&i===1 ? -.96+stride*.15:0;
    }
    const seated=goal.c==='desk'&&!move.active&&!a.reception;
    if(model.updateDeskScreen(m.id,seated))litDeskScreens++;
    const typing=work&&seated;
    if(a.typing.update(typing,now,fixed,{keyY:.63-a.shell.position.y,keyReach:.39}))typingActors++;
    for(const arm of a.arms)arm.visible=!typing;
    a.cup.visible=useCup;
    const peer=talk?model.actors.get(goal.peer):null,peerGoal=peer&&around.get(goal.peer);
    const peerReady=peerGoal&&Math.hypot(peer.shell.position.x-peerGoal.x,peer.shell.position.z-peerGoal.z)<.09;
    a.bubble.visible=Boolean(talk&&!move.active&&peerReady&&!peer.last?.active);
    const toolAge=Date.now()-(m.toolAt??0);
    a.toolBadge.visible=!a.reception&&!a.bubble.visible&&toolAge>=0&&toolAge<16000;
    const moodWindow=Math.floor((now+a.seed*9000)/9500),chance=Math.sin(moodWindow*242.33+a.seed*901.47)*18437.49;
    const roll=chance-Math.floor(chance);
    const mood=music&&idle&&!move.active&&!a.toolBadge.visible&&!a.bubble.visible?(roll<.13?'sing':roll<.30?'happy':null):null;
    if(mood==='sing')a.shell.rotation.x=.025*Math.sin(now/165+a.seed*10);
    a.setLeisure(!mood&&!move.active&&idle&&!a.toolBadge.visible&&!a.bubble.visible?goal.activity:null);
    a.setMood(mood);
    if(a.bubble.visible)meetingActors++;
    keep ||= a.toolBadge.visible;
    keep ||= !fixed&&(idle||work||talk||move.active);
   }
   canvas.dataset.officeLitDeskScreens=String(litDeskScreens);
   canvas.dataset.officeDeskSlots=String(model.L.desks.length);
   canvas.dataset.officeReceptionActors=String(model.L.reception.length);
   canvas.dataset.officeMeetingActors=String(meetingActors);
   canvas.dataset.officeWalkingActors=String(walkingActors);canvas.dataset.officeTypingActors=String(typingActors);
   canvas.dataset.officeMovieGuests=String(movieGuests);canvas.dataset.officeGameGuests=String(gameGuests);canvas.dataset.officeEntertainmentFrame=String(model.updateEntertainment({movie:movieGuests,game:gameGuests},now,fixed));
   const catGuests=[];
   if(!fixed)for(const m of staff){
    const actor=model.actors.get(m.id);
    if(m.state==='idle'&&m.onboarded&&!around.has(m.id)&&actor&&!actor.last?.active)
     catGuests.push({id:m.id,x:actor.shell.position.x,z:actor.shell.position.z});
   }
   const cat=model.cat(now,fixed,catGuests);
   if(cat.visitor){const a=model.actors.get(cat.visitor);if(a&&!a.last?.active){
    a.shell.rotation.y=Math.atan2(cat.x-a.shell.position.x,cat.z-a.shell.position.z);
    a.arms[1].rotation.x=-.46+.12*Math.sin(now/160);
   }}
   keep ||= !fixed;
   canvas.dataset.officeCat=cat.mode;
   canvas.dataset.officeSpotlights=String(model.spotlights);
   canvas.dataset.officeSkyRain=String(model.sky.paintWeather(rain));
   canvas.dataset.officeRainWindows=String(model.walls.rainWindows);
   model.updateHealth(health,now,fixed);
   model.assistant.root.visible=model.assistant.room.visible=model.assistant.desk.visible=Boolean(assistant);if(assistant){model.assistant.setDisplayName(assistant.displayName);canvas.dataset.officeAssistantName=assistant.displayName;const pose=model.assistant.update(assistant.sceneState??assistant.state,now,fixed,orbit.read().azimuth,[...model.actors.values()].map(a=>({x:a.shell.position.x,z:a.shell.position.z})));keep ||= pose.animated;canvas.dataset.officeAssistantBehavior=pose.behavior;canvas.dataset.officeAssistantTyping=String(pose.typing);canvas.dataset.officeAssistantScreen=String(pose.seated);canvas.dataset.officeAssistantLocation=[pose.x,pose.z].map(v=>v.toFixed(2)).join(',');const p=model.assistant.marker.getWorldPosition(new T.Vector3()).project(camera);canvas.dataset.officeAssistantState=assistant.state;canvas.dataset.officeAssistantPoint=[(1+p.x)/2,(1-p.y)/2].map(x=>x.toFixed(4)).join(',');const d=model.assistant.deskMarker.getWorldPosition(new T.Vector3()).project(camera);canvas.dataset.officeAssistantDeskPoint=[(1+d.x)/2,(1-d.y)/2].map(x=>x.toFixed(4)).join(',');}else{delete canvas.dataset.officeAssistantPoint;delete canvas.dataset.officeAssistantDeskPoint;delete canvas.dataset.officeAssistantScreen;}
   if(model.walls.rear.visible){
    const worldPoint=model.healthBoard.getWorldPosition(new T.Vector3()).project(camera);
    canvas.dataset.officeHealthPoint=[(1+worldPoint.x)/2,(1-worldPoint.y)/2].map(x=>x.toFixed(4)).join(',');
   }else delete canvas.dataset.officeHealthPoint;
   renderer.render(model.scene,camera);
   canvas.dataset.officeGeometry=String(renderer.info.render.triangles);canvas.dataset.officeTheme=theme;
   if(!canvas.isConnected){stage.prepend(canvas);stage.dataset.officeRenderer='three';}
   return {animated:keep};
  },
  zoomBy(change){orbit.zoomBy(change);},resetView(){orbit.reset();},
  dispose(){if(disposed)return;disposed=true;disabled=true;model?.dispose();world.dispose();renderer.dispose();canvas.remove();delete stage.dataset.officeRenderer;}
 };
}
