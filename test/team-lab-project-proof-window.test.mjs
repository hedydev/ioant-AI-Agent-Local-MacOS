import test from 'node:test';
import assert from 'node:assert/strict';
import {createLabProjectProofWindow} from '../scripts/ai-team-lab-project-proof-window.mjs';
function fixture(){
 let now=100,healthy=true,reads=[];
 const raw={projects:async id=>(reads.push(['catalog',id]),{projects:healthy?[{id:'p'}]:[]}),
  projectConversations:async(id,p,cursor)=>(reads.push(['page',id,p,cursor]),{projectId:p,conversations:[{id:'c',projectId:p}]}),
  activeJob:async()=>reads.push(['activity']),jobByRequest:async()=>reads.push(['job'])};
 return {...createLabProjectProofWindow(raw,{accountId:'a',projectId:'p',conversationIds:['c'],clock:()=>now}),
  advance:ms=>now+=ms,health:status=>healthy=status,reads};
}
test('reuse a positive scoped project proof, but refresh after the TTL or send boundary',async()=>{
 const w=fixture();
 await w.client.projects('a');await w.client.projects('a');
 await w.client.projectConversations('a','p','0');await w.client.projectConversations('a','p','0');
 assert.deepEqual(w.metrics(),{projectCatalogReads:1,projectCatalogReuses:1,projectPageReads:1,projectPageReuses:1});
 w.invalidate();w.health(false);await w.client.projects('a');await w.client.projects('a');
 w.health(true);await w.client.projects('a');w.advance(15000);await w.client.projects('a');
 assert.equal(w.metrics().projectCatalogReads,5);
});
test('other account and live activity/jobs are never memoized',async()=>{
 const w=fixture();
 await w.client.projects('outside');await w.client.projects('outside');
 await w.client.activeJob();await w.client.activeJob();
 await w.client.jobByRequest();await w.client.jobByRequest();
 assert.equal(w.reads.length,6);
 assert.equal(w.metrics().projectCatalogReuses,0);
});
