const errors={
 invalid_new_team_project:'请填写项目名称和标识；如使用已有 Git，请选择工作目录。',
 automatic_chat_project_unavailable:'ChatDock 自动新建 Project 暂不可用。可关联已有或暂不关联。',
 team_checkout_directory_exists:'默认目录已存在，没有覆盖。请选择关联已有目录，或换一个项目标识。',
 team_project_setup_in_progress:'同一项目正在创建，请等它完成。',
 team_checkout_git_init_failed:'Git 初始化未完成，请先核对工作目录，再决定是否重新关联。',
 project_setup_provider_not_ready:'无法核对选中的 ChatGPT Project。可先创建仅本地的开发项目。',
 project_setup_selection_not_verified:'工作目录或 ChatGPT Project 已变动。请刷新选项。',
 team_project_key_conflict:'这个项目标识已被使用，请换一个标识。',
 team_checkout_already_registered:'该本地工作目录已关联到另一开发项目。',
 team_workspace_not_available:'所选工作区已不可用，请刷新选项。',
 team_chat_project_already_registered:'这个 ChatGPT Project 已关联到另一开发项目。',
 team_session_renewed_retry_manually:'会话已恢复，本次未创建。请检查后再确认。',
};
export function projectKeyFor(repository){
 const value=String(repository).split('/').at(-1).normalize('NFKC').trim().toLowerCase();
 if(!value)return '';
 const ascii=value.replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
 if(!ascii)return 'project-'+[...value].slice(0,8).map(ch=>ch.codePointAt(0).toString(36)).join('-');
 const candidate=ascii.replace(/^(?![a-z])/,'project-').slice(0,64).replace(/-+$/,'');
 return candidate.length===1?'project-'+candidate:candidate;
}

export function formatProjectGit(git){
 if(!git?.workingDirectory)return null;
 const branch=git.available?(git.branch??(git.detached?'分离 HEAD':'当前分支未知')):'目录不可用';
 const remote=git.repository??(git.hasRemote?'已配置远端':'仅本地');
 return {directory:git.workingDirectory,branch,remote,commit:git.available?git.commit?.slice(0,8)??null:null};
}

export function bindProjectSetup({api,onCreated,root=document}){
 const get=id=>root.querySelector('#'+id);
 const button=get('newStandaloneProject'),dialog=get('standaloneProjectDialog'),form=get('standaloneProjectForm');
 if(!button||!dialog||!form)return {setEnabled(){},openFor(){}};
 const checkout=get('setupRepository'),chat=get('setupChatProject'),label=get('setupProjectLabel'),key=get('setupProjectKey');
 const parent=get('setupParentProject'),gitPreview=get('setupGitPreview'),mode=get('setupCheckoutMode');
 const existingLabel=get('setupExistingCheckoutLabel'),chatMode=get('setupChatMode'),existingChat=get('setupExistingChatLabel'),chatPreview=get('setupChatPreview');
 const status=get('setupProjectStatus'),submit=get('createStandaloneProject');
 let loaded=false,busy=false,suggested='',checkouts=[],localRoot='',chatModeWasSet=false;
 function fill(select,items,placeholder){
  const previous=select.value;
  select.replaceChildren(new Option(placeholder,''),...items.map(([value,label])=>new Option(label,value)));
  if(items.some(([value])=>value===previous))select.value=previous;
 }
 function showChat(){
  existingChat.hidden=chatMode.value!=='existing';chat.required=chatMode.value==='existing';
  chatPreview.textContent=chatMode.value==='create'?'将新建 AL '+(label.value.trim().replace(/\s+/g,' ')||'〈项目名称〉')+'，仅限项目记忆。':'';
 }
 function showGit(){
  const wantsExisting=mode.value==='existing';
  existingLabel.hidden=!wantsExisting;checkout.required=wantsExisting;
  submit.disabled=busy||!loaded||wantsExisting&&!checkouts.length;
  const selected=checkouts.find(x=>x.checkoutId===checkout.value),details=formatProjectGit(selected?{...selected,available:true}:null);
  gitPreview.textContent=wantsExisting?(details?[details.directory,'分支 '+details.branch,details.remote].join(' · '):''):
   (localRoot&&/^[a-z][a-z0-9-]{1,63}$/.test(key.value)?localRoot+'/'+key.value+' · main · 不创建远端':'确认后会在 Mac 工作区初始化本地 Git。');
 }
 async function load(parentKey){
  if(busy)return;
  busy=true;loaded=false;submit.disabled=true;status.textContent='正在核对 Mac 上的 Git 工作目录…';
  try{
   const options=await api('projectSetupOptions');
   checkouts=options.checkouts;localRoot=options.localRoot??'';
   fill(checkout,checkouts.map(r=>[r.checkoutId,r.checkoutId+' · '+(r.repository??(r.hasRemote?'已配置远端':'仅本地'))]),'选择本地 Git 工作目录');
   fill(parent,options.workspaces.map(r=>[r.projectKey,r.label]),'无（顶层项目）');
   if(parentKey&&options.workspaces.some(r=>r.projectKey===parentKey))parent.value=parentKey;
   fill(chat,options.chatProjects.map(r=>[r.id,r.name]),'请选择未绑定的 Project');
   const auto=chatMode.querySelector('option[value=create]');auto.disabled=options.automaticChatProject!==true;
   if(!chatModeWasSet||chatMode.value==='create'&&auto.disabled)chatMode.value=auto.disabled?'none':'create';
   showChat();
   loaded=true;
   status.textContent=options.chatDiscoveryAvailable?'':'ChatGPT Project 列表暂不可用，仍可创建本地项目。';
   showGit();
  }catch(e){status.textContent=errors[e.message]??'暂时无法核对项目来源。';}
  finally{busy=false;showGit();}
 }
 function openFor(parentKey){
  if(button.hidden||dialog.open)return;
  dialog.showModal();void load(parentKey);
 }
 button.onclick=()=>openFor();
 get('closeStandaloneProject').onclick=()=>{if(!busy)dialog.close();};
 get('reloadProjectSetup').onclick=()=>load();
 mode.onchange=showGit;
 chatMode.onchange=()=>{chatModeWasSet=true;showChat();};
 key.oninput=showGit;
 label.oninput=()=>{if(mode.value==='create'&&(!key.value||key.value===suggested)){suggested=projectKeyFor(label.value);key.value=/^[a-z][a-z0-9-]{1,63}$/.test(suggested)?suggested:'';showGit();}showChat();};
 checkout.onchange=()=>{
  if(!key.value||key.value===suggested){suggested=projectKeyFor(checkout.value);key.value=checkout.value?suggested:'';}
  showGit();
 };
 form.onsubmit=async event=>{
  event.preventDefault();
  if(!loaded||busy||!form.reportValidity())return;
  busy=true;submit.disabled=true;status.textContent='正在创建本地开发项目…';
  try{
   const project={projectKey:key.value.trim(),label:label.value.trim(),checkoutMode:mode.value,checkoutId:mode.value==='existing'?checkout.value:null,
    parentProjectKey:parent.value||null,chatMode:chatMode.value,providerProjectId:chatMode.value==='existing'?chat.value:null};
   const created=await api('createStandaloneProject',{project});
   dialog.close();form.reset();suggested='';chatModeWasSet=false;
   await onCreated(created.projectKey);
  }catch(e){status.textContent=errors[e.message]??'没有确认创建成功。请刷新项目列表核对。';}
  finally{busy=false;showGit();}
 };
 return {setEnabled(value){button.hidden=value!==true;},openFor};
}

