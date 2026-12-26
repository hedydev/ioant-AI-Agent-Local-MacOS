import test from 'node:test';import assert from 'node:assert/strict';
import {officeAssistantStatus,UNKNOWN_ASSISTANT} from '../console/web/team-ceo-workbench-ui.js';
import {assistantMotion,officeAssistantHit,assistantDeskHit,assistantCoffeeSip,assistantFloorPlanks,buildOfficeAssistant} from '../console/web/team-office-decor.js';
import {buildKeyboardTypingRig,keyboardTap} from '../console/web/team-office-voxel-kit.js';
import {officeLayout,officeEntertainmentVisitors} from '../console/web/team-office-scene.js';
import {createAssistantWander,assistantOfficeSpots2D,assistantOfficeSpots3D,officeLeisureSpots,createOfficeLeisureDirector} from '../console/web/team-office-leisure.js';
import {officePlan} from '../console/web/team-office-voxel-kit.js';
import * as T from '../console/web/three.module.min.js';
import {officeFootpath} from '../console/web/team-office-walking.js';
import {openCeoWorkbench} from '../console/ceo-workbench-store.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';
const runner={taskId:'BR-15',step:'test',state:'working',observedAt:100000};
test('newer runner evidence is authoritative, finite freshness and terminal states are explicit',()=>{
 const r={observedAt:100004,runnerActivity:runner,reportedActivity:{state:'idle',at:99999,note:'休息'}};
 assert.equal(officeAssistantStatus(r).state,'working');assert.equal(officeAssistantStatus(r).taskId,'BR-15');
 assert.equal(officeAssistantStatus({...r,runnerActivity:{...runner,state:'waiting'}}).state,'waiting');
 assert.equal(officeAssistantStatus({...r,runnerActivity:{...runner,state:'step_succeeded'}}).state,'step_succeeded');
 assert.equal(officeAssistantStatus(r,15000).state,'idle');assert.equal(officeAssistantStatus(r,300000),UNKNOWN_ASSISTANT);
});
test('fresh manual report does not masquerade as actual running or authorize an action',()=>{
 const r={observedAt:1000,reportedActivity:{state:'working',task_id:'BR-15',note:'开发',at:999}};
 assert.equal(officeAssistantStatus(r).state,'reported');assert.equal(officeAssistantStatus(r).sceneState,'working');assert.match(officeAssistantStatus(r).label,/最近报告/);
 assert.equal(officeAssistantStatus(undefined),UNKNOWN_ASSISTANT);assert.equal(officeAssistantStatus({observedAt:1000,runnerActivity:{...runner,observedAt:1001}}),UNKNOWN_ASSISTANT);
 assert.equal(officeAssistantStatus({...r,reportedActivity:{...r.reportedActivity,state:'paused'}}).state,'paused');
});
test('reduced motion and unknown status are static; separate floor hit stays inside layout',()=>{
 for(const state of ['working','waiting','queued','idle','unknown','paused','reported']){
  const m=assistantMotion(state,300,true);assert.equal(m.animated,false);assert.equal(m.hop,0);assert.equal(m.scaleX,1);assert.equal(m.scaleY,1);
 }
 assert.notEqual(assistantMotion('working',185).scaleY,1);assert.equal(assistantMotion('reported',185).animated,false);
 for(const width of [160,320,390,1240]){const l=officeLayout(width,12,4,{extra:350}),h=officeAssistantHit(l);assert.ok(h.x>=0&&h.x+h.w<=l.w&&h.y>=0&&h.y+h.h<=l.height-84);}
});
test('office projection reuses owner-only read action, never exposes task table or changes authority',async()=>{
 const l=openCeoWorkbench(':memory:');try{l.add({id:'BR-15',project:'BR',title:'frog',status:'进行中',priority:'P1',evidence:''});l.reportActivity({state:'working',taskId:'BR-15',note:'真实报告'});
 const execute=createTeamOperator({service:{},authorize:async()=>false,ceoWorkbench:l});const result=await execute({kind:'local-console'},{action:'ceoRunnerStatus'});
 assert.equal(result.rows,undefined);assert.equal(result.runnerActivity,null);const report=await execute({kind:'local-console'},{action:'ceoWorkbenchList'});assert.equal(report.activity.task_id,'BR-15');assert.equal(report.activity.note,'真实报告');
 await assert.rejects(execute({kind:'employee'},{action:'ceoRunnerStatus'}),/denied/);await assert.rejects(execute({kind:'local-console'},{action:'ceoRunnerStatus',state:'working'}),/invalid/);
 }finally{l.close();}
});

