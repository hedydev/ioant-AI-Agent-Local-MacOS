// Browser debugging is optional transport, never a dependency of repository jobs.
import {InferenceLane} from './inference-lane.mjs';
import {modelResidency} from './model-residency.mjs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {executionEnvironment} from './project-execution-command.mjs';
import {ComputerTaskStore,operationId} from './computer-task-store.mjs';
import {EXECUTION_PARENT} from './project-execution-policy.mjs';
import {EXECUTION_HISTORY_LIMIT} from './project-execution-store.mjs';
import {REPOSITORY_QUEUE_CAPACITY,REPOSITORY_QUEUE_WAIT_MS} from './repository-queue.mjs';
import {loadWorkspaceAccess} from './workspace-access.mjs';
const exec=promisify(execFile);
export async function browserSessionCommand(action){
 const args=['browser','--browser-profile','chrome',action,'--json'];
 const {stdout}=await exec(join(homedir(),'.openclaw/bin/openclaw'),args,
  {env:executionEnvironment(),timeout:20000,maxBuffer:1048576});
 return JSON.parse(stdout);
}
export async function browserSessionStatus({command=browserSessionCommand}={}){
 const results=await Promise.allSettled([command('status'),command('tabs')]);
 const status=results[0].status==='fulfilled'?results[0].value:null;
 const tabs=results[1].status==='fulfilled'?results[1].value?.tabs:null;
 const attached=status?.enabled===true&&status?.running===true&&Array.isArray(tabs)&&tabs.length>0;
 return {state:attached?'connected':status&&Array.isArray(tabs)?'not_attached':'unavailable',
  checkedAt:new Date().toISOString(),serviceRunning:status?.running===true,
  attachedTabCount:Array.isArray(tabs)?tabs.length:null,chromeDebugConnected:attached,
  repositoryExecutionRequiresChromeDebug:false,modelInferenceInvoked:false,
  ...(attached?{}:{nextAction:'For an explicitly requested browser task, connect the existing OpenClaw Chrome Debug session. If Chrome requires a user confirmation, report it; never reinstall, reset permissions or keep reconnecting after cancellation.'})};
}
export async function openclawCapabilities(input,{load=loadWorkspaceAccess,status=browserSessionStatus,residency=modelResidency,laneStatus=()=>new InferenceLane().snapshot()}={}){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length)return {state:'blocked',reason:'invalid_capability_query'};
 const checks=await Promise.allSettled([load(),status(),residency(),laneStatus()]);
 const access=checks[0].status==='fulfilled'?checks[0].value:null;
 return {state:'capabilities',readOnly:true,modelInferenceInvoked:false,
 awsServers:{catalog:'openclaw_servers',cloudSnapshot:'openclaw_aws_inventory',sshInspect:'openclaw_server_inspect',register:'openclaw_server_register',requiresLocalAwsLogin:true,console:'http://127.0.0.1:18519/servers',refresh:'manual_or_scheduled',credentials:'local_only'},
  repositoryTasks:{implemented:true,queue:{capacity:REPOSITORY_QUEUE_CAPACITY,maxRunning:1,maxWaiting:2,waitTimeoutSeconds:REPOSITORY_QUEUE_WAIT_MS/1000},workspaceAccessConfigured:!!access,projectConnectForNewRepositories:true,
   executionHistory:{hotLimit:EXECUTION_HISTORY_LIMIT,archiveLookupVersion:1,archiveControl:'local_console',retainsOperationClaims:true},
   workspaceModes:['current','in_place','isolated'],defaultWorkspaceMode:'current',execution:'deterministic_async',
   catalogRequirement:'If project_execute has no workspace_mode parameter, refresh the plugin tools; verify current mode is present; never create a separate checkout unless the user explicitly requests one.',
   requiresChromeDebug:false,requiresComputerControl:false,requiresLocalModel:false,
   tools:['openclaw_project_inspect','openclaw_workspace_projects','openclaw_project_connect','openclaw_project_execute','openclaw_project_result','openclaw_project_report']},
  nativeDesktop:{tool:'openclaw_computer_task',permissionPerProject:true,localModelRequired:true,agentTimeoutSeconds:300,execution:'asynchronous',sessionScope:'operation',maxConcurrentMcpJobs:1,queueCapacity:4,queueWaitSeconds:300,
   preferredFor:'Bounded native UI/Agent tasks. Git clone/update, scripts, builds and tests prefer repositoryTasks.',
   nativeInputRequiresChromeDebug:false,browserDomActionsMayRequireBrowserConsent:true},
  localInference:{laneStatus:checks[3].status==='fulfilled'?checks[3].value:{state:'unavailable'},residency:checks[2].status==='fulfilled'?checks[2].value:{state:'unavailable'},settingsChanged:false,scope:'MCP computer jobs serialized; direct OpenClaw UI/local-chat and external Ollama clients are outside this lane. Existing idle unloading remains unchanged.'},
  browser:checks[1].status==='fulfilled'?checks[1].value:{state:'unavailable',chromeDebugConnected:false},
  instructions:'Use repository tasks for Git, scripts and reports even when Chrome Debug is off. Only enable browser access for a user-requested browser UI task; never use it as an enrollment or shell workaround.'};
}
export async function browserSession(input,{command=browserSessionCommand,status=()=>browserSessionStatus({command}),
 store=new ComputerTaskStore(join(EXECUTION_PARENT,'direct-browser-connect'))}={}){
 if(!input||typeof input!=='object'||Array.isArray(input)||
  !['status','connect'].includes(input.action)||Object.keys(input).sort().join(',')!==
   (input.action==='status'?'action':'action,operation_id')||
  input.action==='connect'&&(typeof input.operation_id!=='string'||!operationId.test(input.operation_id)))
  return {state:'blocked',reason:'invalid_browser_session_request'};
 if(input.action==='status')return status();
 const id=input.operation_id,digest=createHash('sha256').update('connect_existing_chrome_debug').digest('hex');
 let claim;
 try{
  claim=await store.begin(id,digest);
  if(!claim.created)return claim.record.state==='finished'?{...claim.record.result,cached:true,
   resultScope:'Historical connection attempt; query status for current attachment.'}:
   {state:'inconclusive',operationId:id,doNotRepeat:true,reason:'browser_connection_started_query_same_id'};
  let result=await status();
  if(!result.chromeDebugConnected){await command('start');result=await status();}
  const out={...result,state:result.chromeDebugConnected?'connected':'user_action_required',operationId:id,
   doNotRepeat:true,configurationChanged:false,extensionInstalled:false,permissionsReset:false,
   ...(result.chromeDebugConnected?{}:{reason:'chrome_debug_not_attached',
    nextAction:'The configured browser service is running but no debug tabs are attached. Enable Debug Browser in the existing OpenClaw Chrome extension and complete any Chrome confirmation. Then query status; do not repeat connect under new IDs.'})};
  await store.finish(id,digest,out);return out;
 }catch{
  const out={state:'inconclusive',operationId:id,doNotRepeat:true,reason:'browser_connection_requires_review'};
  if(claim?.created)await store.finish(id,digest,out).catch(()=>{});return out;
 }
}
