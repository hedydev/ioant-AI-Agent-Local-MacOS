import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamMessageWaits} from '../console/team-message-waits.mjs';
test('wait graph rejects cycles and requires matching reply',()=>{
 const messages={a:{sender:'a',recipient:'b'},b:{sender:'b',recipient:'a'},r:{sender:'b',recipient:'a',reply_to:'a'}};
 const w=openTeamMessageWaits(':memory:',{members:{get:()=>({generation:1})},mailbox:{get:(_p,id)=>messages[id]}});
 try{
 w.begin('p','a',{messageId:'a',generation:1});
 assert.throws(()=>w.begin('p','b',{messageId:'b',generation:1}),/cycle/);
 assert.throws(()=>w.resolve('p','a','b'),/invalid/);
 assert.equal(w.resolve('p','a','r').state,'resolved');
 w.begin('p','b',{messageId:'b',generation:1,timeoutMs:1000});
 assert.equal(w.expire('p',Date.now()+2000),1);
 }finally{w.close();}
});
