import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamWaitEscalation} from '../console/team-wait-escalation.mjs';
test('timeout routes to eligible supervisor with stable request key',()=>{
 const sent=[],published=[];
 const members={get:(_p,id)=>({id,generation:1,state:'working',task_id:'t'}),list:()=>[]};
 const e=createTeamWaitEscalation({members,waits:{list:()=>[{state:'timed_out',message_id:'m',waiter:'a',recipient:'b',generation:1}]},organization:{relationships:()=>({superiors:[{superior:'wrong',scope:'other'},{superior:'lead',scope:'project'}]})},mailbox:{send:(_p,_s,m)=>sent.push(m)},events:{publish:v=>published.push(v)}});
 e.tick('p');e.tick('p');
 assert.equal(sent[0].recipient,'lead');
 assert.equal(sent[0].requestKey,sent[1].requestKey);
 assert.equal(published[0].eventKey,published[1].eventKey);
});

test('a timeout does not send an escalation back to the employee being waited on',()=>{
 const sent=[],published=[];
 const rows={a:{id:'a',generation:1,state:'working'},c:{id:'c',role:'lead',generation:1,state:'working'},d:{id:'d',generation:1,state:'waiting'}};
 const members={get:(_p,id)=>rows[id],list:()=>Object.values(rows)};
 let superiors=[{superior:'c',scope:'project'},{superior:'d',scope:'project'}];
 const e=createTeamWaitEscalation({members,waits:{list:()=>[{state:'timed_out',message_id:'m',waiter:'a',recipient:'c',generation:1}]},
  organization:{relationships:()=>({superiors})},mailbox:{send:(_p,_s,m)=>sent.push(m)},events:{publish:v=>published.push(v)}});
 assert.equal(e.tick('p')[0].supervisor,'d');
 assert.equal(sent[0].recipient,'d');
 superiors=[{superior:'c',scope:'project'}];
 assert.equal(e.tick('p')[0].supervisor,null);
 assert.equal(sent.length,1);
 assert.equal(published.at(-1).type,'communication.wait_timeout');
});
