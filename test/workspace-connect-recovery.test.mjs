import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,realpath,mkdir,writeFile,readFile,rm,utimes} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {createHash} from 'node:crypto';
import {ComputerTaskStore} from '../integrations/chatgpt-openclaw/computer-task-store.mjs';
import {generatedProjectBinding,connectWorkspaceProject} from '../integrations/chatgpt-openclaw/workspace-connect.mjs';
import {projectAgentDefinition} from '../integrations/chatgpt-openclaw/native-project-agent.mjs';
import {projectRole,fullProjectToolPolicy} from '../integrations/chatgpt-openclaw/project-access-policy.mjs';
import {reconcileWorkspaceConnect} from '../integrations/chatgpt-openclaw/workspace-connect-recovery.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
async function fixture(t){
 const parent=await realpath(await mkdtemp(join(tmpdir(),'connect-recovery-')));t.after(()=>rm(parent,{recursive:true,force:true}));
 const store=new ComputerTaskStore(join(parent,'receipts'),parent),id='recover_connect_0001',rid='b'.repeat(24);
 const repo={repository_id:rid,name:'Fixture',repo:join(parent,'repo'),repository:'github.com/test/fixture',branch:'main',origin:'git@github.com:test/fixture.git'};
 const binding=generatedProjectBinding(repo),agent=projectAgentDefinition(binding),baseline={agents:{entries:{main:{name:'owner'}}}};
 const actual=structuredClone(baseline);actual.agents.entries[binding.agentId]=agent;
 const configPath=join(parent,'config.json'),backups=join(parent,'backups'),backup=join(backups,'repository-connect-00000000-0000-0000-0000-000000000001');await mkdir(backups,{mode:0o700});await mkdir(backup,{mode:0o700});
 await writeFile(configPath,JSON.stringify(actual),{mode:0o600});await writeFile(join(backup,'openclaw.json'),JSON.stringify(baseline),{mode:0o600});
 await store.begin(id,sha(JSON.stringify(['workspace_connect',rid])));await store.finish(id,sha(JSON.stringify(['workspace_connect',rid])),{state:'inconclusive',configurationMayHaveChanged:true});
 const rec=await store.get(id);await utimes(join(backup,'openclaw.json'),new Date(rec.startedAt),new Date(rec.startedAt));
 const lock=join(parent,'.repository-grants.lock');await writeFile(lock,JSON.stringify({operationId:id}),{mode:0o600});
 const options={parent,store,grantPath:join(parent,'grants.json'),configPath,backups,accessLoad:async()=>({provisionAgents:true,scriptRoots:['scripts'],runtimes:{node:process.execPath}}),resolve:async()=>repo,workspaceRead:async()=>projectRole(binding,{fullAccess:fullProjectToolPolicy(agent)}),liveRead:async()=>({sourceConfig:actual,config:actual})};
 const input={mode:'inspect',repository_id:rid,operation_id:id};return {parent,store,id,rid,binding,actual,options,input,lock};
}
test('adopt existing identity once, preserve receipt/config, release exact lock, cached MCP result exposes recovery',async t=>{
 const f=await fixture(t),before=await readFile(f.store.path(f.id)),config=await readFile(f.options.configPath);
 const review=await reconcileWorkspaceConnect(f.input,f.options);assert.equal(review.state,'reviewed',JSON.stringify(review));
 const result=await reconcileWorkspaceConnect({...f.input,mode:'resolve',review_digest:review.review_digest},f.options);assert.equal(result.state,'connected',JSON.stringify(result));
 assert.deepEqual(await readFile(f.store.path(f.id)),before);assert.deepEqual(await readFile(f.options.configPath),config);await assert.rejects(readFile(f.lock),{code:'ENOENT'});
 const cached=await connectWorkspaceProject({operation_id:f.id,repository_id:f.rid},{store:f.store,grantPath:f.options.grantPath,provision:()=>assert.fail('no replay')});assert.equal(cached.recovered,true);assert.equal(cached.state,'connected');
 await writeFile(f.lock,JSON.stringify({operationId:'another_connect_0002'}),{mode:0o600});
 const repeat=await reconcileWorkspaceConnect({...f.input,mode:'resolve'},f.options);assert.equal(repeat.cached,true);assert.equal(JSON.parse(await readFile(f.lock)).operationId,'another_connect_0002');
});
for(const kind of ['target','other-agent','role','live','lock','receipt','review'])test('refuses changed '+kind+' without publishing or deleting lock',async t=>{
 const f=await fixture(t),review=await reconcileWorkspaceConnect(f.input,f.options);assert.equal(review.state,'reviewed');
 if(kind==='target'){f.actual.agents.entries[f.binding.agentId].name='changed';await writeFile(f.options.configPath,JSON.stringify(f.actual),{mode:0o600});}
 if(kind==='other-agent'){f.actual.agents.entries.main.name='changed';await writeFile(f.options.configPath,JSON.stringify(f.actual),{mode:0o600});}
 if(kind==='role')f.options.workspaceRead=async()=> 'unreviewed';
 if(kind==='live')f.options.liveRead=async()=>({config:{agents:{entries:{}}}});
 if(kind==='lock')await writeFile(f.lock,JSON.stringify({operationId:'another_connect_0002'}),{mode:0o600});
 if(kind==='receipt'){const r=await f.store.get(f.id);r.result.reason='changed';await writeFile(f.store.path(f.id),JSON.stringify(r),{mode:0o600});}
 const result=await reconcileWorkspaceConnect({...f.input,mode:'resolve',review_digest:kind==='review'?'0'.repeat(64):review.review_digest},f.options);assert.equal(result.state,'blocked');await readFile(f.lock);await assert.rejects(readFile(f.options.grantPath),{code:'ENOENT'});
});
test('refuses ambiguous original backups and preserves a busy maintenance reservation',async t=>{
 const f=await fixture(t);const first=await reconcileWorkspaceConnect(f.input,f.options);assert.equal(first.state,'reviewed');
 await writeFile(join(f.parent,'workspace-connect-recovery/.maintenance.lock'),'other-owner',{mode:0o600});
 const busy=await reconcileWorkspaceConnect(f.input,f.options);assert.equal(busy.reason,'recovery_busy');
 assert.equal(await readFile(join(f.parent,'workspace-connect-recovery/.maintenance.lock'),'utf8'),'other-owner');
 await rm(join(f.parent,'workspace-connect-recovery/.maintenance.lock'));
 const path=join(f.options.backups,'repository-connect-00000000-0000-0000-0000-000000000002');await mkdir(path,{mode:0o700});
 const source=join(f.options.backups,'repository-connect-00000000-0000-0000-0000-000000000001/openclaw.json');await writeFile(join(path,'openclaw.json'),await readFile(source),{mode:0o600});
 const r=await f.store.get(f.id);await utimes(join(path,'openclaw.json'),new Date(r.startedAt),new Date(r.startedAt));
 assert.equal((await reconcileWorkspaceConnect(f.input,f.options)).reason,'unique_original_config_backup_required');await readFile(f.lock);
});
test('publication adds only the requested grant and interrupted post-publication lock release can finish',async t=>{
 const f=await fixture(t),other=generatedProjectBinding({name:'Other',repository_id:'c'.repeat(24)});
 const policy={agent:other.agentId,workspace:other.workspace,repo:join(f.parent,'other'),repository:'github.com/test/other',branch:'main',origins:['git@github.com:test/other.git'],scriptRoots:['scripts'],runtimes:{node:process.execPath}};
 await writeFile(f.options.grantPath,JSON.stringify({schemaVersion:1,projects:{[other.projectKey]:policy}}),{mode:0o600});
 const review=await reconcileWorkspaceConnect(f.input,f.options);
 assert.equal((await reconcileWorkspaceConnect({...f.input,mode:'resolve',review_digest:review.review_digest},f.options)).state,'connected');
 assert.deepEqual(JSON.parse(await readFile(f.options.grantPath)).projects[other.projectKey],policy);
 await writeFile(f.lock,JSON.stringify({operationId:f.id}),{mode:0o600});
 assert.equal((await reconcileWorkspaceConnect(f.input,f.options)).cached,true);await readFile(f.lock); // inspect is read-only
 assert.equal((await reconcileWorkspaceConnect({...f.input,mode:'resolve'},f.options)).cached,true);await assert.rejects(readFile(f.lock),{code:'ENOENT'});
});