test('independent assistant has cosmetic wandering, safe aisle and a real-work return',()=>{
 const L=officePlan(Array.from({length:12},(_,i)=>({id:String(i),state:'idle',onboarded:true})));const spots=assistantOfficeSpots3D(L);
 assert.ok(spots.home.z>L.depth/2);assert.ok(spots.room.d>=3);for(const p of [spots.home,...spots.visits]){assert.ok(p.x>L.desks.at(-1).x+.6||p.x===L.meeting.x-2.51);assert.ok(p.z>-L.depth/2&&p.z<L.depth/2+spots.room.d);assert.equal(p.x,L.meeting.x-2.51);}
 const a=createAssistantWander({random:()=>0,speed:1.2});let pose=a.sample({state:'idle',now:0,spots}),moved=false;
 for(let t=100;t<=7000;t+=100){pose=a.sample({state:'idle',now:t,spots});moved ||= pose.moving;}assert.ok(moved);assert.ok(Math.hypot(pose.x-spots.home.x,pose.z-spots.home.z)>.3);
 for(let t=7100;t<=20000;t+=100)pose=a.sample({state:'working',now:t,spots});assert.equal(pose.atHome,true);assert.equal(pose.behavior,'work');
 const p=a.sample({state:'paused',now:20100,spots});assert.equal(p.moving,false);assert.equal(p.behavior,'rest');
 const fixed=a.sample({state:'unknown',now:30000,spots,fixed:true});assert.equal(fixed.atHome,true);assert.equal(fixed.moving,false);
});
test('2D assistant walks only inside reserved strip; obstacle ahead pauses rather than overlaps',()=>{
 for(const width of [160,320,390,1240]){const l=officeLayout(width,12,4,{extra:350}),s=assistantOfficeSpots2D(l);for(const p of [s.home,...s.visits]){const h=officeAssistantHit(l,p);assert.ok(h.x>=0&&h.x+h.w<=l.w);assert.ok(h.y+h.h<l.height-84);}}
 const s={home:{id:'home',x:0,z:0,behavior:'rest'},visits:[{id:'observe',x:0,z:4,behavior:'observe'}]};const a=createAssistantWander({random:()=>0,speed:1,clearance:.62});a.sample({state:'idle',now:0,spots:s});let p;for(let t=100;t<=2200;t+=100)p=a.sample({state:'idle',now:t,spots:s,neighbors:[{x:0,z:.40}]});assert.equal(p.behavior,'yield');assert.equal(p.z,0);
 p=a.sample({state:'idle',now:2300,spots:s,neighbors:[]});assert.equal(p.moving,true);assert.ok(p.z>0);
});

test('dedicated desk is outside the employee slot list and the safe walking aisle',()=>{
 for(const count of [0,4,12,30]){
  const staff=Array.from({length:count},(_,i)=>({id:String(i),state:'idle',onboarded:true})),L=officePlan(staff),spots=assistantOfficeSpots3D(L);
  assert.equal(L.desks.filter(d=>d.id!==null).length,count);
  assert.equal(spots.desk.x,spots.home.x-.57);assert.ok(spots.desk.x+.27<spots.home.x-.25);
  assert.ok(spots.desk.z-.55>L.depth/2&&spots.desk.z+.55<L.depth/2+spots.room.d);assert.ok(spots.desk.x-.27>-L.w/2);
  const scene=new T.Scene(),badge=parent=>{const g=new T.Group();parent.add(g);return g;};
  const a=buildOfficeAssistant(T,scene,L,badge);
  assert.equal(a.deskMarker.userData.officeAssistant,true);assert.equal(a.deskMarker.userData.assistantDesk,true);
  const desk=a.desk.position.clone();a.update('working',0,true,0);a.update('working',500,true,0);
  assert.ok(a.desk.position.equals(desk));assert.equal(a.root.rotation.y,-Math.PI/2);assert.ok(a.room.children.includes(a.chair));assert.ok(a.chair.children.length>5);assert.equal(a.update('working',510,true,0).seated,true);assert.ok(a.room.position.z>L.depth/2);a.dispose();
 }
 for(const width of [160,320,390,1240]){
  const old=officeLayout(width,12,4,{extra:260}),l=officeLayout(width,12,4,{extra:350}),d=assistantDeskHit(l),h=officeAssistantHit(l);
  assert.equal(l.height-old.height,90);assert.ok(d.x>=l.pad&&d.x+d.w<=l.w-l.pad);
  assert.ok(d.y>=l.height-350&&d.y+d.h<l.height-84);assert.ok(d.x+d.w/2>h.x+h.w/2);
 }
});
test('coffee is a low-frequency stationary leisure visit, cancelled by real work and reduced motion',()=>{
 const s={home:{id:'home',x:0,z:0,behavior:'rest'},visits:[{id:'coffee',x:0,z:.20,behavior:'coffee'},{id:'observe',x:0,z:.35,behavior:'observe'}]};
 const a=createAssistantWander({random:()=>0,speed:2,clearance:.5});a.sample({state:'idle',now:0,spots:s});
 let first=null,visits=0,was=false,cut=false;
 for(let t=100;t<=34000;t+=100){
  const p=a.sample({state:'idle',now:t,spots:s});
  if(p.behavior==='coffee'&&!was){visits++;first??=t;}
  if(p.behavior==='coffee'){assert.equal(p.moving,false);assert.equal(assistantCoffeeSip(p,t).visible,true);}
  was=p.behavior==='coffee';
  if(first!==null&&t===first+600){const next=a.sample({state:'working',now:t+1,spots:s});assert.notEqual(next.behavior,'coffee');assert.equal(assistantCoffeeSip(next,t+1).visible,false);cut=true;}
 }
 assert.ok(first!==null&&cut);assert.equal(visits,1);
 assert.equal(assistantCoffeeSip({behavior:'coffee',moving:false},1400,true).visible,false);
 assert.equal(assistantCoffeeSip({behavior:'coffee',moving:true},1400).visible,false);
 assert.ok(assistantCoffeeSip({behavior:'coffee',moving:false},1400).lift>.9);
});

