import {validProjectShortCode} from './web/team-project-code.js';
import {isAbsolute} from 'node:path';
import {createTeamLocalGit,validTeamCheckoutId,parseProjectSetupRemote} from './team-local-git.mjs';
export {parseProjectSetupRemote};

const providerId=/^g-p-[a-f0-9]{32}$/;
const slug=/^[a-z][a-z0-9-]{1,63}$/;
const repoId=/^[a-z0-9_-]{1,39}\/[a-z0-9_.-]{1,100}$/i;
const workspace=/^[a-zA-Z0-9_-]{1,128}$/;

export function validateProjectSetupInput(input){
 const {projectKey,label,repository=null,providerProjectId=null,checkoutId=null,checkoutMode='existing',chatMode=null,parentProjectKey=null,shortCode=null}=input??{};
 const wantedChat=chatMode??(providerProjectId?'existing':'none');
 if(shortCode!==null&&!validProjectShortCode(shortCode))throw Error('invalid_project_short_code');
 if(!slug.test(projectKey??'')||typeof label!=='string'||!label.trim()||label.trim().length>80||
    /[\p{Cc}\p{Cf}]/u.test(label)||!['create','existing'].includes(checkoutMode)||checkoutMode==='existing'&&!checkoutId&&!repository||
    checkoutMode==='create'&&(repository!==null||checkoutId!==null&&checkoutId!==projectKey)||checkoutId!==null&&!validTeamCheckoutId(checkoutId)||
    repository!==null&&!repoId.test(repository)||providerProjectId!==null&&!providerId.test(providerProjectId)||
    !['create','existing','none'].includes(wantedChat)||(wantedChat==='existing')!==!!providerProjectId||
    parentProjectKey!==null&&(!workspace.test(parentProjectKey)||parentProjectKey===projectKey))
  throw Error('invalid_new_team_project');
 return {projectKey,label:label.trim(),repository,providerProjectId,checkoutId:checkoutMode==='create'?projectKey:checkoutId,checkoutMode,chatMode:wantedChat,parentProjectKey,...(shortCode===null?{}:{shortCode})};
}
export async function discoverTeamCheckoutOptions(root){
 const rows=await (await createTeamLocalGit(root)).list();
 const repos=new Map(rows.filter(r=>r.repository).map(r=>[r.repository.toLowerCase(),r.repository]));
 return [...repos.values()].sort((a,b)=>a.localeCompare(b)).map(repository=>({repository}));
}
export function createTeamProjectSetup({client,accountId,root,discoverRepositories,localGit}){
 if(!isAbsolute(root??'')||!!client!==!!accountId)throw Error('project_setup_not_configured');
 let pendingLocal;
 const getLocal=()=>localGit??(pendingLocal??=createTeamLocalGit(root).catch(e=>{pendingLocal=undefined;throw e;}));
 const gitFor=async id=>id?(await getLocal()).inspect(id):null;
 async function listChatProjects(){
  if(!client)return [];
  const accounts=await client.accounts();
  if(!accounts.accounts?.some(a=>a.id===accountId&&a.profileId===accountId&&a.authorized===true&&a.state==='ready'))
   throw Error('project_setup_provider_not_ready');
  const result=await client.projects(accountId);
  if(!Array.isArray(result.projects))throw Error('project_setup_projects_unavailable');
  const chatProjects=new Map();
  for(const row of result.projects)if(providerId.test(row?.id??'')&&typeof row.name==='string'&&row.name.trim()&&row.name.length<=200)
   chatProjects.set(row.id,{id:row.id,name:row.name.trim()});
  return [...chatProjects.values()];
 }
 async function options(){
  const [local,chat]=await Promise.all([discoverRepositories?discoverRepositories(root):(await getLocal()).list(),
   listChatProjects().then(chatProjects=>({chatProjects,chatDiscoveryAvailable:!!client}),()=>({chatProjects:[],chatDiscoveryAvailable:false}))]);
  const repositories=[...new Map(local.filter(r=>r.repository).map(r=>[r.repository.toLowerCase(),{repository:r.repository}])).values()];
  return {repositories,checkouts:local.filter(r=>r.checkoutId),localRoot:discoverRepositories?root:(await getLocal()).root,...chat};
 }
 return Object.freeze({options,gitFor,listChatProjects,async verifyChatProject(id){
  if(typeof id!=='string'||!providerId.test(id))throw Error('invalid_chat_project');
  const item=(await listChatProjects()).find(p=>p.id===id);
  if(!item)throw Error('project_setup_selection_not_verified');
  return item;
 },async verify(input){
  const v=validateProjectSetupInput(input);
  if(v.checkoutMode==='create'){
   const chat=v.providerProjectId?await listChatProjects().then(items=>items.find(r=>r.id===v.providerProjectId)):null;
   if(v.providerProjectId&&!chat)throw Error('project_setup_selection_not_verified');
   const found=await (await getLocal()).initialize(v.projectKey);
   return {...v,checkoutId:found.checkoutId,repository:null,workingDirectory:found.workingDirectory,providerProjectName:chat?.name??null};
  }
  const [found,chatProjects]=await Promise.all([
   v.checkoutId?gitFor(v.checkoutId):discoverRepositories?discoverRepositories(root).then(rs=>rs.find(r=>r.repository.toLowerCase()===v.repository.toLowerCase())):
    getLocal().then(l=>l.list()).then(rs=>rs.find(r=>r.repository?.toLowerCase()===v.repository.toLowerCase())),
   v.providerProjectId?listChatProjects():Promise.resolve([]),
  ]);
  const chat=chatProjects.find(r=>r.id===v.providerProjectId);
  if(!found||v.repository&&found.repository?.toLowerCase()!==v.repository.toLowerCase()||v.providerProjectId&&!chat)
   throw Error('project_setup_selection_not_verified');
  return {...v,checkoutId:found.checkoutId??v.checkoutId,repository:found.repository,workingDirectory:found.workingDirectory??null,providerProjectName:chat?.name??null};
 }});
}
