import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,realpathSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createTeamProjectSetup,discoverTeamCheckoutOptions,parseProjectSetupRemote} from '../console/team-project-setup.mjs';
import {openTeamService} from '../console/team-service.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';
import {projectKeyFor} from '../console/web/team-project-setup-ui.js';

const id='g-p-'+'a'.repeat(32),other='g-p-'+'b'.repeat(32);
const a={projectKey:'mission-one',label:'Mission One',repository:'owner/mission',providerProjectId:id};
const directory=t=>{const root=mkdtempSync(join(tmpdir(),'team-setup-'));t.after(()=>rmSync(root,{recursive:true,force:true}));return root;};
test('remote parsing only emits bare GitHub identities',()=>{
 assert.equal(parseProjectSetupRemote('git@github.com:owner/a.git'),'owner/a');
 assert.equal(parseProjectSetupRemote('https://github.com/owner/a.git'),'owner/a');
 assert.equal(parseProjectSetupRemote('ssh://git@github.com/owner/a-test'),'owner/a-test');
 for(const url of ['https://gh-token@github.com/owner/a','file:///tmp/a','https://elsewhere/owner/a','git@github.com:../a','https://github.com/owner/a/../../b'])
  assert.equal(parseProjectSetupRemote(url),null);
 assert.equal(projectKeyFor('owner/2_Test_Repo'),'project-2-test-repo');
});
test('checkout discovery reads local remote config without fetching or running repo code',async t=>{
 const root=directory(t),repo=join(root,'checkout'),unrelated=join(root,'not-a-repository');
 mkdirSync(repo);mkdirSync(unrelated);
 execFileSync('/usr/bin/git',['-C',repo,'init','-q']);
 execFileSync('/usr/bin/git',['-C',repo,'remote','add','origin','git@github.com:owner/mission.git']);
 assert.deepEqual(await discoverTeamCheckoutOptions(root),[{repository:'owner/mission'}]);
});
test('verify exact repository and authorized ChatGPT account/project instead of trusting browser input',async()=>{
 let enabled=true;
 const setup=createTeamProjectSetup({root:'/opt/workspace',accountId:'profile',discoverRepositories:async()=>[{repository:'owner/mission'}],
  client:{accounts:async()=>({accounts:[{id:'profile',profileId:'profile',authorized:enabled,state:'ready'}]}),
   projects:async key=>{assert.equal(key,'profile');return {projects:[{id,name:'Chat project'},{id:other,name:'Another project'}]};}}});
 assert.equal((await setup.verify(a)).providerProjectName,'Chat project');
 await assert.rejects(setup.verify({...a,repository:'unknown/a'}),/selection_not_verified/);
 enabled=false;assert.equal((await setup.options()).chatDiscoveryAvailable,false);await assert.rejects(setup.verify(a),/provider_not_ready/);
});
test('owner-only project creation is durable, idempotent, isolated and cannot create a second mapping to the same ChatGPT project',async t=>{
 const root=directory(t),managed=new Map(),denied=async()=>{throw Error('execution_not_allowed');};
 const base=createTeamProjectSetup({root:'/opt/workspace',accountId:'profile',discoverRepositories:async()=>[{repository:'owner/mission'}],
  client:{accounts:async()=>({accounts:[{id:'profile',profileId:'profile',authorized:true,state:'ready'}]}),
   projects:async()=>({projects:[{id,name:'Chat project'},{id:other,name:'Another'}]})}});
 const open=()=>openTeamService({dataRoot:join(root,'data'),workspaceRoot:join(root,'work'),providers:new Map(),adapters:{
  projectSetup:{...base,register:r=>managed.set(r.projectKey,r)},policy:async p=>({authorized:managed.has(p),paused:true}), 
  resolveSession:denied,resolveRepository:denied,resolveBase:denied,acquireLeases:denied,verifyLeases:denied,
  buildContext:denied,health:async()=>[],verifyTaskEvidence:denied,withSettlementLock:denied,verifyAcceptance:denied,revokeTaskAccess:denied}});
 let service=open();t.after(()=>service.close());
 const operator=()=>createTeamOperator({service,authorize:async(principal,{projectKey})=>principal==='owner'&&managed.has(projectKey),authorizeProjectSetup:async principal=>principal==='owner'});
 const request={action:'createStandaloneProject',project:a};
 await assert.rejects(operator()('other',request),/operator_access_denied/);
 assert.equal((await operator()('owner',{action:'projectSetupOptions'})).chatProjects.length,2);
 const created=await operator()('owner',request);
 assert.equal(created.projectKey,a.projectKey);assert.equal(created.leadBound,false);assert.equal(created.automaticDispatchEnabled,false);
 assert.deepEqual(await operator()('owner',request),created);
 assert.equal((await operator()('owner',{action:'projectSetupOptions'})).chatProjects.length,1);
 await assert.rejects(operator()('owner',{...request,project:{...a,projectKey:'another-project'}}),/team_chat_project_already_registered/);
 await assert.rejects(operator()('owner',{...request,project:{...a,label:'Collision'}}),/team_project_key_conflict/);
 const board=await service.board(a.projectKey);
 assert.equal(board.members.length,0);assert.equal(board.tasks.length,0);assert.equal(board.ownerLeadProposalEnabled,false);
 await service.close();managed.clear();service=open();
 const rows=(await operator()('owner',{action:'dashboard'})).projects;
 assert.deepEqual(rows.map(r=>[r.projectKey,r.label,r.repository]),[[a.projectKey,a.label,a.repository]]);
 assert.equal((await service.getChatProject(a.projectKey)).providerProjectId,id);
});