test('3D cup prop is only visible in a coffee rest, not at the desk or during work',()=>{
 const L=officePlan([]),s=new T.Scene(),a=buildOfficeAssistant(T,s,L,parent=>{const g=new T.Group();parent.add(g);return g;},{random:()=>.999});
 a.update('idle',0,false,0);let coffee=false;
 for(let t=100;t<=10000;t+=100){const p=a.update('idle',t,false,0);if(p.coffee){coffee=true;break;}}
 assert.equal(coffee,true);assert.equal(a.update('working',10100,false,0).coffee,false);
 assert.equal(a.update('idle',10200,true,0).coffee,false);a.dispose();
});

test('private office uses the main floor palette and global plank grid, plus framed keepsake',()=>{
 for(const count of [0,4,12,30]){
  const L=officePlan(Array.from({length:count},(_,i)=>({id:String(i),onboarded:true,state:'idle'}))),{room:r}=assistantOfficeSpots3D(L),planks=assistantFloorPlanks(L,r);
  assert.ok(planks.length>=8);for(const p of planks){assert.ok(p.w>0&&p.w<=.35900001);assert.ok(Math.abs(p.x)+p.w/2<=r.w/2+.00001);}
  const color={outline:'#111111',wall:'#222222',tile:'#333333',tileAlt:'#444444',tileShade:'#555555',ink:'#ffffff'},scene=new T.Scene();
  const badge=(parent)=>{const o=new T.Group();parent.add(o);return o;};
  const a=buildOfficeAssistant(T,scene,L,badge,{roomDecor:{colors:color}});
  const floor=a.room.children.find(x=>x.userData.assistantFloor);
  assert.equal(floor.material.color.getHexString(),'333333');
  assert.ok(a.room.children.filter(x=>x.userData.assistantPlank).every(m=>['333333','444444','555555'].includes(m.material.color.getHexString())));
  assert.ok(a.room.children.some(x=>x.userData.assistantPortrait));
  assert.ok(a.room.children.some(x=>x.userData.assistantRoomLabel));
  a.dispose();
 }
});

test('unknown, waiting and terminal evidence never initiates cosmetic leisure; only explicit idle does',()=>{
 const spots=assistantOfficeSpots3D(officePlan([]));
 const a=createAssistantWander({random:()=>0,speed:2});
 for(const state of ['unknown','waiting','queued','step_succeeded','step_failed','reported','working']){
  a.reset();for(let t=0;t<20000;t+=100){const p=a.sample({state,now:t,spots});assert.equal(p.atHome,true);assert.equal(p.moving,false);assert.notEqual(p.behavior,'coffee');}
 }
 const report={state:'waiting',task_id:'BR-16',at:1000,note:'等待'};
 assert.equal(officeAssistantStatus({observedAt:1001,reportedActivity:report}).sceneState,'waiting');
 assert.equal(officeAssistantStatus({observedAt:301001,reportedActivity:report}).sceneState,'unknown');
});

