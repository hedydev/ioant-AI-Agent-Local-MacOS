import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {openTeamProductRequests} from '../console/team-product-requests.mjs';
import {reviewLabDemand,parseLeaderReply} from '../scripts/team-lab-leader-review.mjs';
const id=n=>String(n).padStart(8,'0')+'-1111-4111-8111-111111111111';
const [C,A,B,accountId]=[1,2,3,4].map(id),projectId='g-p-'+'a'.repeat(32),p='ai-team-lab';
const employees=[['C','lab-lead','lead',C],['A','lab-developer-a','developer',A],['B','lab-developer-b','developer',B]]
 .map(([actor,memberId,role,chatId])=>({actor,memberId,role,chatId,bound:true,generation:1}));
function setup(t){
 const root=mkdtempSync(join(tmpdir(),'lab-review-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const membersDb=join(root,'m.sqlite'),requestsDb=join(root,'r.sqlite');
 const db=new DatabaseSync(membersDb);
 db.exec('CREATE TABLE team_members(project_key TEXT,id TEXT,name TEXT,role TEXT,state TEXT,session_key TEXT,generation INTEGER)');
 for(const e of employees)db.prepare('INSERT INTO team_members VALUES (?,?,?,?,?,?,?)').run(p,e.memberId,e.actor,e.role,'idle',e.chatId,1);
 db.close();
 const roles=new DatabaseSync(join(root,'project-types.sqlite'));roles.exec('CREATE TABLE team_project_roles(project_key TEXT,role TEXT,label TEXT)');roles.close();
 const store=openTeamProductRequests(requestsDb);t.after(()=>store.close());
 const req=store.create(p,'做网页版贪吃蛇');
 const posts=[];
 function run(revision,assistantText,{wrong=false,phase}={}){
  const runDir=join(root,'run-'+revision);mkdirSync(runDir);
  const fetchImpl=async(u,o)=>{
   const r=u.pathname.slice('/v1/provider/'.length);
   if(o.method==='POST'){
    assert.equal(r,'conversations/'+C+'/messages');
    const x=JSON.parse(o.body);posts.push(x);
    assert.equal(x.modelMode,'instant');assert.match(x.text,/lab-developer-a/);
    return Response.json({job:{...x,id:id(10),accountId,conversationId:wrong?A:C,projectVerified:true,status:'complete',submitted:true,completionVerified:true,userMessageId:'u',assistantMessageId:'a',assistantText}});
   }
   if(r==='runtime')return Response.json({protocolVersion:13,providerApiVersion:'1.1',ready:true});
   if(r==='accounts')return Response.json({accounts:[{id:accountId,profileId:accountId,authorized:true,state:'ready'}]});
   if(r==='projects')return Response.json({projects:[{id:projectId}]});
   if(r==='project-conversations')return Response.json({projectId,cursor:null,conversations:[C,A,B].map(id=>({id,projectId}))});
   assert.fail('unexpected '+r);
  };
  return reviewLabDemand({baseUrl:'http://127.0.0.1:38479',token:'fake',accountId,projectId,employees,membersDb,requestsDb,
   requestKey:req.id,revision,phase,runDir,fetchImpl,wait:async()=>{}});
 }
 return {req,store,run,posts};
}
test('clarification, owner answer and verified proposal share one real request; confirmation creates no plan',async t=>{
 const f=setup(t);
 const c=await f.run(1,'{"kind":"clarification","text":"支持手机吗？"}');assert.equal(c.kind,'clarification');
 assert.throws(()=>f.store.answerClarification(p,f.req.id,{expectedRevision:1,body:'需要'}),/product_request_conflict/);
 const a=f.store.answerClarification(p,f.req.id,{expectedRevision:2,body:'需要手机方向键'});
 const r=await f.run(a.revision,'{"kind":"proposal","text":"分逻辑和界面；QA另验收。"}');
 assert.equal(r.kind,'proposal');assert.match(f.posts[1].text,/需要手机方向键/);
 const row=f.store.decide(p,f.req.id,{expectedRevision:r.revision,approve:true});
 assert.equal(row.state,'approved');assert.equal(row.task_plan,null);assert.equal(f.posts.length,2);
});
test('cross-chat completion never modifies a real request',async t=>{
 const f=setup(t);await assert.rejects(f.run(1,'{"kind":"proposal","text":"ignored"}',{wrong:true}),/LAB_LEAD_JOB_SCOPE_UNVERIFIED/);
 assert.equal(f.store.get(p,f.req.id).state,'submitted');
});
test('model cannot supply privileged actions or task plan',()=>{
 assert.throws(()=>parseLeaderReply('{"kind":"proposal","text":"foo","plans":[]}'),/LAB_LEAD_REPLY_FORMAT_INVALID/);
 assert.throws(()=>parseLeaderReply('{"kind":"approve","text":"foo"}'),/LAB_LEAD_REPLY_FORMAT_INVALID/);
 assert.deepEqual(parseLeaderReply('<escape>{"kind":"proposal","text":"foo"}</escape>'),{kind:'proposal',text:'foo'});
});

test('staffing checks only after confirmed proposal, and adds no executable task plan',async t=>{
 const f=setup(t);
 await assert.rejects(f.run(1,'{"kind":"staffing","text":"缺 QA"}',{phase:'staffing'}),/LAB_LEAD_PRECONDITION_CHANGED/);
 assert.equal(f.posts.length,0);
 f.store.propose(p,f.req.id,{expectedRevision:1,proposal:'方案'});
 const a=f.store.decide(p,f.req.id,{expectedRevision:2,approve:true});
 const r=await f.run(a.revision,'{"kind":"staffing","text":"缺 QA 和运维","roles":[{"role":"qa","count":1,"reason":"独立验收"},{"role":"devops","count":1,"reason":"预览发布"}]}',{phase:'staffing'});
 assert.equal(r.kind,'staffing');
 assert.equal(JSON.parse(f.store.staffingReview(p,f.req.id,a.revision)).text,'缺 QA 和运维');
 assert.equal(f.store.get(p,f.req.id).task_plan,null);
 assert.match(f.posts[0].text,/"registeredRoles":/);assert.match(f.posts[0].text,/do not|not from a standard team template/i);
});