// The current alpha policy puts team hiring at configured workspace scope.
// Workspace-member assignment and employee Chat binding are separate features.
export function projectHiringView(project){
 if(project?.projectKind!=='development')return {available:true,parentProjectKey:null,emptyText:'暂无员工，请招聘。'};
 const parentProjectKey=project.parentProjectKey??null;
 return {
  available:false,parentProjectKey,
  emptyText:parentProjectKey?'此开发项目尚未分配员工。请在所属工作区管理招聘。':'此独立开发项目尚未开放招聘和员工绑定。',
  details:parentProjectKey?'招聘在所属工作区管理。工作区员工还不能直接分配到此项目或复用会话。':'当前可管理项目资料和 Git，暂不能在这里招聘或绑定员工。',
 };
}

export function openStandaloneChatBinding({api,onLinked,stillSelected}){
 const dialog=document.createElement('dialog'),title=document.createElement('h2'),intro=document.createElement('p'),
  status=document.createElement('p'),label=document.createElement('label'),select=document.createElement('select'),
  confirm=document.createElement('button'),cancel=document.createElement('button');
 title.textContent='关联独立的 ChatGPT Project';
 intro.textContent='请选择这个开发项目专用的 Project。关联不会移动旧聊天、创建员工或派工。';
 status.setAttribute('role','status');
 label.textContent='未绑定的 ChatGPT Project';label.append(select);
 confirm.type=cancel.type='button';confirm.textContent='确认关联';cancel.textContent='关闭';
 confirm.disabled=true;select.onchange=()=>{confirm.disabled=!select.value;};
 confirm.onclick=async()=>{
  if(!stillSelected()||!select.value||confirm.disabled)return;
  confirm.disabled=true;cancel.disabled=true;select.disabled=true;status.textContent='正在核对归属…';
  try{
   await api('linkStandaloneChatProject',{providerProjectId:select.value});
   dialog.close();await onLinked();
  }catch(e){
   if(dialog.open)status.textContent=e.message==='chat_project_mapping_conflict'?'该开发项目已绑定其他 Project，不会覆盖。':
    errors[e.message]??'没有确认关联成功，请刷新后核对。';
   confirm.disabled=false;
  }finally{cancel.disabled=false;select.disabled=false;}
 };
 cancel.onclick=()=>dialog.close();
 dialog.addEventListener('cancel',event=>{if(cancel.disabled)event.preventDefault();});
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.append(title,intro,label,status,confirm,cancel);document.body.append(dialog);dialog.showModal();
 status.textContent='正在读取可关联的 Project…';
 void api('standaloneChatProjectOptions').then(({chatProjects})=>{
  if(!dialog.open||!stillSelected())return;
  select.replaceChildren(new Option('请选择',''),...chatProjects.map(p=>new Option(p.name,p.id)));
  status.textContent=chatProjects.length?'':'没有可关联的 Project，请先在 ChatGPT 中新建专用 Project。';
 }).catch(e=>{if(dialog.open)status.textContent=errors[e.message]??'无法读取 ChatGPT Project，请检查 ChatDock。';});
}