test('local-only child remains under its workspace and reflects the real Git branch and checkout without a provider',async t=>{
 const root=directory(t),repo=join(root,'tank-local');
 mkdirSync(repo);execFileSync('/usr/bin/git',['-C',repo,'init','-q','-b','game-start']);
 const base=createTeamProjectSetup({root});
 const denied=async()=>{throw Error('execution_not_allowed');};
 const managed=new Map();
 const service=openTeamService({dataRoot:join(root,'private-state'),workspaceRoot:join(root,'work'),providers:new Map(),adapters:{
  projectSetup:{...base,register:r=>managed.set(r.projectKey,r)},policy:async p=>({authorized:p==='lab'||managed.has(p),paused:true}),
  resolveSession:denied,resolveRepository:denied,resolveBase:denied,acquireLeases:denied,verifyLeases:denied,
  buildContext:denied,health:async()=>[],verifyTaskEvidence:denied,withSettlementLock:denied,verifyAcceptance:denied,revokeTaskAccess:denied}});
 t.after(()=>service.close());
 await service.registerProjectType('lab','development');
 const options=await service.projectSetupOptions();
 assert.deepEqual(options.workspaces.map(x=>x.projectKey),['lab']);assert.deepEqual(options.chatProjects,[]);
 const created=await service.createStandaloneProject({projectKey:'tank',label:'坦克大战',checkoutId:'tank-local',parentProjectKey:'lab'});
 assert.equal(created.parentProjectKey,'lab');assert.equal(created.providerProjectId,null);
 assert.equal(created.workingDirectory,realpathSync(repo));assert.equal(created.repository,null);
 assert.equal((await service.getChatProject('tank')),null);
 const snapshot=await service.board('tank');
 assert.equal(snapshot.projectGit.branch,'game-start');assert.equal(snapshot.projectGit.hasRemote,false);
 assert.equal(snapshot.projectGit.available,true);assert.equal(snapshot.tasks.length,0);
 execFileSync('/usr/bin/git',['-C',repo,'symbolic-ref','HEAD','refs/heads/next-step']);
 const changed=await service.board('tank');assert.equal(changed.projectGit.branch,'next-step');
 const all=service.listProjects();
 assert.equal(all.find(p=>p.projectKey==='tank').projectKind,'development');
 assert.equal(all.find(p=>p.projectKey==='lab').projectKind,'workspace');
 const again=await service.createStandaloneProject({projectKey:'tank',label:'坦克大战',checkoutId:'tank-local',parentProjectKey:'lab'});
 assert.deepEqual(again,created);
 await assert.rejects(service.createStandaloneProject({projectKey:'duplicate',label:'Duplicate',checkoutId:'tank-local',parentProjectKey:'lab'}),/checkout_already_registered/);
 await assert.rejects(service.createStandaloneProject({projectKey:'nested',label:'Nested',checkoutId:'tank-local',parentProjectKey:'tank'}),/workspace_not_available/);
 await assert.rejects(service.createStandaloneProject({projectKey:'escape',label:'Escape',checkoutId:'../elsewhere',parentProjectKey:'lab'}),/invalid_new_team_project/);
});

