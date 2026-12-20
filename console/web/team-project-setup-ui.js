const errors={
 invalid_new_team_project:'请填写项目名称，并选中现有仓库和 ChatGPT 项目',
 project_setup_provider_not_ready:'ChatDock 尚未就绪。已保留表单，请稍后刷新选项。',
 project_setup_selection_not_verified:'无法核对选择的仓库或 ChatGPT 项目。请刷新选项。',
 team_project_key_conflict:'这个项目标识已被使用，请换一个标识。',
 team_chat_project_already_registered:'这个 ChatGPT 项目已经关联到另一工作区。',
 team_session_renewed_retry_manually:'会话已恢复，本次未创建。请检查后再确认。',
};
export const projectKeyFor=repository=>String(repository).split('/').at(-1)
 .toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').replace(/^(?![a-z])/,'project-').slice(0,64);

export function bindProjectSetup({api,onCreated,root=document}){
 const get=id=>root.querySelector('#'+id);
 const button=get('newStandaloneProject'),dialog=get('standaloneProjectDialog'),form=get('standaloneProjectForm');
 if(!button||!dialog||!form)return {setEnabled(){}};
 const repository=get('setupRepository'),chat=get('setupChatProject'),label=get('setupProjectLabel'),key=get('setupProjectKey');
 const status=get('setupProjectStatus'),submit=get('createStandaloneProject');
 let loaded=false,busy=false,suggested='';
 function fill(select,items,placeholder){
  const previous=select.value;
  select.replaceChildren(new Option(placeholder,''),...items.map(([value,label])=>new Option(label,value)));
  if(items.some(([value])=>value===previous))select.value=previous;
 }
 async function load(){
  if(busy)return;
  busy=true;loaded=false;submit.disabled=true;status.textContent='正在核对已有仓库和 ChatGPT 项目…';
  try{
   const options=await api('projectSetupOptions');
   fill(repository,options.repositories.map(r=>[r.repository,r.repository]),'选择已有仓库');
   fill(chat,options.chatProjects.map(r=>[r.id,r.name]),'选择未绑定的 ChatGPT 项目');
   loaded=options.repositories.length>0&&options.chatProjects.length>0;
   status.textContent=loaded?'':'没有可选项。需要本机已有 GitHub 仓库，且 ChatGPT 中有未绑定的项目。';
  }catch(e){status.textContent=errors[e.message]??'暂时无法核对项目来源。';}
  finally{busy=false;submit.disabled=!loaded;}
 }
 button.onclick=()=>{dialog.showModal();void load();};
 get('closeStandaloneProject').onclick=()=>{if(!busy)dialog.close();};
 get('reloadProjectSetup').onclick=load;
 repository.onchange=()=>{
  if(!key.value||key.value===suggested){suggested=projectKeyFor(repository.value);key.value=repository.value?suggested:'';}
 };
 form.onsubmit=async event=>{
  event.preventDefault();
  if(!loaded||busy||!form.reportValidity())return;
  busy=true;submit.disabled=true;status.textContent='正在创建本地项目…';
  try{
   const project={projectKey:key.value.trim(),label:label.value.trim(),repository:repository.value,providerProjectId:chat.value};
   const created=await api('createStandaloneProject',{project});
   status.textContent='已创建。未创建员工或发送消息。';
   dialog.close();form.reset();suggested='';
   await onCreated(created.projectKey);
  }catch(e){status.textContent=errors[e.message]??'没有确认创建成功。请刷新项目列表核对。';}
  finally{busy=false;submit.disabled=!loaded;}
 };
 return {setEnabled(value){button.hidden=value!==true;}};
}
