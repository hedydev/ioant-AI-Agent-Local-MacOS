import {suggestProjectShortCode,validProjectShortCode} from './team-project-code.js';
import {openResourcePicker,gitResourceRows,chatResourceRows} from './team-resource-picker.js';
const errors={
 invalid_project_short_code:'短标识需以大写字母开头，使用 2–8 位大写字母或数字；LAB 已保留。',
 team_project_short_code_conflict:'短标识已被其他项目使用。请换一个，例如 MW2。',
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
 const gitPreview=get('setupGitPreview'),mode=get('setupCheckoutMode');
 const shortCode=get('setupProjectShortCode'),codePreview=get('setupProjectCodePreview');
 const existingLabel=get('setupExistingCheckoutLabel'),chatMode=get('setupChatMode'),existingChat=get('setupExistingChatLabel'),chatPreview=get('setupChatPreview');
 const status=get('setupProjectStatus'),submit=get('createStandaloneProject'),chooseCheckout=get('chooseSetupCheckout'),chooseChat=get('chooseSetupChat');
 let loaded=false,busy=false,suggested='',checkouts=[],chatProjects=[],localRoot='',chatModeWasSet=false,suggestedCode='',usedCodes=[];
 function suggestKey(){
  if(key.value&&key.value!==suggested)return;
  const value=projectKeyFor(label.value.trim()||checkout.value);
  suggested=/^[a-z][a-z0-9-]{1,63}$/.test(value)?value:'';
  key.value=suggested;
 }
 function showShortCode(generate=false){
  if(generate&&(!shortCode.value||shortCode.value===suggestedCode)){
   suggestedCode=suggestProjectShortCode(label.value,usedCodes);shortCode.value=suggestedCode;
  }
  const value=shortCode.value;
  const error=!value?'':!validProjectShortCode(value)?errors.invalid_project_short_code:usedCodes.includes(value)?errors.team_project_short_code_conflict:'';
  shortCode.setCustomValidity(error);
  codePreview.textContent=error||(value?'未来新建员工 Chat 的命名示例：'+value+'.lead.MM/DD.001':'用于 Chat 标题；填项目名称后自动建议，不代替项目标识。');
 }
 function showChat(){
  existingChat.hidden=chatMode.value!=='existing';
  chooseChat.disabled=busy||!loaded;
  chooseChat.textContent=chatProjects.find(item=>item.id===chat.value)?.name??'选择 ChatGPT Project';
  submit.disabled=busy||!loaded||mode.value==='existing'&&!checkout.value||chatMode.value==='existing'&&!chat.value;
  chatPreview.textContent=chatMode.value==='create'?'将新建 AL '+(label.value.trim().replace(/\s+/g,' ')||'〈项目名称〉')+'，仅限项目记忆。':chatMode.value==='existing'?'请确认所选 Project 仅供这个项目使用。关联不会验证该 Project 的记忆模式。':'仅保存在本地，不启用 ChatGPT 项目会话。后续可单独关联。';
 }
 function showGit(){
  const wantsExisting=mode.value==='existing';
  existingLabel.hidden=!wantsExisting;
  chooseCheckout.disabled=busy||!loaded;
  const selected=checkouts.find(x=>x.checkoutId===checkout.value),details=formatProjectGit(selected?{...selected,available:true}:null);
  chooseCheckout.textContent=selected?.checkoutId??'选择工作目录';
  gitPreview.textContent=wantsExisting?(details?[details.directory,'分支 '+details.branch,details.remote].join(' · '):''):
   (localRoot&&/^[a-z][a-z0-9-]{1,63}$/.test(key.value)?localRoot+'/'+key.value+' · main · 不创建远端':'确认后会在 Mac 工作区初始化本地 Git。');
  submit.disabled=busy||!loaded||wantsExisting&&!checkout.value||chatMode.value==='existing'&&!chat.value;
 }
 async function load(){
  if(busy)return;
  busy=true;loaded=false;submit.disabled=true;status.textContent='正在核对 Mac 上的 Git 工作目录…';
  try{
   const options=await api('projectSetupOptions');
   checkouts=options.checkouts??[];chatProjects=options.chatProjects??[];localRoot=options.localRoot??'';
   usedCodes=options.usedProjectShortCodes??[];showShortCode(true);
   if(!checkouts.some(item=>item.checkoutId===checkout.value))checkout.value='';
   if(!chatProjects.some(item=>item.id===chat.value))chat.value='';
   const auto=chatMode.querySelector('option[value=create]');auto.disabled=options.automaticChatProject!==true;
   if(!chatModeWasSet||chatMode.value==='create'&&auto.disabled)chatMode.value=auto.disabled?'none':'create';
   showChat();
   loaded=true;
   status.textContent=options.chatDiscoveryAvailable?'':'ChatGPT Project 列表暂不可用，仍可创建本地项目。';
   showGit();
  }catch(e){status.textContent=errors[e.message]??'暂时无法核对项目来源。';}
  finally{busy=false;showGit();showChat();}
 }
 function openFor(){
  if(button.hidden||dialog.open)return;
  dialog.showModal();void load();
 }
 button.onclick=()=>openFor();
 get('closeStandaloneProject').onclick=()=>{if(!busy)dialog.close();};
 get('reloadProjectSetup').onclick=()=>load();
 mode.onchange=()=>{suggestKey();showGit();};
 chatMode.onchange=()=>{chatModeWasSet=true;showChat();};
 key.oninput=showGit;
 shortCode.oninput=()=>{shortCode.value=shortCode.value.toUpperCase();showShortCode();};
 label.oninput=()=>{suggestKey();showShortCode(true);showGit();showChat();};
 chooseCheckout.onclick=()=>{
  if(!loaded||busy)return;
  openResourcePicker({title:'选择工作目录',
   description:'远程 Git 标签列出已克隆到这台 Mac、并配置远端的工作目录。不会自动克隆或创建远端。',
   items:gitResourceRows(checkouts),groups:[{id:'local',label:'纯本地 Git'},{id:'remote',label:'远程 Git'}],selectedId:checkout.value,
   isCurrent:()=>dialog.open&&mode.value==='existing',
   onConfirm:item=>{checkout.value=item.id;suggestKey();showGit();}
  });
 };
 chooseChat.onclick=()=>{
  if(!loaded||busy)return;
  openResourcePicker({title:'选择已有 ChatGPT Project',
   description:'只列出 ChatDock 能看到且未绑定的 Project。不验证已有 Project 的记忆模式。',
   items:chatResourceRows(chatProjects),selectedId:chat.value,isCurrent:()=>dialog.open&&chatMode.value==='existing',
   onConfirm:item=>{chat.value=item.id;showChat();}
  });
 };
 form.onsubmit=async event=>{
  event.preventDefault();
  if(!loaded||busy||submit.disabled||!form.reportValidity())return;
  const choice=get('setupTeamStart')?.value??'later';
  busy=true;submit.disabled=true;status.textContent='正在创建本地开发项目…';
  try{
   const project={projectKey:key.value.trim(),label:label.value.trim(),shortCode:shortCode.value,checkoutMode:mode.value,checkoutId:mode.value==='existing'?checkout.value:null,
    parentProjectKey:null,chatMode:chatMode.value,providerProjectId:chatMode.value==='existing'?chat.value:null};
   const created=await api('createStandaloneProject',{project});
   dialog.close();form.reset();suggested='';suggestedCode='';showShortCode();chatModeWasSet=false;
   await onCreated(created.projectKey, choice);
  }catch(e){status.textContent=errors[e.message]??'没有确认创建成功。请刷新项目列表核对。';}
  finally{busy=false;showGit();showChat();}
 };
 return {setEnabled(value){button.hidden=value!==true;},openFor};
}

