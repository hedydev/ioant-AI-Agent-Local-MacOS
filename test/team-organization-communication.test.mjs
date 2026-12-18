import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamOrganizationGraph} from '../console/team-organization-graph.mjs';
import {openTeamMailbox} from '../console/team-mailbox.mjs';
const members={get:(p,id)=>p==='p'&&['a','b','c','d'].includes(id)?{id}:null};
test('matrix reporting supports multiple managers and rejects cycles',()=>{
 const g=openTeamOrganizationGraph(':memory:',{members});
 try{
 g.add('p',{superior:'a',subordinate:'c',kind:'technical'});
 g.add('p',{superior:'b',subordinate:'c',kind:'quality'});
 g.add('p',{superior:'a',subordinate:'d',kind:'technical'});
 assert.equal(g.relationships('p','c').superiors.length,2);
 assert.deepEqual(g.relationships('p','c').peers,['d']);
 assert.throws(()=>g.add('p',{superior:'c',subordinate:'a',kind:'technical'}),/cycle/);
 assert.throws(()=>g.add('other',{superior:'a',subordinate:'b',kind:'technical'}),/missing/);
 assert.equal(g.remove('p',{superior:'b',subordinate:'c',kind:'quality'}),true);
 assert.equal(g.relationships('p','c').superiors.length,1);
 }finally{g.close();}
});
test('mailbox deduplicates delivery and restricts reply and acknowledgment',()=>{
 const m=openTeamMailbox(':memory:',{members});
 try{
 const input={recipient:'b',requestKey:'q1',type:'question',body:'Review this'};
 const q=m.send('p','a',input);
 assert.equal(m.send('p','a',input).id,q.id);
 assert.throws(()=>m.send('p','a',{...input,body:'Changed'}),/conflict/);
 assert.equal(m.inbox('p','b').length,1);
 assert.equal(m.acknowledge('p','c',q.id),false);
 assert.equal(m.acknowledge('other','b',q.id),false);
 assert.throws(()=>m.send('p','c',{recipient:'a',requestKey:'r1',type:'answer',body:'Yes',replyTo:q.id}),/reply_invalid/);
 const r=m.send('p','b',{recipient:'a',requestKey:'r1',type:'answer',body:'Yes',replyTo:q.id});
 assert.equal(r.reply_to,q.id);
 assert.equal(m.acknowledge('p','b',q.id),true);
 assert.equal(m.inbox('p','b').length,0);
 }finally{m.close();}
});

test('default reporting backfills once and preserves manual matrix relationships',()=>{
 const roster=[{id:'a',role:'lead'},{id:'b',role:'developer'},{id:'c',role:'qa'},{id:'d',role:'devops'}];
 const g=openTeamOrganizationGraph(':memory:',{members:{list:p=>p==='p'?roster:[],get:(p,id)=>p==='p'?roster.find(m=>m.id===id):null}});
 try{
  g.add('p',{superior:'b',subordinate:'c',kind:'technical'});
  assert.equal(g.ensureDefaults('p'),2);
  assert.equal(g.relationships('p','b').superiors[0].superior,'a');
  assert.equal(g.relationships('p','c').superiors[0].superior,'b');
  assert.equal(g.ensureDefaults('p'),0);
  g.remove('p',{superior:'a',subordinate:'d',kind:'reporting'});
  assert.equal(g.ensureDefaults('p'),0);
  assert.equal(g.relationships('p','d').superiors.length,0);
  roster.push({id:'e',role:'developer'});
  assert.equal(g.ensureDefaults('p'),1);
  assert.equal(g.ensureDefaults('other'),0);
 }finally{g.close();}
});
test('default reporting waits for a unique lead and never introduces cycles',()=>{
 const roster=[{id:'b',role:'developer'}];
 const g=openTeamOrganizationGraph(':memory:',{members:{list:()=>roster,get:(_p,id)=>roster.find(m=>m.id===id)}});
 try{
  assert.equal(g.ensureDefaults('p'),0);
  roster.push({id:'a',role:'lead'});
  g.add('p',{superior:'b',subordinate:'a',kind:'technical'});
  assert.equal(g.ensureDefaults('p'),0);
  assert.equal(g.relationships('p','b').superiors.length,0);
  roster.push({id:'c',role:'lead'},{id:'d',role:'qa'});
  assert.equal(g.ensureDefaults('p'),0);
 }finally{g.close();}
});
