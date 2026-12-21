const id=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const project=x=>typeof x==='string'&&/^g-p-[a-f0-9]{32}$/.test(x);
const same=(a,b)=>!!a&&!!b&&a.projectKey===b.projectKey&&a.accountId===b.accountId&&a.projectId===b.projectId;
export function createManagedTeamRoutes({managedProjects,enabled,accountId,staticScopes=[],verifyProject,makeEnrollment,makeOwnerClient}){
 if(typeof enabled!=='function'||typeof managedProjects?.get!=='function'||typeof managedProjects?.values!=='function')
  throw Error('managed_team_routes_invalid');
 const scope=p=>{
  const row=managedProjects.get(p);
  if(!enabled(p)||row?.projectKey!==p||!id(accountId)||!project(row?.providerProjectId)||
     staticScopes.some(s=>s.projectKey===p||s.projectId===row.providerProjectId))return null;
  return {projectKey:p,accountId,projectId:row.providerProjectId};
 };
 const byPair=(a,p)=>{
  const matched=[...managedProjects.values()].map(x=>scope(x.projectKey)).filter(s=>s?.accountId===a&&s?.projectId===p);
  return matched.length===1?matched[0]:null;
 };
 const fresh=async s=>{
  if(!s||!same(scope(s.projectKey),s))return false;
  try{const live=await verifyProject(s.projectId);
   return live?.id===s.projectId&&same(scope(s.projectKey),s);}catch{return false;}
 };
 async function use(s,make,f){
  if(!await fresh(s))throw Error('managed_team_project_not_verified');
  return f(make(s));
 }
 return {
  scope,
  enrollment(base){
   const managed=p=>managedProjects.has(p);
   return {
    employeeChatCreator:{
     async authorize(s){
      if(!managed(s.project_key))return await base?.employeeChatCreator?.authorize(s)===true;
      const x=scope(s.project_key);
      return !!x&&x.accountId===s.account_id&&x.projectId===s.project_id&&await fresh(x)&&await makeEnrollment(x).employeeChatCreator.authorize(s)===true;
     },
     async createConversation(q){
      const x=byPair(q.accountId,q.projectId);
      if(x)return use(x,makeEnrollment,t=>t.employeeChatCreator.createConversation(q));
      if([...managedProjects.values()].some(r=>r.providerProjectId===q.projectId))throw Error('managed_team_project_not_verified');
      if(!base)throw Error('chatdock_enrollment_create_denied');
      return base.employeeChatCreator.createConversation(q);
     }
    },
    async resolveSessionEvidence(q,stores){
     if(!managed(q.projectKey))return base?.resolveSessionEvidence(q,stores)??null;
     const x=scope(q.projectKey);return await fresh(x)?makeEnrollment(x).resolveSessionEvidence(q,stores):null;
    },
    employeeOnboardingTransport:{
     async send(q,stores){
      if(managed(q.projectKey))return use(scope(q.projectKey),makeEnrollment,t=>t.employeeOnboardingTransport.send(q,stores));
      if(!base)throw Error('chatdock_enrollment_send_denied');
      return base.employeeOnboardingTransport.send(q,stores);
     },
     async inspect(q,stores){
      if(!managed(q.projectKey))return base?.employeeOnboardingTransport?.inspect(q,stores)??null;
      const x=scope(q.projectKey);return await fresh(x)?makeEnrollment(x).employeeOnboardingTransport.inspect(q,stores):null;
     }
    }
   };
  },
  attachOwnerClient(base){
   return {...base,async postOwnerWorkChat(q){
    const s=byPair(q.accountId,q.projectId);
    if(s)return use(s,makeOwnerClient,c=>c.postOwnerWorkChat(q));
    if([...managedProjects.values()].some(r=>r.providerProjectId===q.projectId))throw Error('managed_team_project_not_verified');
    if(typeof base?.postOwnerWorkChat!=='function')throw Error('owner_chat_scope_denied');
    return base.postOwnerWorkChat(q);
   }};
  }
 };
}
