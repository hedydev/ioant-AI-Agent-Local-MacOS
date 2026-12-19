import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamMessageWaits} from '../console/team-message-waits.mjs';
test('wait graph rejects cycles and requires matching reply',()=>{
 const messages={a:{sender:'a',recipient:'b'},b:{sender:'b',recipient:'a'},r:{sender:'b',recipient:'a',reply_to:'a',id:'r',created_at:Date.now()}};
 const w=openTeamMessageWaits(':memory:',{members:{get:()=>({generation:1})},mailbox:{get:(_p,id)=>messages[id],replies:()=>[]}});
 try{
 w.begin('p','a',{messageId:'a',generation:1});
 assert.throws(()=>w.begin('p','b',{messageId:'b',generation:1}),/cycle/);
 assert.throws(()=>w.resolve('p','a','b'),/invalid/);
 assert.equal(w.resolve('p','a','r').state,'resolved');
 w.begin('p','b',{messageId:'b',generation:1,timeoutMs:1000});
 assert.equal(w.expire('p',Date.now()+2000),1);
 }finally{w.close();}
});

test('persisted replies reconcile before timeout without model execution',()=>{
 const msg={sender:'a',recipient:'b'};
 const reply={id:'r',sender:'b',recipient:'a',reply_to:'m',created_at:Date.now()};
 let replies=[];
 const w=openTeamMessageWaits(':memory:',{members:{get:()=>({generation:1})},mailbox:{get:()=>msg,replies:()=>replies}});
 try{
 w.begin('p','a',{messageId:'m',generation:1});
 replies=[reply];
 assert.equal(w.reconcile('p'),1);
 assert.equal(w.reconcile('p'),0);
 assert.equal(w.expire('p',Date.now()+999999),0);
 assert.equal(w.list('p')[0].reply_id,'r');
 }finally{w.close();}
});
