import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createIncidentNodeObserver} from '../console/team-incident-node-observer.mjs';
import {ordinaryProfileHealthId} from '../console/team-ordinary-provider-health.mjs';
const ordinary=(memberId,profileId)=>({projectKey:'lab',memberId,generation:1,route:'ordinary_chrome',writerNodeId:'m1',projectId:'p1',accountId:profileId,conversationId:'chat-'+memberId,ordinaryProfile:{nodeId:'m1',profileId,profileLabel:'Profile',nodeLabel:'M1'}});
const legacy={projectKey:'lab',memberId:'old',generation:1,route:'default',writerNodeId:'m1',projectId:'p1',accountId:'old-acc',conversationId:'old'};
function fixture(scopes){
 let now=1000,enabled=true,status='connected',legacyError=false,change=null;const probes=[],errors=[];
 const reader=createIncidentNodeObserver({members:()=>scopes.map(s=>({id:s.memberId,generation:s.generation,state:'idle',session_key:'fixture'})),scopeFor:(p,m,g)=>scopes.find(s=>s.projectKey===p&&s.memberId===m&&s.generation===g),enabled:async()=>enabled,now:()=>now,
 nodeDirectory:{snapshot:async()=>{if(legacyError)throw Error('offline');return {nodes:[{id:'m1',state:'unreachable'}]};}},
 ordinaryHealth:async args=>{assert.equal(args.scopes.length,1);const s=args.scopes[0];probes.push(s.memberId);if(change)change(s);return [{id:ordinaryProfileHealthId(s.ordinaryProfile),transport:'chrome_bridge',state:status==='connected'?'account_unverified':status==='disconnected'?'unreachable':status==='stale'?'unreachable':'unknown',reason:status==='connected'?'bridge_connected_unverified':status==='unknown'?'bridge_not_observed':'bridge_disconnected',observedAt:status==='stale'?now-31000:now}];},onError:e=>errors.push(e.message)});
 return {reader,probes,errors,status:v=>status=v,legacyError:v=>legacyError=v,enable:v=>enabled=v,change:f=>change=f};
}
test('old CDP failure and ordinary Bridge connectivity cannot be confused',async()=>{
 const f=fixture([legacy,ordinary('a','ab')]);const r=await f.reader('lab');assert.equal(r.complete,true);
 assert.deepEqual(r.nodes.map(n=>[n.memberId,n.kind,n.state]),[['old','provider_api','unreachable'],['a','chrome_bridge','connected']]);
 assert.notEqual(r.nodes[0].nodeId,r.nodes[1].nodeId);
});
test('only one ordinary member is queried per sweep and pending route is never probed',async()=>{
 const f=fixture([ordinary('a','ab'),{...ordinary('pending','ab'),route:'ordinary_selection_required'},ordinary('b','ab')]);
 await f.reader('lab');await f.reader('lab');await f.reader('lab');assert.deepEqual(f.probes,['a','b','a']);
});
test('unknown, stale, or a changed binding cannot create or clear incident',async()=>{
 const s=ordinary('a','ab'),f=fixture([s]);for(const state of ['unknown','stale']){f.status(state);assert.deepEqual((await f.reader('lab')).nodes,[]);}
 f.status('connected');f.change(()=>{s.conversationId='changed';});
 assert.deepEqual((await f.reader('lab')).nodes,[]);
 const scopes=[ordinary('a','ab')],h=fixture(scopes);h.change(()=>scopes[0]={...scopes[0],conversationId:'new'});
 assert.deepEqual((await h.reader('lab')).nodes,[]);
});
test('failure in legacy lane leaves independent ordinary observation and partial status',async()=>{
 const f=fixture([legacy,ordinary('a','ab')]);f.legacyError(true);
 const r=await f.reader('lab');assert.equal(r.complete,false);assert.equal(r.nodes.length,1);assert.equal(r.nodes[0].kind,'chrome_bridge');assert.deepEqual(f.errors,['offline']);
 f.enable(false);assert.deepEqual((await f.reader('lab')).nodes,[]);
});

test('authorization revoked during an ordinary read suppresses its observation and legacy results',async()=>{
 const f=fixture([legacy,ordinary('a','ab')]);f.change(()=>f.enable(false));
 assert.deepEqual((await f.reader('lab')).nodes,[]);
});
