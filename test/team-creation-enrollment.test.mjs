import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamCreationEnrollment} from '../console/team-creation-enrollment.mjs';
test('verified creation prepares enrollment without binding',async()=>{
 let authorized=true,visible=true,calls=0;
 const projectId='g-p-'+'a'.repeat(32),conversationId='11111111-2222-3333-4444-555555555555';
 const row={state:'complete',conversation_id:conversationId,member_id:'m',generation:1,account_id:'a',project_id:projectId};
 const member={state:'unbound',session_key:null,task_id:null,generation:0};
 const prepare=createTeamCreationEnrollment({
  store:{get:()=>row},members:{get:()=>member},authorizeProject:async()=>authorized,
  client:{runtime:async()=>({protocolVersion:13,providerApiVersion:'1.1',ready:true}),accounts:async()=>({accounts:[{id:'a',profileId:'a',authorized:true,state:'ready'}]}),projects:async()=>({projects:[{id:projectId}]}),projectConversations:async()=>({projectId,conversations:visible?[{id:conversationId,projectId}]:[],cursor:null})},
  enrollment:{prepare:async(p,input)=>{calls++;assert.equal(p,'local');assert.deepEqual(input,{memberId:'m',expectedGeneration:0,url:'https://chatgpt.com/g/'+projectId+'/c/'+conversationId});return {state:'pending_verification'};}}
 });
 assert.equal((await prepare('local','r')).state,'pending_verification');
 visible=false;await assert.rejects(prepare('local','r'),/membership_unverified/);
 visible=true;member.generation=1;await assert.rejects(prepare('local','r'),/employee_stale/);
 member.generation=0;row.state='uncertain';await assert.rejects(prepare('local','r'),/not_verified/);
 authorized=false;await assert.rejects(prepare('local','r'),/not_authorized/);
 assert.equal(calls,1);
});
