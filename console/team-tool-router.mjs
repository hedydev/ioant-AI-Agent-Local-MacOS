const scopeFields=['projectKey','memberId','generation','dispatchId','workspaceId'];
const definitions={
 source_list:['expectedCommit','offset','limit'],
 source_read:['path','expectedCommit','offset','limit'],
 source_search:['query','expectedCommit','paths','limit'],
 source_patch:['path','expectedCommit','expectedDigest','before','after'],
 workspace_status:[],git_commit:['expectedCommit','paths','message'],
 shell_submit:['id','command','cwd','timeout_seconds'],shell_result:['id'],shell_cancel:['id']
};
export function createTeamToolRouter({list,source,patch,authorize,workspaceStatus,commit,shell,authorizeCapability}={}){
 if(typeof authorize!=='function')throw Error('team_tool_authorizer_required');
 const handlers={source_list:list,source_read:source?.read,source_search:source?.search,source_patch:patch,workspace_status:workspaceStatus,git_commit:commit,shell_submit:shell?.submit,shell_result:shell?.result,shell_cancel:shell?.cancel};
 return {
  available(){return Object.keys(definitions).filter(k=>typeof handlers[k]==='function');},
  async execute(principal,name,args){
   if(!Object.hasOwn(definitions,name)||typeof handlers[name]!=='function')throw Error('team_tool_unavailable');
   if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>k!=='scope'&&!definitions[name].includes(k))||JSON.stringify(args).length>262144)throw Error('invalid_team_tool_arguments');
   const s=args.scope;
   if(!s||typeof s!=='object'||Array.isArray(s)||Object.keys(s).length!==scopeFields.length||!scopeFields.every(k=>Object.hasOwn(s,k))||!Number.isSafeInteger(s.generation)||s.generation<1||scopeFields.filter(k=>k!=='generation').some(k=>typeof s[k]!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(s[k])))throw Error('invalid_team_tool_scope');
   const lease=await authorize(principal,s);
   if(authorizeCapability&&await authorizeCapability(principal,lease,name)!==true)throw Error('team_capability_denied');
   return handlers[name](principal,args);
  }
 };
}