test('development pages explain workspace staffing restrictions without promising assignment',async()=>{
 const {projectHiringView}=await import('../console/web/team-project-setup-ui.js');
 assert.equal(projectHiringView({projectKind:'workspace'}).available,true);
 const child=projectHiringView({projectKind:'development',parentProjectKey:'lab'});
 assert.equal(child.available,false);assert.equal(child.parentProjectKey,'lab');assert.match(child.details,/不能直接分配/);
 const independent=projectHiringView({projectKind:'development',parentProjectKey:null});
 assert.equal(independent.available,false);assert.equal(independent.parentProjectKey,null);
});

test('an existing local project can link one independent ChatGPT Project without replacement, hiring or dispatch',async t=>{
 const root=directory(t),repo=join(root,'cinder-vow'),second=join(root,'second');
 for(const dir of [repo,second]){mkdirSync(dir);execFileSync('/usr/bin/git',['-C',dir,'init','-q','-b','main']);}
 const managed=new Map(),calls=[];
 const base=createTeamProjectSetup({root,accountId:'profile',client:{
  accounts:async()=>({accounts:[{id:'profile',profileId:'profile',authorized:true,state:'ready'}]}),
  projects:async accountId=>{calls.push(accountId);return {projects:[{id,name:'Cinder Vow'},{id:other,name:'Workspace Chats'}]};},
 }});
 const denied=async()=>{throw Error('execution_not_allowed');};
 const service=openTeamService({dataRoot:join(root,'data'),workspaceRoot:join(root,'work'),providers:new Map(),adapters:{
  projectSetup:{...base,register:r=>managed.set(r.projectKey,r)},policy:async p=>({authorized:p==='lab'||managed.has(p),paused:true}),
  resolveSession:denied,resolveRepository:denied,resolveBase:denied,acquireLeases:denied,verifyLeases:denied,buildContext:denied,
  health:async()=>[],verifyTaskEvidence:denied,withSettlementLock:denied,verifyAcceptance:denied,revokeTaskAccess:denied}});
 t.after(()=>service.close());
 await service.registerProjectType('lab','development');
 await service.registerChatProject('lab',{alias:'lab',providerProjectId:other,providerProjectName:'Workspace Chats',projectName:'lab'});
 const input={projectKey:'cv',label:'Cinder Vow',checkoutId:'cinder-vow',parentProjectKey:'lab'};
 const seeded=await service.createStandaloneProject(input);
 assert.equal(calls.length,0,'local project creation should not contact ChatGPT');
 const operator=createTeamOperator({service,authorize:async (principal,{projectKey})=>principal==='owner'&&managed.has(projectKey)});
 const request={action:'linkStandaloneChatProject',projectKey:'cv',providerProjectId:id};
 await assert.rejects(operator('not-owner',request),/operator_access_denied/);
 assert.deepEqual((await operator('owner',{action:'standaloneChatProjectOptions',projectKey:'cv'})).chatProjects,[{id,name:'Cinder Vow'}]);
 await assert.rejects(operator('owner',{...request,providerProjectId:other}),/team_chat_project_already_registered/);
 const bound=await operator('owner',request);assert.equal(bound.providerProjectId,id);
 assert.deepEqual(await operator('owner',request),bound);
 await assert.rejects(operator('owner',{...request,providerProjectId:other}),/chat_project_mapping_conflict/);
 const b=await operator('owner',{action:'board',projectKey:'cv'});
 assert.equal(b.projectChatBinding.providerProjectName,'Cinder Vow');
 assert.equal(b.projectGit.workingDirectory,seeded.workingDirectory);
 assert.equal(b.members.length,0);assert.equal(b.tasks.length,0);assert.equal(b.ownerLeadProposalEnabled,false);
 assert.equal(service.listProjects().find(p=>p.projectKey==='cv').parentProjectKey,'lab');
 await service.createStandaloneProject({projectKey:'second',label:'Second',checkoutId:'second',parentProjectKey:'lab'});
 await assert.rejects(operator('owner',{...request,projectKey:'second'}),/team_chat_project_already_registered/);
});

