// Local operator recovery: adopt an already configured identity, never provision/replay.
import {readFile,writeFile,rename,unlink,readdir,stat,mkdir} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {homedir} from 'node:os';
import {createHash,randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {readPrivateJson} from '../../stage2/workflow-capabilities.mjs';
import {EXECUTION_PARENT} from './project-execution-policy.mjs';
import {ComputerTaskStore,operationId} from './computer-task-store.mjs';
import {loadWorkspaceAccess,resolveWorkspaceRepository,REPOSITORY_ID} from './workspace-access.mjs';
import {generatedProjectBinding} from './workspace-connect.mjs';
import {projectAgentDefinition,verifyNativeProjectDiskConfig,verifyNativeProjectLiveConfig} from './native-project-agent.mjs';
import {projectRole,fullProjectToolPolicy} from './project-access-policy.mjs';
import {REPOSITORY_TASK_GRANT,readRepositoryTaskGrants,validateRepositoryTaskGrants} from './repository-task-policy.mjs';
import {registeredProjectBindings} from './project-binding.mjs';
import {privateExecutionPath} from './project-execution-store.mjs';
import {executionCommand} from './project-execution-command.mjs';
const sha=v=>createHash('sha256').update(v).digest('hex');
const encode=v=>JSON.stringify(v)+'\n';
async function atomic(path,value){const temp=path+'.'+randomUUID()+'.tmp';await writeFile(temp,encode(value),{mode:0o600,flag:'wx'});await rename(temp,path);}
export async function recoveredWorkspaceConnection(record,{parent=EXECUTION_PARENT,grantPath=REPOSITORY_TASK_GRANT,store=new ComputerTaskStore(join(parent,'direct-workspace-connect'),parent)}={}){
 try{
  const audit=await readPrivateJson(join(parent,'workspace-connect-recovery',record.operationId+'.json'));
  if(audit.state!=='resolved'||audit.receiptSHA256!==sha(await readFile(store.path(record.operationId)))||
   !isDeepStrictEqual(readRepositoryTaskGrants(grantPath).projects[audit.binding.projectKey],audit.policy))return null;
  return {state:'connected',operationId:record.operationId,project_key:audit.binding.projectKey,agent:audit.binding.agentId,
   recovered:true,originalState:record.result.state,doNotRepeat:true,nativeAgentCreated:false,
   modelInferenceInvoked:false,computerOperationInvoked:false,pluginRefreshRequired:false,tunnelRestartRequired:false};
 }catch{return null;}
}
export async function reconcileWorkspaceConnect({mode,repository_id,operation_id,review_digest},{
 parent=EXECUTION_PARENT,grantPath=REPOSITORY_TASK_GRANT,configPath=join(homedir(),'.openclaw/openclaw.json'),
 backups=join(homedir(),'.openclaw/backups'),store=new ComputerTaskStore(join(parent,'direct-workspace-connect'),parent),
 accessLoad=loadWorkspaceAccess,resolve=resolveWorkspaceRepository,bindingFor=generatedProjectBinding,workspaceRead=async binding=>{await privateExecutionPath(binding.workspace,true);await privateExecutionPath(join(binding.workspace,'AGENTS.md'));return readFile(join(binding.workspace,'AGENTS.md'),'utf8');},
 liveRead=async()=>{const r=await executionCommand(join(homedir(),'.openclaw/bin/openclaw'),['gateway','call','config.get','--json'],{timeout:60000,limit:2097152});if(!r.ok||r.truncated)throw Error('native_live_config_unavailable');return JSON.parse(r.stdout);}
}={}){
 let maintenance;const outcome=extra=>({operationId:operation_id,doNotRepeat:true,modelInferenceInvoked:false,...extra});
 try{
  if(!['inspect','resolve'].includes(mode)||!operationId.test(operation_id??'')||!REPOSITORY_ID.test(repository_id??''))throw Error('invalid_recovery_input');
  const record=await store.get(operation_id),original=await readFile(store.path(operation_id));
  if(record?.digest!==sha(JSON.stringify(['workspace_connect',repository_id]))||record.state!=='finished'||record.result?.state!=='inconclusive'||record.result.configurationMayHaveChanged!==true)throw Error('original_connection_not_recoverable');
  if(!Number.isFinite(Date.parse(record.startedAt))||!Number.isFinite(Date.parse(record.finishedAt))||Date.parse(record.finishedAt)<Date.parse(record.startedAt))throw Error('original_connection_time_unverified');
  const auditDir=join(parent,'workspace-connect-recovery');await privateExecutionPath(parent,true);
  await mkdir(auditDir,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e;});await privateExecutionPath(auditDir,true);
  const auditPath=join(auditDir,operation_id+'.json');
  const prior=await recoveredWorkspaceConnection(record,{parent,grantPath,store});
  if(prior){if(mode==='inspect')return outcome({...prior,cached:true});const lock=join(dirname(grantPath),'.repository-grants.lock');try{const held=await readPrivateJson(lock);if(isDeepStrictEqual(held,{operationId:operation_id}))await unlink(lock);}catch(e){if(e.code!=='ENOENT')throw e;}return outcome({...prior,cached:true});}
  maintenance=join(auditDir,'.maintenance.lock');try{await writeFile(maintenance,operation_id,{mode:0o600,flag:'wx'});}catch{maintenance=null;throw Error('recovery_busy');}
  const lock=join(dirname(grantPath),'.repository-grants.lock'),lockBytes=await readFile(lock);
  if(!isDeepStrictEqual(await readPrivateJson(lock),{operationId:operation_id}))throw Error('connection_lock_owner_changed');
  const access=await accessLoad();if(!access?.provisionAgents)throw Error('workspace_provisioning_not_enabled');
  const repo=await resolve(access,repository_id),binding=bindingFor(repo),agent=projectAgentDefinition(binding);
  if(await workspaceRead(binding)!==projectRole(binding,{fullAccess:fullProjectToolPolicy(agent)}))throw Error('agent_role_changed');
  const configBytes=await readFile(configPath),actual=await readPrivateJson(configPath);
  if(!isDeepStrictEqual(actual?.agents?.entries?.[binding.agentId],agent))throw Error('target_agent_changed');
  const matches=[];
  for(const name of await readdir(backups)){
   if(!/^repository-connect-[a-f0-9-]{36}$/.test(name))continue;
   const path=join(backups,name,'openclaw.json'),s=await stat(path);
   if(s.mtimeMs<Date.parse(record.startedAt)||s.mtimeMs>Date.parse(record.finishedAt))continue;
   const baseline=await readPrivateJson(path);
   if(baseline.agents?.entries?.[binding.agentId])continue;
   const expected=structuredClone(baseline);expected.agents.entries[binding.agentId]=agent;
   try{verifyNativeProjectDiskConfig(actual,expected);matches.push({path,sha256:sha(await readFile(path))});}catch{}
  }
  if(matches.length!==1)throw Error('unique_original_config_backup_required');
  const live=await liveRead();verifyNativeProjectLiveConfig(live,binding,agent);
  for(const name of ['sourceConfig','config','parsed','resolved'])if(live[name]){
   if(!isDeepStrictEqual(live[name]?.agents?.entries?.[binding.agentId],agent))throw Error('live_agent_changed');
  }
  const grants=readRepositoryTaskGrants(grantPath),policy={agent:binding.agentId,workspace:binding.workspace,repo:repo.repo,
   repository:repo.repository,branch:repo.branch,origins:[repo.origin],scriptRoots:access.scriptRoots,runtimes:access.runtimes};
  if(grants.projects[binding.projectKey]&&!isDeepStrictEqual(grants.projects[binding.projectKey],policy))throw Error('existing_grant_conflict');
  const next=structuredClone(grants);next.projects[binding.projectKey]=policy;validateRepositoryTaskGrants(next);registeredProjectBindings({load:()=>next});
  const evidence={receiptSHA256:sha(original),configSHA256:sha(configBytes),backup:matches[0],binding,policy,
   grantsSHA256:sha(encode(grants)),lockSHA256:sha(lockBytes),repository_id};
  const digest=sha(encode(evidence));
  if(mode==='inspect'){
   await atomic(join(auditDir,operation_id+'.review.json'),{digest,evidence,reviewedAt:new Date().toISOString()});
   return outcome({state:'reviewed',review_digest:digest,project_key:binding.projectKey,evidence});
  }
  const review=await readPrivateJson(join(auditDir,operation_id+'.review.json'));
  if(review_digest!==digest||review.digest!==digest||Date.now()-Date.parse(review.reviewedAt)>600000)throw Error('review_changed_or_expired');
  if(!isDeepStrictEqual(readRepositoryTaskGrants(grantPath),grants)||!original.equals(await readFile(store.path(operation_id)))||
    !configBytes.equals(await readFile(configPath))||!lockBytes.equals(await readFile(lock)))throw Error('recovery_evidence_changed');
  // Durable intent and original grant snapshot precede publication; raw receipt/config untouched.
  const audit={...evidence,state:'prepared',review_digest:digest,preparedAt:new Date().toISOString()};
  await writeFile(join(auditDir,operation_id+'.grants-before.json'),encode(grants),{mode:0o600,flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e;});
  await atomic(auditPath,audit);await atomic(grantPath,next);
  if(!isDeepStrictEqual(readRepositoryTaskGrants(grantPath),next))throw Error('grant_readback_failed');
  await atomic(auditPath,{...audit,state:'resolved',resolvedAt:new Date().toISOString()});
  if(!lockBytes.equals(await readFile(lock)))throw Error('connection_lock_owner_changed');
  await unlink(lock);
  return outcome({state:'connected',project_key:binding.projectKey,agent:binding.agentId,recovered:true,
   originalReceiptPreserved:true,nativeAgentCreated:false,lockReleased:true});
 }catch(e){return outcome({state:'blocked',reason:/^[a-z_]+$/.test(e.message)?e.message:'connection_recovery_requires_review'});}
 finally{if(maintenance)await unlink(maintenance).catch(()=>{});}
}
