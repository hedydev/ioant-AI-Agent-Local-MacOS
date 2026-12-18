import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamResourcePool} from '../console/team-resource-pool.mjs';
test('provider capacity is shared across projects and uncertain resources remain occupied',()=>{
 const p=openTeamResourcePool(':memory:');
 const a={id:'a',provider:'web',projectKey:'p',memberId:'m',generation:1};
 try{
 assert.throws(()=>p.acquire(a),/capacity/);
 p.configure('web',1);p.acquire(a);
 assert.throws(()=>p.acquire({...a,id:'b',projectKey:'q'}),/capacity/);
 p.transition('a',{expectedState:'active',state:'uncertain'});
 assert.equal(p.status('web').available,0);
 assert.throws(()=>p.transition('a',{expectedState:'uncertain',state:'released'}),/denied/);
 p.transition('a',{expectedState:'uncertain',state:'released',verified:true});
 assert.equal(p.acquire({...a,id:'b',projectKey:'q'}).state,'active');
 }finally{p.close();}
});