test('working keyboard rig has two hands with two fingers each and remains hidden at leisure',()=>{
 const root=new T.Group(),geo=new T.BoxGeometry(),mat=new T.MeshBasicMaterial();
 const box=(parent,w,h,d,x,y,z)=>{const m=new T.Mesh(geo,mat);m.scale.set(w,h,d);m.position.set(x,y,z);parent.add(m);return m;};
 const rig=buildKeyboardTypingRig(T,root,box);
 assert.equal(rig.hands.length,2);assert.ok(rig.hands.every(h=>h.fingers.length===2));
 assert.equal(rig.update(false,0),false);assert.equal(rig.root.visible,false);
 assert.equal(rig.update(true,0,false,{keyY:.4,keyReach:.67}),true);
 const a=rig.hands.map(h=>h.palm.position.y);assert.notEqual(a[0],a[1]);
 rig.update(true,420,false,{keyY:.4,keyReach:.67});assert.notDeepEqual(rig.hands.map(h=>h.palm.position.y),a);
 rig.update(true,100,true);const b=rig.hands.map(h=>h.palm.position.y);rig.update(true,5000,true);assert.deepEqual(rig.hands.map(h=>h.palm.position.y),b);
 assert.equal(keyboardTap(100,0,true),keyboardTap(5000,1,true));rig.update(false,5100);assert.equal(rig.root.visible,false);
 const frog=buildOfficeAssistant(T,new T.Scene(),officePlan([]),p=>{const g=new T.Group();p.add(g);return g;});
 assert.equal(frog.update('working',0,true,0).typing,true);assert.equal(frog.update('waiting',100,true,0).typing,false);frog.dispose();geo.dispose();mat.dispose();
});

test('entertainment seats are independent of lounge, have safe entry and work can preempt visits',()=>{
 const L=officePlan(Array.from({length:4},(_,i)=>({id:String(i),onboarded:true,state:'idle'})));
 const e=L.entertainment,spots=officeLeisureSpots(L,false),ent=spots.filter(s=>s.c==='entertainment');
 assert.equal(ent.length,3);assert.equal(new Set(ent.map(s=>s.id)).size,3);
 assert.ok(e.x-e.w/2>=L.w/2);assert.ok(ent.every(s=>s.x>L.w/2&&Math.abs(s.z-e.z)<e.d/2));
 assert.ok(spots.some(s=>s.c==='lounge'));
 const home={id:'home',x:L.desks[0].x,z:L.desks[0].z+.84,c:'desk'};
 const to=officeFootpath(home,ent[0],L);assert.ok(to.some(p=>p.x===e.entrance.x&&p.z===e.entrance.z));
 const back=officeFootpath(ent[0],home,L);assert.ok(back.some(p=>p.x===e.entrance.x&&p.z===e.entrance.z));
 assert.deepEqual(back.at(-1),{x:home.x,z:home.z});
 const d=createOfficeLeisureDirector({random:()=>.95,departureSpacingMs:0}),m={id:'fixture-idle',state:'idle',persona:{hobbies:['music']}};
 let position=home,seen=new Set();for(let t=0;t<360000;t+=1000){
  const goal=d.sample(m,{now:t,L,home,position,enabled:true,meetingActive:false});position=goal;seen.add(goal.activity);
 }
 assert.ok(seen.has('movie')||seen.has('game'));
 const stop=d.sample({...m,state:'working'},{now:361000,L,home,position,enabled:false,meetingActive:false});assert.equal(stop.c,'desk');
 const staff=[{id:'a',state:'idle'},{id:'b',state:'idle'},{id:'c',state:'working'},{id:'d',state:'idle',inConversation:true}];
 for(const w of [160,320,390,1240]){
  const l=officeLayout(w,4,0,{extra:350,entertainment:true}),v=officeEntertainmentVisitors(l,staff,15000,true);
  assert.equal(v.size,2);assert.equal(new Set([...v.values()].map(x=>x.seat)).size,2);assert.ok(!v.has('c')&&!v.has('d'));
  assert.ok([...v.values()].every(x=>x.y>l.officeHeight&&x.y<l.height&&x.x>=l.pad&&x.x<=l.w-l.pad));
  assert.equal(officeEntertainmentVisitors(l,staff,15000,false).size,0);
 }
});

test('office floor is square and covers original floor, private and entertainment area for all roster sizes',()=>{
 for(const count of [0,4,12,30]){
  const L=officePlan(Array.from({length:count},(_,i)=>({id:String(i),state:'idle',onboarded:true})));
  const o=L.outer,r=assistantOfficeSpots3D(L).room,e=L.entertainment;
  assert.equal(o.maxX-o.minX,o.maxZ-o.minZ);
  for(const room of [r,e]){assert.ok(room.x-room.w/2>=o.minX-.001&&room.x+room.w/2<=o.maxX+.001);assert.ok(room.z-room.d/2>=o.minZ-.001&&room.z+room.d/2<=o.maxZ+.001);}
  assert.ok(o.side>=Math.max(L.w+e.w,L.depth+r.d));
 }
});
