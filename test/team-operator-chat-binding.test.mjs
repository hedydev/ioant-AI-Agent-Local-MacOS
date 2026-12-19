import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamOperator} from '../console/team-operator.mjs';
const id='aabbccdd-1111-2222-8333-000000000001',project='g-p-'+'a'.repeat(32);
const p={kind:'local-console'};
function run({rows,member={id:'staff',generation:1,session_key:id},allowed=true}){
 let reads=0;
 const service={board:async()=>({members:[member],workspaces:[]}),
  listEmployeeChats:async()=>{reads++;return rows;},
  getChatProject:async()=>({providerProjectId:project})};
 const operator=createTeamOperator({service,authorize:async()=>allowed});
 return {start:()=>operator(p,{projectKey:'lab',action:'board'}),reads:()=>reads};
}
const verified={memberId:'staff',chatId:id,generation:1,verifiedAt:42,desiredTitle:'Lab.dev'};
test('board exposes a verified link, not the member session key',async()=>{
 const b=await run({rows:[verified]}).start();
 assert.equal(Object.hasOwn(b.members[0],'session_key'),false);
 assert.deepEqual(b.members[0].chatBinding,{state:'bound',title:'Lab.dev',url:'https://chatgpt.com/g/'+project+'/c/'+id});
});
test('board never links a stale, unverified or other employee session',async()=>{
 for(const diff of [{generation:0},{verifiedAt:null},{memberId:'someone-else'}]){
  const b=await run({rows:[{...verified,...diff}]}).start();
  assert.deepEqual(b.members[0].chatBinding,{state:'unknown'});
 }
});
test('next-generation pending registration is not treated as a binding',async()=>{
 const b=await run({rows:[verified],member:{id:'staff',generation:0,session_key:null}}).start();
 assert.deepEqual(b.members[0].chatBinding,{state:'pending',title:'Lab.dev'});
});
test('unauthorized project cannot read chat bindings',async()=>{
 const t=run({rows:[verified],allowed:false});
 await assert.rejects(t.start(),/operator_access_denied/);assert.equal(t.reads(),0);
});
