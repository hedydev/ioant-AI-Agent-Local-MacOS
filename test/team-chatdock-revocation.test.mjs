import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatDockHandoffRevocation} from '../console/team-chatdock-revocation.mjs';

const accountId='00000000-0000-4000-8000-000000000001',sessionKey='00000000-0000-4000-8000-000000000002',
 signoffId='00000000-0000-4000-8000-000000000003',memberId='dev-a',projectKey='lab',projectId='g-p-'+'a'.repeat(32);
const input={projectKey,memberId,sessionKey,generation:3,signoffId};
const base={schema:1,state:'fenced',accountId,projectId,conversationId:sessionKey,generation:3,operationId:signoffId,fencedAt:1000};
function fixture(){
 let receipt=base,grant=false,lease=false,busy=false,unfenced=false,calls=0,seen=null;
 const client={async writeFenceStatus(a,p,c){calls++;seen=[a,p,c];return {fence:receipt};},async activeJob(){
  return {job:busy?{status:'streaming'}:null,sendAdmission:unfenced?{state:'eligible'}:{state:'unavailable',code:'CHAT_WRITE_FENCED'}};
 }};
 const stores={
  members:{get:()=>({state:'idle',generation:3,session_key:sessionKey})},
  execution:{active:()=>null},dispatches:{unsettled:()=>[]},workspaces:{list:()=>[]},
  logical:{hasLiveEmployeeEnvironment:()=>lease},grants:{list:()=>grant?[{kind:'session',subject:memberId+':3',capabilities:['git.write']}]:[]},
  chatRegistry:{get:()=>({member_id:memberId,generation:3}),verification:()=>({account_id:accountId,generation:3}),
   listProjects:()=>[{project_key:projectKey,provider_project_id:projectId}]}
 };
 return {verify:scope=>createChatDockHandoffRevocation({client,scopes:[{projectKey,accountId,projectId}]})(scope,stores),
  receipt:v=>{receipt=v;},grant:v=>{grant=v;},lease:v=>{lease=v;},busy:v=>{busy=v;},unfenced:v=>{unfenced=v;},calls:()=>calls,seen:()=>seen};
}
test('revocation uses exact authenticated old Chat ID and signoff generation plus denied Provider admission',async()=>{
 const f=fixture();assert.equal(await f.verify(input),true);assert.deepEqual(f.seen(),[accountId,projectId,sessionKey]);
 f.unfenced(true);assert.equal(await f.verify(input),false);f.unfenced(false);
 f.busy(true);assert.equal(await f.verify(input),false);f.busy(false);
 for(const bad of [null,{...base,generation:4},{...base,operationId:sessionKey},{...base,conversationId:signoffId},{...base,projectId:'g-p-'+'b'.repeat(32)}]){
  f.receipt(bad);assert.equal(await f.verify(input),false);
 }
});
test('local task leases, remaining session grants, and legacy replacement without signed scope deny before provider reads',async()=>{
 const f=fixture();assert.equal(await f.verify({...input,signoffId:undefined}),false);
 assert.equal(await f.verify({...input,projectKey:'other'}),false);
 f.grant(true);assert.equal(await f.verify(input),false);f.grant(false);
 f.lease(true);assert.equal(await f.verify(input),false);
 assert.equal(f.calls(),0);
});
