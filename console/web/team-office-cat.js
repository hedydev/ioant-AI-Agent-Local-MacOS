// Decorative office pet. No synthetic employee, messages or tool calls.
const choose=(rows,rng)=>rows[Math.min(rows.length-1,Math.floor(rng()*rows.length))];
export function createOfficeCatDirector(L,{rng=Math.random}={}){
 const home={x:L.lounge.x-.9,z:L.lounge.z+.9},window={x:L.w/2-.72,z:-L.depth/2+.67};
 const route=[home,{x:0,z:L.depth/2-1.3},{x:L.w/2-.72,z:1.1},window];
 let pos={...home},goal=home,last=null,until=0,mode='nap',visitor=null,heading=0;
 return ({now,fixed=false,guests=[]})=>{
  if(fixed){last=null;return {...home,mode:'nap',moving:false,heading:0,visitor:null};}
  const dt=last===null?0:Math.min(.09,Math.max(0,(now-last)/1000));last=now;
  if(visitor&&!guests.some(g=>g.id===visitor)){visitor=null;until=0;}
  if(!until||now>=until){
   const near=guests.filter(g=>Math.abs(g.x-pos.x)<3.0&&Math.abs(g.z-pos.z)<2.5);
   mode=choose(near.length?['watch','nap','walk','visit','walk']:['watch','nap','walk','walk'],rng);visitor=null;
   if(mode==='visit'){
    const guest=choose(near,rng);visitor=guest.id;goal={x:guest.x+.62,z:guest.z+.35};
   }else goal=mode==='watch'?window:mode==='nap'?home:choose(route.filter(p=>Math.hypot(p.x-pos.x,p.z-pos.z)>.55),rng)??home;
   until=now+6200+rng()*7300;
  }
  const dx=goal.x-pos.x,dz=goal.z-pos.z,dist=Math.hypot(dx,dz),moving=dist>.08;
  if(moving){const travel=Math.min(dist,dt*(mode==='visit'?1.05:1.26));heading=Math.atan2(dx,dz);pos={x:pos.x+dx/dist*travel,z:pos.z+dz/dist*travel};}
  const target=guests.find(g=>g.id===visitor);
  const interacting=!moving&&target&&Math.hypot(pos.x-target.x,pos.z-target.z)<1.1;
  if(interacting)heading=Math.atan2(target.x-pos.x,target.z-pos.z);
  return {...pos,mode,moving,heading,visitor:interacting?visitor:null};
 };
}
export function buildOfficeCat(T,scene,L,box){
 const cat=new T.Group();scene.add(cat);
 const coat='#c8894e',dark='#9b5f43',cream='#f5d4a5';
 const body=box(cat,.35,.27,.51,0,.30,0,coat);
 const torso=box(cat,.29,.26,.16,0,.31,.18,cream);
 const head=new T.Group();head.position.set(0,.43,.305);cat.add(head);
 box(head,.32,.28,.26,0,0,0,coat);
 for(const x of [-.108,.108]){
  const ear=box(head,.082,.145,.077,x,.161,-.023,dark);ear.rotation.z=x*1.8;
  box(head,.034,.038,.018,x*.66,.01,.137,'#283243');
 }
 box(head,.07,.04,.028,0,-.052,.145,cream);
 const paws=[];for(const x of [-.108,.108])for(const z of [-.16,.15])paws.push(box(cat,.086,.20,.082,x,.118,z,cream));
 const tail=new T.Group();tail.position.set(0,.29,-.21);cat.add(tail);
 const t=box(tail,.074,.075,.37,0,.08,-.145,dark);t.rotation.x=.50;
 box(tail,.08,.08,.10,0,.16,-.29,cream);
 const director=createOfficeCatDirector(L);
 return (now,fixed,guests)=>{
  const p=director({now,fixed,guests}),nap=!p.moving&&p.mode==='nap',phase=fixed?0:now/100;
  cat.position.set(p.x,nap?-.045:p.moving ? .014*Math.abs(Math.sin(phase)):0,p.z);cat.rotation.y=p.heading;
  body.scale.y=nap ? .17:.27;torso.visible=!nap;head.position.y=nap ? .21:.43;
  head.rotation.x=nap ? .18:p.visitor?-.23:0;tail.rotation.y=fixed?0:Math.sin(now/340)*.32;
  for(const [i,leg] of paws.entries()){leg.visible=!nap;leg.rotation.x=p.moving?Math.sin(phase+(i===0||i===3?0:Math.PI))*.55:0;}
  return p;
 };
}
