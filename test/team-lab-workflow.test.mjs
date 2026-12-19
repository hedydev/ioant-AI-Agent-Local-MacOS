import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {validateLabExpression,runLabTeamWorkflow} from '../scripts/team-lab-workflow.mjs';

const id=n=>String(n).padStart(8,'0')+'-1111-4111-8111-111111111111';
const [A,B,C,accountId]=[1,2,3,4].map(id),projectId='g-p-'+'a'.repeat(32);
const employees=[['A','lab-developer-a','developer',A],['B','lab-developer-b','developer',B],['C','lab-lead','lead',C]]
 .map(([actor,memberId,role,chatId])=>({actor,memberId,role,chatId,bound:true,generation:1}));
function fixture(t,{bad=false,wrongScope=false}={}){
 const dataDir=mkdtempSync(join(tmpdir(),'lab-flow-'));t.after(()=>rmSync(dataDir,{recursive:true,force:true}));
 const membersDb=join(dataDir,'m.sqlite'),db=new DatabaseSync(membersDb);
 db.exec('CREATE TABLE team_members(project_key TEXT,id TEXT,role TEXT,state TEXT,session_key TEXT,generation INTEGER)');
 for(const e of employees)db.prepare('INSERT INTO team_members VALUES (?,?,?,?,?,?)').run('ai-team-lab',e.memberId,e.role,'idle',e.chatId,1);
 db.close();
 const saved=[], posts=[];
 const replies=['A=CLAMP\nB=VALIDATE',bad?'process.exit()':'Math.min(100, Math.max(0, value))',
 'Number.isInteger(value) && value >= 0 && value <= 100','LEDGER-ACCEPTED'];
 const fetchImpl=async(u,o)=>{
  const r=u.pathname.slice('/v1/provider/'.length);
  if(o.method==='POST'){
   const idx=posts.length,conversationId=[C,A,B,C][idx],x=JSON.parse(o.body);
   assert.equal(r,'conversations/'+conversationId+'/messages');
   assert.equal(x.modelMode,'instant');assert.match(x.text,/No external actions/);
   posts.push(conversationId);
   return Response.json({job:{...x,id:id(10+idx),conversationId:wrongScope?B:conversationId,accountId,projectVerified:true,status:'complete',submitted:true,completionVerified:true,userMessageId:'u'+idx,assistantMessageId:'r'+idx,assistantText:replies[idx]}});
  }
  if(r==='runtime')return Response.json({protocolVersion:13,providerApiVersion:'1.1',ready:true});
  if(r==='accounts')return Response.json({accounts:[{id:accountId,profileId:accountId,authorized:true,state:'ready'}]});
  if(r==='projects')return Response.json({projects:[{id:projectId}]});
  if(r==='project-conversations')return Response.json({projectId,cursor:null,conversations:[A,B,C].map(id=>({id,projectId}))});
  assert.fail('unexpected route '+r);
 };
 return {posts,run:()=>runLabTeamWorkflow({baseUrl:'http://127.0.0.1:38479',token:'fake',accountId,projectId,employees,
  dataDir,membersDb,fetchImpl,onProgress:r=>saved.push(r),wait:async()=>{}})};
}
test('C plans, A and B each implement, code passes 13 local checks, and C reviews',async t=>{
 const f=fixture(t),r=await f.run();assert.equal(r.passed,true);assert.equal(r.testsPassed,13);assert.deepEqual(f.posts,[C,A,B,C]);
});
test('rejects outputs outside the finite expression set',()=>{
 for(const expr of ['process.exit()','value=1','Math.max(100,value)','Math.min(100,Math.max(0,value));process.exit()'])assert.throws(()=>validateLabExpression('A',expr));
});
test('unsafe model output halts before B and review',async t=>{
 const f=fixture(t,{bad:true});await assert.rejects(f.run(),/LAB_EXPRESSION_NOT_ALLOWED/);assert.deepEqual(f.posts,[C,A]);
});
test('cross-chat receipt halts immediately',async t=>{
 const f=fixture(t,{wrongScope:true});await assert.rejects(f.run(),/LAB_WORKFLOW_WRONG_JOB/);assert.deepEqual(f.posts,[C]);
});
