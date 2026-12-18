// Creation intent is persisted before Git effects. Never replay uncertain creation.
export function createTeamWorkspaceLease({workspaces,git,resolveBase,verifyMember}={}){
 if(!workspaces||!git||typeof resolveBase!=='function'||typeof verifyMember!=='function')throw new Error('workspace_lease_dependencies_required');
 const check=async(s,r)=>{
  if(await verifyMember(s)!==true)throw new Error('workspace_member_unverified');
  const owned=workspaces.assertOwner(s.projectKey,r.id,s);
  const proof=await git.inspect(owned);
  if(proof.verified!==true||proof.id!==owned.id||proof.projectKey!==s.projectKey||proof.dispatchId!==s.dispatchId||proof.branch!==owned.branch)throw new Error('workspace_identity_unverified');
  return {workspaceId:owned.id,path:owned.path,commit:proof.commit,branch:owned.branch,verified:true};
 };
 return {
  async acquire(s){
   if(await verifyMember(s)!==true)throw new Error('workspace_member_unverified');
   const existing=workspaces.list(s.projectKey).find(r=>r.dispatch_id===s.dispatchId);
   const baseCommit=existing?.base_commit??await resolveBase(s);
   let r=workspaces.reserve({...s,baseCommit});
   if(r.state==='active')return check(s,r);
   if(r.state!=='reserved')throw new Error('workspace_reconciliation_required');
   r=workspaces.transition(s.projectKey,r.id,{expectedState:'reserved',state:'creating',generation:s.generation,verified:true});
   try{
    const proof=await git.create(r);
    if(proof.verified!==true||proof.id!==r.id||proof.projectKey!==s.projectKey||proof.dispatchId!==s.dispatchId||proof.branch!==r.branch||proof.commit!==baseCommit||await verifyMember(s)!==true)throw new Error('workspace_creation_unverified');
    r=workspaces.transition(s.projectKey,r.id,{expectedState:'creating',state:'active',generation:s.generation,verified:true});
   }catch(e){
    workspaces.transition(s.projectKey,r.id,{expectedState:'creating',state:'uncertain',generation:s.generation});
    throw e;
   }
   return check(s,r);
  },
  async verify(s,lease){
   const r=workspaces.get(s.projectKey,lease.workspaceId);
   const proof=await check(s,r);
   return proof.path===lease.path&&proof.commit===lease.commit&&proof.branch===lease.branch;
  }
 };
}
