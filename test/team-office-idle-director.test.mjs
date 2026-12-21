import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createOfficeIdleDirector} from '../console/web/team-office-idle-director.js';
import {officeDestinations,officeLayout,renderOfficeScene} from '../console/web/team-office-scene.js';
const a={id:'a',name:'Ada',state:'idle',role:'qa'},b={id:'b',name:'B',state:'idle',role:'developer'};
const layout=officeLayout(400,2,0);

test('idle poses diverge even if random draws are equal and do not repeat the prior action',()=>{
 const d=createOfficeIdleDirector({random:()=>0});
 const read=now=>officeDestinations(layout,[a,b],[],{now,animateIdle:true,idleDirector:d});
 const initial=read(0);assert.notEqual(initial[0].mood,initial[1].mood);
 assert.deepEqual(read(1000).map(p=>p.mood),initial.map(p=>p.mood));assert.notEqual(read(1000)[1].face,initial[1].face);
 const next=read(3000);assert.notEqual(next[0].mood,initial[0].mood);
 assert.notEqual(next[1].mood,initial[1].mood);assert.notEqual(next[0].mood,next[1].mood);
});
test('verified work, conversations and reduced motion override cosmetic animation',()=>{
 const d=createOfficeIdleDirector({random:()=>.85});
 const read=(staff,pairs=[],enabled=true)=>officeDestinations(layout,staff,pairs,{now:0,animateIdle:enabled,idleDirector:d});
 assert.ok(read([a,b]).every(r=>r.mood));
 assert.equal(read([{...a,state:'working'},b])[0].mood,undefined);
 const pair={from:{...a,inConversation:true},to:{...b,inConversation:true}};
 assert.ok(read([pair.from,pair.to],[pair]).every(r=>r.kind==='meeting'&&!r.mood));
 assert.ok(read([a,b],[],false).every(r=>!r.mood));
});
test('cosmetic actions are drawn without placing descriptions above the robots',()=>{
 const words=[];
 const c=new Proxy({measureText:s=>({width:s.length*5}),fillText:s=>words.push(String(s))},{get(o,k){return k in o?o[k]:()=>{};},set(o,k,v){o[k]=v;return true;}});
 const d=createOfficeIdleDirector({random:()=>0});
 const poses=officeDestinations(layout,[a,b],[],{now:0,animateIdle:true,idleDirector:d});
 renderOfficeScene(c,layout,[a,b],[],{poses,step:1});
 for(const tag of ['休息','发呆','散步','玩耍','伸懒腰','充电'])assert.ok(!words.includes(tag),tag);
});
