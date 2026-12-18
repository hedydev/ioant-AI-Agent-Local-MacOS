const str={type:'string'},integer={type:'integer'};
const scope={type:'object',additionalProperties:false,required:['projectKey','memberId','generation','dispatchId','workspaceId'],properties:{projectKey:str,memberId:str,generation:{type:'integer',minimum:1},dispatchId:str,workspaceId:str}};
const specs={
 source_list:{required:['expectedCommit'],properties:{expectedCommit:str,offset:integer,limit:integer}},
 source_read:{required:['path','expectedCommit'],properties:{path:str,expectedCommit:str,offset:integer,limit:integer}},
 source_search:{required:['query','expectedCommit','paths'],properties:{query:str,expectedCommit:str,paths:{type:'array',items:str},limit:integer}},
 source_patch:{required:['path','expectedCommit','expectedDigest','before','after'],properties:{path:str,expectedCommit:str,expectedDigest:str,before:str,after:str}},
 workspace_status:{required:[],properties:{}},
 git_commit:{required:['expectedCommit','paths','message'],properties:{expectedCommit:str,paths:{type:'array',items:str},message:str}},
 shell_submit:{required:['id','command'],properties:{id:str,command:str,cwd:str,timeout_seconds:{type:'integer',minimum:1,maximum:3600}}},
 shell_result:{required:['id'],properties:{id:str}},shell_cancel:{required:['id'],properties:{id:str}}
};
const prefix='openclaw_team_';
export function createTeamDevelopmentTools({router,resolvePrincipal}={}){
 if(!router||typeof resolvePrincipal!=='function')throw Error('team_mcp_dependencies_required');
 return {
  catalog(){return router.available().filter(k=>Object.hasOwn(specs,k)).map(k=>({name:prefix+k,description:'Authorized team workspace operation: '+k,inputSchema:{type:'object',additionalProperties:false,required:['scope',...specs[k].required],properties:{scope,...specs[k].properties}}}));},
  async call(name,args,transportContext){
   if(typeof name!=='string'||!name.startsWith(prefix))throw Error('team_tool_unknown');
   const key=name.slice(prefix.length);
   if(!Object.hasOwn(specs,key)||!router.available().includes(key))throw Error('team_tool_unavailable');
   const principal=await resolvePrincipal(transportContext);
   if(!principal)throw Error('team_principal_unverified');
   return router.execute(principal,key,args);
  }
 };
}
