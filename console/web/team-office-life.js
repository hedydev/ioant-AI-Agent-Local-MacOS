export const MAX_OFFICE_ZOOM=5.5;
// A separate visual director: verified team states are inputs, never produced here.
export function officeRoleLabel(role) {
 return ({lead:'技术负责人',developer:'开发工程师',qa:'QA 测试',devops:'运维',designer:'设计',reviewer:'评审',writer:'文档',product:'产品'})[role]??'项目员工';
}
export const officePlaced=m=>m?.onboarded!==false&&m?.state!=='unbound'&&m?.state!=='replacement_pending'&&m?.state!=='handoff_pending';
export function officeMeetingPlan(pairs,point,eligible){
 const result=new Map();let group=0;
 for(const pair of pairs??[]){
  const {from,to}=pair;if(!eligible.has(from.id)||!eligible.has(to.id)||result.has(from.id)||result.has(to.id))continue;
  const g=group++,base=g<3?{x:point.x+(g-1)*.63,z:point.z}:{x:point.x+(g%2?1:-1)*1.28,z:point.z+1.30+Math.floor((g-3)/2)*.70};
  for(const [m,side,other] of [[from,1,to],[to,-1,from]])result.set(m.id,{x:base.x,z:base.z+side*.65,face:side===1?Math.PI:0,c:'meet',peer:other.id});
 }
 return result;
}
export function officeIdleDestination({seed,now,L,home,persona}){
 const offset=seed*22000,span=26000+seed*14000,index=Math.floor((now+offset)/span),elapsed=(now+offset)%span;
 if(elapsed<9000)return {...home,face:Math.PI,c:'desk',behavior:'look'};
 const preferences={calm:[0,0,1,2,3],outgoing:[2,3,2,1,0],focused:[1,0,1,2,3],playful:[3,2,3,1,0],thoughtful:[0,0,3,2,1],curious:[3,3,1,2,0]};
 const options=[...(preferences[persona?.personality]??[0,1,2,3])];
 for(const hobby of persona?.hobbies??[]){const priority=({coffee:1,reading:0,music:0,plants:3,snacks:2,walking:3})[hobby];if(priority!==undefined)options.push(priority,priority);}
 const code=options[(Math.floor(seed*811)+index)%options.length];
 if(code===0)return {x:L.lounge.x+.66,z:L.lounge.z+.57,face:Math.PI,c:'lounge',behavior:'rest'};
 if(code===1)return {x:L.lounge.x-1.26,z:L.lounge.z+.68,face:0,c:'drink',behavior:'drink'};
 if(code===2)return {x:L.lounge.x-.58,z:L.lounge.z+.26,face:Math.PI,c:'snack',behavior:'snack'};
 return {x:L.entrance.x+.40,z:L.entrance.z-.83,face:.5,c:'walk',behavior:'look'};
}
export function bindOfficeOrbit(canvas,changed){
 let azimuth=Math.atan2(16,19),elevation=Math.atan2(17,Math.hypot(16,19)),panX=0,panZ=0,zoom=1,drag=false,centroid=null,view={span:18,height:600,limit:10};
 const start={azimuth,elevation};const tracked=new Map(),limit=(n,a,b)=>Math.max(a,Math.min(b,n));
 function update(){changed();}
 function snapshot(){
  const list=[...tracked.values()];
  if(!list.length)return null;
  if(list.length===1)return {x:list[0].x,y:list[0].y,d:0};
  return {x:(list[0].x+list[1].x)/2,y:(list[0].y+list[1].y)/2,d:Math.hypot(list[0].x-list[1].x,list[0].y-list[1].y)};
 }
 function pan(dx,dy){
  const amount=view.span/Math.max(1,view.height)/zoom,theta=azimuth,groundY=dy/Math.max(.35,Math.sin(elevation));
  panX=limit(panX+(-dx*Math.cos(theta)-groundY*Math.sin(theta))*amount,-view.limit,view.limit);
  panZ=limit(panZ+(dx*Math.sin(theta)-groundY*Math.cos(theta))*amount,-view.limit,view.limit);
 }
 canvas.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.addEventListener('pointerdown',e=>{
  if(!tracked.size)drag=false;
  tracked.set(e.pointerId,{x:e.clientX,y:e.clientY,mode:e.button===2||e.shiftKey||e.pointerType==='touch'&&zoom>1.1?'pan':'orbit'});
  try{canvas.setPointerCapture(e.pointerId);}catch{}
  centroid=snapshot();
 });
 canvas.addEventListener('pointermove',e=>{
  const prev=tracked.get(e.pointerId);if(!prev)return;
  const dx=e.clientX-prev.x,dy=e.clientY-prev.y;
  if(!drag&&tracked.size===1&&Math.abs(dx)+Math.abs(dy)<4)return;
  drag=true;tracked.set(e.pointerId,{...prev,x:e.clientX,y:e.clientY});
  const next=snapshot();
  if(tracked.size>1&&centroid){
   if(centroid.d>0&&next.d>0)zoom=limit(zoom*next.d/centroid.d,.65,MAX_OFFICE_ZOOM);
   pan(next.x-centroid.x,next.y-centroid.y);
  }else if(prev.mode==='pan'||e.pointerType==='touch'&&zoom>1.1)pan(dx,dy);
  else{azimuth-=dx*.008;elevation=limit(elevation+dy*.006,.38,1.14);}
  centroid=next;update();
 });
 for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>{tracked.delete(e.pointerId);centroid=snapshot();});
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=limit(zoom*Math.exp(-e.deltaY*.0015),.65,MAX_OFFICE_ZOOM);update();},{passive:false});
 return {
  suppressClick:(e)=>{if(!e.detail)return false;const skip=drag;drag=false;return skip;},
  read:()=>({azimuth,elevation,panX,panZ,zoom}),
  setView(next){if(Number.isFinite(next?.span)&&Number.isFinite(next?.height)&&Number.isFinite(next?.limit)&&next.span>0&&next.height>0&&next.limit>0){view={...next};panX=limit(panX,-view.limit,view.limit);panZ=limit(panZ,-view.limit,view.limit);}},
  zoomBy(n){zoom=limit(zoom+n,.65,MAX_OFFICE_ZOOM);update();},
  reset(){({azimuth,elevation}=start);panX=panZ=0;zoom=1;update();}
 };
}
