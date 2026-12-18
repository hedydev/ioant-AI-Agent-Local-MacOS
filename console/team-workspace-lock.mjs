import {AsyncLocalStorage} from 'node:async_hooks';
export function createTeamWorkspaceLock(){
 const active=new Map(),context=new AsyncLocalStorage();
 const key=s=>{
  if(!s||typeof s.projectKey!=='string'||typeof s.workspaceId!=='string'||![s.projectKey,s.workspaceId].every(x=>/^[a-zA-Z0-9_-]{1,128}$/.test(x)))throw Error('invalid_workspace_lock_scope');
  return s.projectKey+':'+s.workspaceId;
 };
 const identity=s=>JSON.stringify([s.memberId,s.generation,s.dispatchId]);
 async function withWriteLease(scope,fn){
  const k=key(scope);
  if(typeof fn!=='function')throw Error('workspace_lock_callback_required');
  if(active.has(k))throw Error('workspace_busy');
  const token={key:k,identity:identity(scope)};
  active.set(k,token);
  try{return await context.run(token,fn);}
  finally{if(active.get(k)===token)active.delete(k);}
 }
 function assertHeld(scope){
  const k=key(scope),token=context.getStore();
  return !!token&&active.get(k)===token&&token.identity===identity(scope);
 }
 return {withWriteLease,assertHeld,isBusy:scope=>active.has(key(scope))};
}
