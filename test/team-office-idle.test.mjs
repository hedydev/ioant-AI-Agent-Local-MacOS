import {test} from 'node:test';
import assert from 'node:assert/strict';
import {idleOfficePose} from '../console/web/team-office-idle.js';
import {officeDestinations,officeLayout} from '../console/web/team-office-scene.js';
import {createOfficeMotion} from '../console/web/team-office-motion.js';
const member={id:'qa-idle',name:'QA',state:'idle',role:'qa'};
const l=officeLayout(320,1,0),args={x:80,y:64,width:125};

test('idle robots cycle among rest, look, play and short bounded strolls',()=>{
 const ys=new Set(),xs=new Set(),states=new Set();
 for(let i=0;i<10000;i+=100){
  const c=idleOfficePose(member,i,args);xs.add(c.x);ys.add(c.y);states.add(c.mood);
  assert.ok(Math.abs(c.x-args.x)<=32&&c.y>=args.y&&c.y<=args.y+12);
 }
 assert.deepEqual([...states].sort(),['look','play','rest','stroll']);
 assert.ok(xs.size>1&&ys.size>1);
 for(const state of ['working','unbound','waiting','unknown','retired'])
  assert.equal(idleOfficePose({...member,state},100,args),null);
 assert.equal(idleOfficePose(member,100,{...args,enabled:false}),null);
 assert.equal(idleOfficePose({...member,inConversation:true},100,args),null);
});
test('working and conversation destinations win immediately over cosmetic idle actions',()=>{
 let time=0,idle;
 while(time<10000){
  [idle]=officeDestinations(l,[member],[],{now:time,animateIdle:true});if(idle.kind==='idle')break;time+=100;
 }
 assert.equal(idle.kind,'idle');assert.equal(idle.member.state,'idle');
 const [work]=officeDestinations(l,[{...member,state:'working'}],[],{now:time,animateIdle:true});
 assert.equal(work.kind,'desk');assert.equal(work.mood,undefined);
 const motion=createOfficeMotion();motion.sample([idle],time,{snap:true});
 assert.equal(motion.sample([work],time+1)[0].walking,true);
 assert.equal(motion.sample([work],time+1800)[0].walking,false);
 const [reduced]=officeDestinations(l,[member],[],{now:time,animateIdle:false});
 assert.equal(reduced.kind,'desk');
});
