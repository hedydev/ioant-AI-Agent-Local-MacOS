// Grounded gait: never treat a visual position as new task or message evidence.
const TAU=Math.PI*2;
const turn=(a,b,max)=>{
 const d=Math.atan2(Math.sin(b-a),Math.cos(b-a));
 return a+Math.max(-max,Math.min(max,d));
};
const len=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const same=(a,b)=>len(a,b)<.035;
export function officeFootpath(from,goal,L){
 const startDesk=from.c==='desk',endDesk=goal.c==='desk';
 const target={x:goal.x,z:goal.z};
 // Entertainment is beyond the former east boundary. Route around the
 // lounge along its rear aisle before crossing the dedicated doorway.
 const e=L?.entertainment,wasEntertainment=e&&(from.c==='entertainment'||from.x>L.w/2+.04),toEntertainment=e&&goal.c==='entertainment';
 if(e&&(wasEntertainment||toEntertainment)&&!(wasEntertainment&&toEntertainment)){
  const gate=e.entrance,inside={x:e.x,z:gate.z},aisle=L.meeting.x-2.51;
  const depart={x:from.x,z:from.z+(startDesk?.46:0)},arrive={x:goal.x,z:goal.z+(endDesk?.43:0)};
  const common={x:aisle,z:gate.z};
  const points=toEntertainment?[depart,{x:aisle,z:depart.z},common,gate,inside,target]:[inside,gate,common,{x:aisle,z:arrive.z},arrive,target];
  return points.filter((p,i)=>!same(p,i?points[i-1]:from));
 }
 if(from.c===goal.c||!(startDesk||endDesk)||!L?.meeting)return [target];
 const aisle=L.meeting.x-2.51;
 const depart={x:from.x,z:from.z+(startDesk ? .46:0)}, arrive={x:goal.x,z:goal.z+(endDesk ? .43:0)};
 const points=[depart,{x:aisle,z:depart.z},{x:aisle,z:arrive.z},arrive,target];
 return points.filter((p,i)=>!same(p,i?points[i-1]:from));
}
export function advanceOfficeWalk(previous,at,goal,now,L,{fixed=false,heading=goal.face??0}={}){
 const target={x:goal.x,z:goal.z},key=JSON.stringify([goal.c,goal.x,goal.z]);
 if(fixed||!previous){
  const x=target.x,z=target.z;
  return {x,z,y:goal.seatHeight??(goal.c==='desk'||goal.behavior==='rest' ? .27:0),heading:goal.face??heading,at:now,phase:0,
   key,path:[],fromKind:goal.c,speed:0,started:now,active:false,walking:false};
 }
 const dt=Math.min(.10,Math.max(0,(now-previous.at)/1000)),changed=previous.key!==key;
 let path=changed?officeFootpath({...at,c:previous.fromKind},goal,L):previous.path;
 const fromKind=previous.fromKind;
 let x=at.x,z=at.z,face=previous.heading,speed=previous.speed,phase=previous.phase;
 const started=changed?now:previous.started;
 if(path[0]&&same({x,z},path[0]))path=path.slice(1);
 const active=path.length>0;
 const aim=path[0];
 let traveled=0;
 if(aim){
  const dx=aim.x-x,dz=aim.z-z,d=Math.hypot(dx,dz),direction=Math.atan2(dx,dz);
  face=turn(face,direction,dt*8);
  const angle=Math.abs(Math.atan2(Math.sin(direction-face),Math.cos(direction-face)));
  const permitted=now-started>(fromKind==='desk'?190:90)&&angle<.82;
  const targetSpeed=permitted?Math.min(2.75,Math.max(.58,d*5)):0;
  speed+=Math.max(-dt*8,Math.min(dt*5,targetSpeed-speed));
  traveled=permitted?Math.min(d,Math.max(0,speed*dt)):0;
  if(d>0){x+=dx*traveled/d;z+=dz*traveled/d;}
  phase=(phase+traveled*12)%TAU;
 }else{
  face=turn(face,goal.face??heading,dt*8);speed=0;
 }
 const seat=active?0:goal.seatHeight??(goal.c==='desk'||goal.behavior==='rest' ? .27:0);
 const y=previous.y+(seat-previous.y)*Math.min(1,dt*9);
 return {x,z,y,heading:face,at:now,phase,key,path,fromKind:active?fromKind:goal.c,speed,started,active,walking:traveled>.003};
}
