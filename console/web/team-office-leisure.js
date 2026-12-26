// Per-employee leisure state. Actual tasks and messages are never inferred here.
const far=(a,b)=>!a||Math.hypot(a.x-b.x,a.z-b.z)>.53;
const near=(a,b)=>!!a&&Math.hypot(a.x-b.x,a.z-b.z)<.10;
const hashed=id=>{let n=2166136261;for(const c of String(id))n=Math.imul(n^c.codePointAt(0),16777619);return n>>>0;};
function rng(seed){let n=seed||1423;return ()=>{n^=n<<13;n^=n>>>17;n^=n<<5;return (n>>>0)/4294967296;};}
const ranges={rest:[11000,23000],sleep:[17500,30500],phone:[8900,17500],reading:[14500,26000],drink:[4600,9500],snack:[5800,12500],meeting_idle:[6700,16500],walking:[3500,7500],movie:[11000,21000],game:[8000,16000]};
export function officeLeisureSpots(L,meetingActive){
 const {x,z}=L.lounge;
 const spots=[];
 for(const side of [-1,1])for(let i=-1;i<=1;i++){
  const activity=side===1&&i===0?'sleep':side===-1&&i===1?'phone':'rest';
  spots.push({id:'sofa:'+side+':'+i,x:x+.64+i*.42,z:z+side*.84,face:side===1?Math.PI:0,c:'lounge',behavior:activity,activity,seatHeight:.27});
 }
 spots.push({id:'reading-chair',x:x-1.33,z:z-.62,face:.95,c:'lounge',behavior:'reading',activity:'reading',seatHeight:.26},
  {id:'tea',x:x-1.38,z:z+.48,face:0,c:'drink',behavior:'drink',activity:'drink'},
  {id:'snacks',x:x-.52,z:z+.33,face:Math.PI,c:'snack',behavior:'snack',activity:'snack'},
  {id:'stretch',x:L.entrance.x+.86,z:L.entrance.z-1.43,face:.8,c:'walk',behavior:'look',activity:'walking'});
 if(L.entertainment){const e=L.entertainment;for(const i of [-1,1])spots.push({id:'cinema:'+i,x:e.x-.87+i*.32,z:e.z+.46,face:Math.PI,c:'entertainment',behavior:'movie',activity:'movie',seatHeight:.27});spots.push({id:'gaming',x:e.x+1.02,z:e.z+.46,face:Math.PI,c:'entertainment',behavior:'game',activity:'game',seatHeight:.27});}
 if(!meetingActive)for(const side of [-1,1])for(const i of [-1,0,1]){
  spots.push({id:'meeting:'+side+':'+i,x:L.meeting.x+i*.64,z:L.meeting.z+side*.82,face:side===1?Math.PI:0,c:'meeting_idle',behavior:'rest',activity:'meeting_idle',seatHeight:.32});
 }
 return spots;
}
function optionWeight(option,persona){
 const a=option.activity,h=new Set(persona?.hobbies??[]),p=persona?.personality;
 let w=({rest:1,sleep:.72,phone:1.1,reading:1.0,drink:2.1,snack:1.75,meeting_idle:.33,walking:1.50,movie:.9,game:1.15})[a]??1;
 if(a==='drink'&&h.has('coffee')||a==='snack'&&h.has('snacks')||a==='reading'&&h.has('reading')||a==='walking'&&(h.has('walking')||h.has('plants')))w*=2.5;
 if((p==='calm'||p==='thoughtful')&&['rest','sleep','reading'].includes(a)||p==='outgoing'&&a==='meeting_idle'||p==='playful'&&['phone','walking'].includes(a))w*=1.6;
 return w;
}
export function createOfficeLeisureDirector({random=Math.random,departureSpacingMs=1550}={}){
 const rows=new Map(),leases=new Map(),cooldown=new Map();let nextDeparture=0;
 const release=(r,now)=>{
  const key=r.spot?.id;if(key&&leases.get(key)===r.id){leases.delete(key);cooldown.set(key,now+1350);}
 };
 function prune(ids,now){
  for(const [id,row] of rows)if(!ids.has(id)){release(row,now);rows.delete(id);}
  for(const [id,t] of cooldown)if(now>=t)cooldown.delete(id);
 }
 function homeGoal(home){return {...home,face:Math.PI,c:'desk',behavior:'look'};}
 function sample(m,{now,L,home,position,enabled,meetingActive}){
  let r=rows.get(m.id);
  if(!enabled){
   if(r){release(r,now);rows.delete(m.id);}
   return homeGoal(home);
  }
  if(!r){
   const rando=rng((hashed(m.id)^Math.floor(random()*4294967296))>>>0);
   r={id:m.id,random:rando,mode:'home',due:now+6400+rando()*18500,last:null,spot:null,visitDeadline:null};
   rows.set(m.id,r);
  }
  if(r.mode==='return'){
   if(r.spot&&far(position,r.spot)){release(r,now);r.spot=null;}
   if(near(position,home)){
    release(r,now);r.spot=null;r.mode='home';r.due=now+13000+r.random()*21000;
   }
   return homeGoal(home);
  }
  if(r.mode==='visit'){
   const forbidden=meetingActive&&r.spot.activity==='meeting_idle';
   const arrived=near(position,r.spot);
   if(arrived&&!r.visitDeadline){
    const [lo,hi]=ranges[r.spot.activity];r.visitDeadline=now+lo+r.random()*(hi-lo);
   }
   if(forbidden||r.visitDeadline&&now>=r.visitDeadline||!r.visitDeadline&&now-r.departed>19000){
    r.last=r.spot.activity;r.mode='return';return homeGoal(home);
   }
   return r.spot;
  }
  if(now<r.due||!near(position,home))return homeGoal(home);
  if(now<nextDeparture){r.due=nextDeparture+420+r.random()*3300;return homeGoal(home);}
  if(r.random()<.24){r.due=now+4500+r.random()*11500;return homeGoal(home);}
  const choices=officeLeisureSpots(L,meetingActive).filter(s=>!leases.has(s.id)&&now>=(cooldown.get(s.id)??0));
  if(!choices.length){r.due=now+5500+r.random()*12000;return homeGoal(home);}
  const weighted=choices.map(s=>[s,optionWeight(s,m.persona)*(r.last===s.activity ? .17:1)*(leases.size&&s.activity==='walking'?1.08:1)]);
  let pick=r.random()*weighted.reduce((n,[,w])=>n+w,0),spot=weighted.at(-1)[0];
  for(const [s,w] of weighted){pick-=w;if(pick<=0){spot=s;break;}}
  r.spot=spot;r.mode='visit';r.departed=now;r.visitDeadline=null;leases.set(spot.id,m.id);
  nextDeparture=now+departureSpacingMs+r.random()*1100;
  return spot;
 }
 return {sample,prune,reset(){rows.clear();leases.clear();cooldown.clear();nextDeparture=0;}};
}

