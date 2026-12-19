import {resolve} from 'node:path';
import {executeProjectShell} from '../integrations/chatgpt-openclaw/shell-execution.mjs';
import {createShellQueue} from '../integrations/chatgpt-openclaw/shell-queue.mjs';
export function createTeamShellService({authorize,guard,resolveEnforcement,receipts,maxRunning=4,authorizeCapability=null,runShell=executeProjectShell,onLocalTool}={}){
 if(typeof authorize!=='function'||typeof guard?.withWriteLease!=='function'||typeof resolveEnforcement!=='function'||!receipts)throw Error('team_shell_dependencies_required');
 const check=async(principal,lease,name)=>{if(authorizeCapability&&await authorizeCapability(principal,lease,name)!==true)throw Error('team_capability_denied');};
 const queue=createShellQueue({receipts,maxRunning,run:async(request,{principal,scope,signal})=>{
  const lease=await authorize(principal,scope);
  await check(principal,lease,'shell_submit');
  return guard.withWriteLease(lease,async()=>{
   const current=await authorize(principal,scope);
   const enforcement=await resolveEnforcement(current);
   await check(principal,current,'shell_submit');
   const start=Date.now();
   const notify=(outcome,exitCode=null)=>{try{onLocalTool?.(current,{toolName:'project_shell',outcome,durationMs:Date.now()-start,exitCode});}catch{}};
   let result;
   try{result=await runShell({...request,cwd:resolve(current.path,request.cwd)},{projectRoot:current.path,enforcement,signal});}
   catch(e){notify('failed');throw e;}
   if(result.processGroupAbsent!==true){notify('uncertain');throw Error('shell_execution_unsettled');}
   notify(result.ok===true?'completed':'failed',Number.isInteger(result.exitCode)&&result.exitCode>=0&&result.exitCode<=255?result.exitCode:null);
   return result;
  });
 }});
 return {
  async submit(principal,{scope,id,command,cwd='.',timeout_seconds=120}={}){
   const lease=await authorize(principal,scope);
   await check(principal,lease,'shell_submit');
   if(typeof command!=='string'||!command.trim()||command.length>65536||command.includes('\0')||!Number.isInteger(timeout_seconds)||timeout_seconds<1||timeout_seconds>3600)throw Error('invalid_shell_request');
   if(typeof cwd!=='string'||cwd.length>512||cwd.startsWith('/')||cwd.includes('\\')||cwd.split('/').includes('..'))throw Error('invalid_shell_directory');
   // Scope job IDs to a dispatch; do not allow another member to poll or cancel them.
   if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(id))throw Error('invalid_shell_job_id');
   return queue.submit({id:lease.dispatchId+'_'+id,projectKey:lease.projectKey,request:{command,cwd,timeout_seconds},context:{principal,scope:structuredClone(scope)}});
  },
  async result(principal,{scope,id}){const lease=await authorize(principal,scope);await check(principal,lease,'shell_result');return queue.result(lease.projectKey,lease.dispatchId+'_'+id);},
  async cancel(principal,{scope,id}){const lease=await authorize(principal,scope);await check(principal,lease,'shell_cancel');return queue.cancel(lease.projectKey,lease.dispatchId+'_'+id);}
 };
}