test('the default folder plan can initialize a new local main without touching any existing folder',async t=>{
 const root=directory(t);
 mkdirSync(join(root,'taken'));
 const setup=createTeamProjectSetup({root});
 const v={projectKey:'new-game',label:'New Game',checkoutMode:'create'};
 const result=await setup.verify(v);
 assert.equal(result.workingDirectory,realpathSync(join(root,'new-game')));
 assert.equal(result.repository,null);assert.equal(result.providerProjectId,null);
 assert.equal(execFileSync('/usr/bin/git',['-C',result.workingDirectory,'symbolic-ref','--short','HEAD'],{encoding:'utf8'}).trim(),'main');
 await assert.rejects(setup.verify(v),/team_checkout_directory_exists/);
 await assert.rejects(setup.verify({...v,projectKey:'taken'}),/team_checkout_directory_exists/);
 assert.equal((await setup.options()).checkouts.some(c=>c.checkoutId==='taken'),false);
});

test('one confirmation auto-initializes local Git, provisions AL names, and safely resumes a pending receipt',async t=>{
 const root=directory(t),managed=new Map(),external=new Map(),times=[];
 const base=createTeamProjectSetup({root,accountId:'profile',client:{
  accounts:async()=>({accounts:[{id:'profile',profileId:'profile',authorized:true,state:'ready'}]}),
  projects:async()=>({projects:[...external.values()]}),
 }});
 const denied=async()=>{throw Error('execution_not_allowed');};
 let complete=false;
 const alProjects={ready:async()=>true,async create(input){
  times.push(input);
  if(!complete)return {...input,state:'uncertain',projectId:null};
  external.set(id,{id,name:input.name});
  return {...input,state:'complete',projectId:id};
 }};
 const service=openTeamService({dataRoot:join(root,'private-state'),workspaceRoot:join(root,'work'),providers:new Map(),adapters:{
  projectSetup:{...base,alProjects,register:r=>managed.set(r.projectKey,r)},policy:async p=>({authorized:p==='lab'||managed.has(p),paused:true}),
  resolveSession:denied,resolveRepository:denied,resolveBase:denied,acquireLeases:denied,verifyLeases:denied,buildContext:denied,
  health:async()=>[],verifyTaskEvidence:denied,withSettlementLock:denied,verifyAcceptance:denied,revokeTaskAccess:denied}});
 t.after(()=>service.close());
 await service.registerProjectType('lab','development');
 assert.equal((await service.projectSetupOptions()).automaticChatProject,true);
 const result=await service.createStandaloneProject({projectKey:'next',label:'Next Game',checkoutMode:'create',chatMode:'create',parentProjectKey:'lab'});
 assert.equal(result.chatProvision.state,'uncertain');assert.equal(result.providerProjectId,null);
 const after=await service.board('next');assert.equal(after.projectGit.branch,'main');assert.equal(after.chatProvision.state,'uncertain');
 complete=true;
 const bound=await service.provisionStandaloneChatProject('next');
 assert.equal(bound.providerProjectId,id);assert.equal(bound.name,'AL Next Game');assert.deepEqual(times[0],times[1]);
 await service.provisionStandaloneChatProject('next');assert.equal(times.length,2);
 const final=await service.board('next');assert.equal(final.members.length,0);assert.equal(final.tasks.length,0);
 assert.equal(final.projectGit.workingDirectory,realpathSync(join(root,'next')));
});