// The CEO assistant is a scene-only actor. Its leisure animation is cosmetic,
// never a claim of work or a reservation of an employee seat.
export function assistantOfficeSpots3D(L){
 const x=L.meeting.x-2.51,front=L.depth/2;
 // Separate room extension, attached to the original entrance aisle.
 const room={x,z:front+1.70,w:3.48,d:3.40,doorZ:front};
 const home={id:'home',x,z:front+1.75,behavior:'rest'};
 return {room,home,desk:{x:home.x-.57,z:home.z,face:Math.PI/2},visits:[
  {id:'observe',x,z:-front+3.55,behavior:'observe'},
  {id:'lounge',x,z:front-1.78,behavior:'rest'},
  {id:'stretch',x,z:front-3.15,behavior:'stretch'},
  {id:'walk',x,z:0,behavior:'look'},
  {id:'coffee',x,z:front+.65,behavior:'coffee'}]};
}
export function assistantOfficeSpots2D(l){
 const height=l.officeHeight??l.height,y=height-218,left=l.pad+34,right=l.w-l.pad-34;
 const room={x:l.pad,y:height-330,w:l.w-2*l.pad,h:238};
 const home={id:'home',x:l.w/2-22,z:y,behavior:'rest'};
 return {room,home,desk:{x:home.x+35,z:y-8},visits:[
  {id:'observe',x:left,z:y+49,behavior:'observe'},
  {id:'lounge',x:right,z:y+49,behavior:'rest'},
  {id:'stretch',x:left,z:y+17,behavior:'stretch'},
  {id:'walk',x:right,z:y+18,behavior:'look'},
  {id:'coffee',x:(home.x+right)/2,z:y+53,behavior:'coffee'}]};
}
export function createAssistantWander({random=Math.random,speed=.85,clearance=.62}={}){
 let position=null,target=null,lastAt=0,due=0,lastVisit=null,layout='',phase=0,previousState='',coffeeAt=0;
 const stayHome=state=>state!=='idle';
 function sample({state,now,spots,fixed=false,neighbors=[]}){
  const {home,visits}=spots,key=JSON.stringify([home,visits]),dt=Math.min(.15,Math.max(0,(now-lastAt)/1000));
  if(!position||key!==layout||now<lastAt||fixed){position={x:home.x,z:home.z};target=home;due=now+1400+random()*2200;layout=key;phase=0;lastVisit=null;coffeeAt=now+1400;}
  lastAt=now;
  if(stayHome(state)){target=home;due=now+1800;}
  else if(stayHome(previousState))due=now+800+random()*1600;
  previousState=state;
  if(state==='paused')return {...position,heading:0,phase,moving:false,behavior:'rest',atHome:Math.hypot(position.x-home.x,position.z-home.z)<clearance*.12};
  const gap=()=>Math.hypot(target.x-position.x,target.z-position.z);
  // A random next destination is chosen after arriving and remaining briefly.
  if(!fixed&&!stayHome(state)&&gap()<clearance*.1&&now>=due){const valid=[...visits,home].filter(s=>s.id!==target.id&&s.id!==lastVisit&&(s.behavior!=='coffee'||now>=coffeeAt));const options=valid.length?valid:[home];lastVisit=target.id;target=options[Math.min(options.length-1,Math.floor(random()*options.length))];due=Infinity;if(target.behavior==='coffee')coffeeAt=now+35000+random()*35000;}
  const dx=target.x-position.x,dz=target.z-position.z,d=Math.hypot(dx,dz),heading=d>0?Math.atan2(dx,dz):0;
  let moving=false,blocked=false;
  if(!fixed&&d>clearance*.04){const travel=Math.min(d,dt*speed),nx=position.x+dx/d*travel,nz=position.z+dz/d*travel;
   blocked=neighbors.some(n=>Math.hypot(n.x-nx,n.z-nz)<clearance&&Math.hypot(n.x-nx,n.z-nz)<Math.hypot(n.x-position.x,n.z-position.z));
   if(!blocked){position={x:nx,z:nz};phase+=travel/clearance*5; moving=travel>clearance*.002;}
  }
  if(gap()<clearance*.1){if(due===Infinity)due=now+(target.behavior==='coffee'?5200+random()*3500:2300+random()*4800);}
  const arrived=gap()<clearance*.1;
  const behavior=moving?'walking':blocked?'yield':stayHome(state)?state==='working'?'work':state==='waiting'||state==='queued'?'wait':'rest':arrived?target.behavior:'look';
  return {...position,heading,phase,moving,behavior,atHome:Math.hypot(position.x-home.x,position.z-home.z)<clearance*.12};
 }
 return {sample,reset(){position=null;target=null;layout='';previousState='';lastAt=0;}};
}
