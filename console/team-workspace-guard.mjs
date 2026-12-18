import {AsyncLocalStorage} from 'node:async_hooks';
import {createTeamWorkspaceLock} from './team-workspace-lock.mjs';
export function createTeamWorkspaceGuard({store,owner,verifyExclusion}={}){
 if(!store||typeof owner!=='string'||!owner||typeof verifyExclusion!=='function')throw Error('workspace_guard_dependencies_required');
 const local=createTeamWorkspaceLock(),ctx=new AsyncLocalStorage();
 async function assertExclusive(scope){
  const token=ctx.getStore();
  return !!token&&local.assertHeld(scope)&&store.held(scope,token)&&await verifyExclusion(scope)===true;
 }
 async function withWriteLease(scope,fn){
  return local.withWriteLease(scope,async()=>{
   const token=store.acquire(scope,owner);
   // An exception after execution begins leaves the durable reservation for reconciliation.
   let settled=false;
   try{
    return await ctx.run(token,async()=>{
     if(!await assertExclusive(scope)){settled=true;throw Error('workspace_exclusion_unverified');}
     const result=await fn();
     if(!await assertExclusive(scope))throw Error('workspace_exclusion_lost');
     settled=true;return result;
    });
   }finally{if(settled&&!store.release(scope,token))throw Error('workspace_lock_release_unverified');}
  });
 }
 return {withWriteLease,assertExclusive};
}
