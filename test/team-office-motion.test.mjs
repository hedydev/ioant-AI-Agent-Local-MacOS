import test from 'node:test';
import assert from 'node:assert/strict';
import {createOfficeMotion} from '../console/web/team-office-motion.js';
import {officeDestinations,officeLayout,renderOfficeScene} from '../console/web/team-office-scene.js';

const alice={id:'a',name:'Dev A',role:'developer',state:'working'}, bob={id:'b',name:'Lead',role:'lead',state:'idle'};
const work=[alice,bob],meeting=work.map(m=>({...m,inConversation:true})), pairs=[{from:meeting[0],to:meeting[1]}];
const l=officeLayout(340,2,1),desks=officeDestinations(l,work,[]),seats=officeDestinations(l,meeting,pairs);

test('a verified meeting moves each existing actor once and sends them back to their own desks',()=>{
 const m=createOfficeMotion();
 assert.deepEqual(m.sample(desks,0).map(p=>p.kind),['desk','desk']);
 const start=m.sample(seats,100);
 assert.ok(start.every(p=>p.walking));
 assert.equal(start[0].x,desks[0].x);
 const half=m.sample(seats,350);
 assert.ok(half[0].y<start[0].y&&half[0].y>seats[0].y);
 assert.deepEqual(m.sample(seats,2000).map(p=>[p.face,p.walking]),[[1,false],[-1,false]]);
 const back=m.sample(desks,2100);
 assert.ok(back.every(p=>p.walking));
 assert.equal(back[0].y,seats[0].y);
 assert.deepEqual(m.sample(desks,4000).map(p=>[p.x,p.y]),desks.map(p=>[p.x,p.y]));
});

test('state refresh, first load and reduced motion do not invent or replay a walk',()=>{
 const m=createOfficeMotion();
 assert.ok(m.sample(seats,0).every(p=>!p.walking));
 const noWalk=m.sample(seats.map(p=>({...p,member:{...p.member,state:'waiting'}})),200);
 assert.ok(noWalk.every(p=>!p.walking));
 assert.ok(m.sample(desks,300,{snap:true}).every(p=>!p.walking));
 assert.ok(m.sample(desks.map(p=>({...p,y:p.y+100})),400).every(p=>!p.walking));
 m.clear();
 assert.ok(m.sample(seats,0).every(p=>!p.walking));
});

test('working and conversation modify rendered Canvas but idle stays stationary',()=>{
 const render=(staff,pairs,step)=>{
  const pixels=[];
  const ctx={save(){},restore(){},translate(){},scale(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},arc(){},fill(){},fillRect(...rect){pixels.push([this.fillStyle,...rect]);},fillText(){},measureText(s){return {width:s.length*6}}};
  renderOfficeScene(ctx,l,staff,pairs,{step});
  return pixels;
 };
 assert.deepEqual(render([bob],[],0),render([bob],[],1));
 assert.notDeepEqual(render(work,[],0),render(work,[],1));
 assert.notDeepEqual(render(meeting,pairs,0),render(meeting,pairs,5));
});

test('desk monitor pixels follow actual occupancy, not whether the employee is working',()=>{
 const motion=createOfficeMotion();
 const screens=(staff,pairs,poses)=>{
  const fills=[];const ctx={save(){},restore(){},translate(){},scale(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},arc(){},fill(){},fillRect(x,y,w,h){if(w===17&&h===8)fills.push(this.fillStyle);},fillText(){},measureText(s){return {width:s.length*6}}};
  renderOfficeScene(ctx,l,staff,pairs,{poses});return fills.filter(c=>c==='#73d0dc'||c==='#10151e');
 };
 assert.deepEqual(screens(work,[],motion.sample(desks,0)),['#73d0dc','#73d0dc']);
 assert.deepEqual(screens(meeting,pairs,motion.sample(seats,100)),['#10151e','#10151e']);
 assert.deepEqual(screens(meeting,pairs,motion.sample(seats,2000)),['#10151e','#10151e']);
 assert.deepEqual(screens(work,[],motion.sample(desks,2100)),['#10151e','#10151e']);
 assert.deepEqual(screens(work,[],motion.sample(desks,4000)),['#73d0dc','#73d0dc']);
});