// The current alpha policy puts team hiring at configured workspace scope.
// Workspace-member assignment and employee Chat binding are separate features.
export function projectHiringView(project,board){
 if(project?.projectKind==='development'&&board?.managedStaffingEnabled===true)return {available:true,parentProjectKey:null,emptyText:'先添加 Leader，或用团队模板组建团队。',managed:true};
 if(project?.projectKind!=='development')return {available:true,parentProjectKey:null,emptyText:'暂无员工，请招聘。'};
 const parentProjectKey=project.parentProjectKey??null;
 return {
  available:false,parentProjectKey,
  emptyText:parentProjectKey?'此开发项目尚未分配员工。请在所属工作区管理招聘。':'此独立开发项目尚未开放招聘和员工绑定。',
  details:parentProjectKey?'招聘在所属工作区管理。可以查看工作区团队，但成员不能直接分配到此项目，也不能复用会话。':'当前可管理项目资料和 Git，暂不能在这里招聘或绑定员工。',
 };
}

export async function openStandaloneChatBinding({api,onLinked,stillSelected}){
 const message=document.createElement('dialog'),title=document.createElement('h2'),status=document.createElement('p'),close=document.createElement('button');
 title.textContent='关联独立的 ChatGPT Project';status.textContent='正在读取可关联的 Project…';status.setAttribute('role','status');
 close.type='button';close.textContent='取消';close.onclick=()=>message.close();
 message.addEventListener('close',()=>message.remove(),{once:true});
 message.append(title,status,close);document.body.append(message);message.showModal();
 try{
  const {chatProjects}=await api('standaloneChatProjectOptions');
  if(!message.open||!stillSelected()){if(message.open)message.close();return;}
  message.close();
  openResourcePicker({title:'关联独立的 ChatGPT Project',
   description:'选择此开发项目专用的 Project。关联不会迁移聊天、创建员工、启动派工，也不验证已有 Project 的记忆模式。',
   items:chatResourceRows(chatProjects??[]),confirmLabel:'确认关联',isCurrent:stillSelected,
   onConfirm:async item=>{
    if(!stillSelected())return;
    try{await api('linkStandaloneChatProject',{providerProjectId:item.id});}
    catch(e){throw Error(e.message==='chat_project_mapping_conflict'?'已绑定其他 Project，不会覆盖。':errors[e.message]??'没有确认关联成功，请刷新后核对。');}
    await onLinked();
   }});
 }catch(e){if(message.open)status.textContent=errors[e.message]??'无法读取 ChatGPT Project，请检查 ChatDock。';}
}
