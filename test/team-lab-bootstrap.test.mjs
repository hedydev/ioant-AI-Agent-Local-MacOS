import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {bootstrapTeamLab} from '../scripts/team-lab-bootstrap.mjs';
import {openTeamMembers} from '../console/team-members.mjs';

const projectId='g-p-'+'f'.repeat(32),accountId='11111111-1111-4111-8111-111111111111';
const id=n=>String(n).padStart(8,'0')+'-1111-4111-8111-111111111111';
function setup(t){
 const dataRoot=fs.realpathSync(fs.mkdtempSync(join(tmpdir(),'team-lab-')));
 t.after(()=>fs.rmSync(dataRoot,{recursive:true,force:true}));
 const jobs=new Map(),titles=new Map(),posts=[],renames=[];
 const client={
  runtime:async()=>({protocolVersion:13,providerApiVersion:'1.1',ready:true,capabilities:{createConversation:true,renameConversation:true,persistentRequestIds:true}}),
  accounts:async()=>({accounts:[{id:accountId,profileId:accountId,authorized:true,state:'ready'}]}),
  projects:async()=>({projects:[{id:projectId,name:'AI-Team-Lab'}]}),
  projectConversations:async()=>({projectId,conversations:[...titles.keys()].map(id=>({id,projectId})),cursor:null}),
  jobByRequest:async(_account,r)=>{if(!jobs.has(r))throw Error('chatdock_http_404');return {job:jobs.get(r)};},
  conversation:async(_account,id)=>({conversation:{id,title:titles.get(id),projectId}})
 };
 const create=async q=>{
  assert.equal(q.projectId,projectId);assert.equal(q.modelMode,'instant');
  posts.push(q);
  const c=id(posts.length+30),actor=q.text.match(/AI-TEAM-LAB-([ABC])-READY/)[1];
  titles.set(c,'new title');
  const job={id:id(posts.length),accountId,projectId,requestId:q.requestId,conversationId:c,url:'https://chatgpt.com/g/'+projectId+'/c/'+c,
   status:'complete',submitted:true,completionVerified:true,assistantText:'AI-TEAM-LAB-'+actor+'-READY',
   userMessageId:'u-'+c,assistantMessageId:'a-'+c,model:{actualModelSlug:'gpt-instant-fallback'}};
  jobs.set(q.requestId,job);
  return {job};
 };
 const rename=async q=>{
  assert.equal(q.projectId,projectId);renames.push(q);titles.set(q.conversationId,q.title);
  return {verified:true,conversationId:q.conversationId,title:q.title};
 };
 const opts={dataRoot,client,expectedProjectId:projectId,accountId,create,rename,wait:async()=>{}};
 return {opts,posts,renames,create,titles,run:more=>bootstrapTeamLab({...opts,...more})};
}

test('provisions exactly three genuine IDs into native Team stores; rerun and title changes do not recreate Chats',async t=>{
 const f=setup(t);
 const first=await f.run();
 assert.equal(first.count,3);assert.equal(first.automaticDispatchEnabled,false);
 assert.equal(new Set(first.employees.map(e=>e.chatId)).size,3);
 assert.equal(f.posts.length,3);assert.equal(f.renames.length,3);
 const next=await f.run();
 assert.deepEqual(next,first);assert.equal(f.posts.length,3);assert.equal(f.renames.length,3);
 const [c]=first.employees;f.titles.set(c.chatId,'changed title');
 const recovered=await f.run();
 assert.equal(recovered.employees[0].chatId,c.chatId);
 assert.equal(recovered.employees[0].generation,1);assert.equal(f.renames.length,4);assert.equal(f.posts.length,3);
 const db=openTeamMembers(join(f.opts.dataRoot,'members.sqlite'));
 try{assert.equal(db.get('ai-team-lab',c.memberId).session_key,c.chatId);}finally{db.close();}
});

test('duplicate Project name stops before a provider write',async t=>{
 const f=setup(t);
 f.opts.client.projects=async()=>({projects:[{id:projectId,name:'AI-Team-Lab'},{id:'other',name:'AI-Team-Lab'}]});
 await assert.rejects(f.run(),/LAB_PROJECT_NOT_UNIQUE/);assert.equal(f.posts.length,0);
});
test('an ambiguous missing creation never issues a replacement request',async t=>{
 const f=setup(t);let writes=0;
 await assert.rejects(f.run({create:async()=>{writes++;throw Error('link lost');}}),/link lost/);
 await assert.rejects(f.run(),/LAB_PRIOR_CREATE_UNCERTAIN_DO_NOT_RETRY/);
 assert.equal(writes,1);assert.equal(f.posts.length,0);
});
test('reuses a creation which actually finished before the HTTP receipt was lost',async t=>{
 const f=setup(t);
 await assert.rejects(f.run({create:async q=>{await f.create(q);throw Error('link lost');}}),/link lost/);
 const recovered=await f.run();
 assert.equal(recovered.count,3);assert.equal(f.posts.length,3);
 assert.equal(recovered.employees[0].chatId,id(31));
});
