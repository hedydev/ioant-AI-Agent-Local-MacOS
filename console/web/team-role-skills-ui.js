import {moduleIcon} from './team-module-icons.js';

const messages={
 operator_access_denied:'当前只允许查看岗位技能。',
 stale_role_profile:'岗位配置已更新。请刷新项目后重新选择。',
 skill_not_active:'选中的技能版本已不可用。请刷新技能库。',
 role_profile_missing:'该岗位还没有职责配置。',
 invalid_role_skills:'技能配置无效，请刷新后重新选择。',
 team_session_renewed_retry_manually:'会话已恢复，本次没有提交。'
};
export function createRoleSkillsUI({api,reader,getContext,onSaved,openLibrary,doc=document}){
 const node=(tag,text,cls)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const button=(text,fn)=>{const b=node('button',text);b.type='button';b.onclick=fn;return b;};
 const editor=node('dialog',undefined,'role-skill-editor'),heading=node('h2'),description=node('p'),choices=node('fieldset'),status=node('p');
 const controls=node('div',undefined,'actions'),save=button('保存岗位技能'),cancel=button('取消',()=>editor.close());
 heading.id='roleSkillEditorTitle';editor.setAttribute('aria-labelledby',heading.id);status.setAttribute('role','status');
 controls.append(cancel,save);editor.append(heading,description,choices,status,controls);doc.body.append(editor);
 let saving=false;
 editor.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
 const same=(project,board)=>{const current=getContext();return current.project===project&&current.board===board;};
 const enabled=()=>getContext().board?.operatorControls?.saveRoleProfile===true&&!doc.body.classList.contains('lab-preview');
 function edit(role,label){
  const {project,board}=getContext();
  if(!project||!board||!enabled()||editor.open)return;
  const profile=board.roleProfiles?.find(p=>p.role===role);
  if(!profile)return;
  const active=new Map((board.skills??[]).filter(s=>s.active===true).map(s=>[s.id,s]));
  const selected=new Set(profile.skills??[]),ids=[...new Set([...active.keys(),...selected])].sort();
  const count=board.members.filter(m=>m.role===role&&m.state!=='retired').length;
  heading.textContent='配置 '+label+' 的技能';
  description.textContent='对本项目同岗位的 '+count+' 名员工生效。保存后，已确认入职的员工可能需要核对新版资料；不会修改工具权限。';
  choices.replaceChildren(node('legend','项目技能库'));status.textContent='';
  const inputs=[];
  for(const id of ids){
   const item=active.get(id),row=node('div',undefined,'role-skill-row'),labelNode=node('label'),input=node('input');
   input.type='checkbox';input.value=id;input.checked=selected.has(id);
   labelNode.append(input,node('span',id));
   row.append(labelNode);
   if(item)row.append(button('查看文档',()=>reader.open(item)));
   else row.append(node('small','无启用版本','muted'));
   choices.append(row);inputs.push(input);
  }
  if(!ids.length)choices.append(node('p','没有可添加的技能。请先在项目技能库启用一个版本。'));
  const footprint=node('small');choices.append(footprint);
  const dirty=()=>inputs.some(i=>i.checked!==selected.has(i.value));
  let locked=false;
  const sync=()=>{
   const picked=inputs.filter(i=>i.checked).map(i=>active.get(i.value));
   const known=picked.every(v=>Number.isInteger(v?.bytes));
   footprint.textContent='已选 '+picked.length+' 项'+(known?' · 正文 '+picked.reduce((sum,v)=>sum+v.bytes,0)+' B':' · 大小未核实')+'。项目技能会完整加载。';
   save.disabled=saving||locked||!dirty();cancel.disabled=saving;choices.disabled=saving;};
  choices.onchange=sync;sync();
  save.onclick=async()=>{
   if(saving||locked||!dirty()||!same(project,board)||!enabled())return;
   saving=true;sync();status.textContent='正在保存…';
   let committed=false;
   try{
    await api('saveRoleSkills',{role,expectedRevision:profile.revision,skillIds:inputs.filter(i=>i.checked).map(i=>i.value)});committed=true;
    await onSaved();
    if(editor.open)editor.close();
   }catch(e){
    status.textContent=committed?'已保存，但刷新失败。请刷新项目核对，勿重复提交。':(messages[e.message]??'保存结果未确认。请刷新项目核对后再操作。');
    if(committed||!messages[e.message]||['stale_role_profile','skill_not_active'].includes(e.message))locked=true;
   }finally{saving=false;sync();}
  };
  editor.showModal();
 }
 function describe(root,{outputs,methods=[]}){
  if(outputs){
   const outcome=node('div',undefined,'role-outcome');
   outcome.append(node('strong','交付成果'),node('span',outputs));root.append(outcome);
  }
  if(!methods.length)return;
  const list=node('div',undefined,'role-method-list');
  list.append(node('strong','擅长的工作'),node('small','每次派单最多匹配一项内置方法，不增加工具权限。'));
  for(const m of methods){
   const item=node('details',undefined,'role-method'),summary=node('summary');
   summary.append(node('strong',m.label),node('span',m.when));
   item.append(summary,node('p',m.description));list.append(item);
  }
  root.append(list);
 }
 function render(root,role,label,member){
  const {board,project}=getContext(),profile=board?.roleProfiles?.find(p=>p.role===role);
  const active=new Map((board?.skills??[]).filter(s=>s.active===true).map(s=>[s.id,s]));
  const block=node('section',undefined,'role-skill-block'),title=node('h3','项目技能','team-module-title');
  title.prepend(moduleIcon('skills'));
  const info=board?.roleDetails?.[role];
  if(info)describe(block,info);
  block.append(title);
  const assigned=profile?.skills??[];
  if(!assigned.length)block.append(node('small','未额外配置项目技能'));
  else block.append(node('small','已选技能随岗位完整加载，建议只保留经常需要的内容。'));
  for(const id of assigned){
   const item=active.get(id),row=node('div',undefined,'role-skill-row'),name=node('div');
   name.append(node('strong',id));
   if(item)name.append(node('small','版本 '+item.version+(Number.isInteger(item.bytes)?' · '+item.bytes+' B':'')));
   row.append(name,item?button('查看文档',()=>{if(same(project,board))void reader.open(item);}):node('small','无启用版本','muted'));
   block.append(row);
  }
  if(member){
   const granted=board?.taskPermissions?.[member.id];
   block.append(node('h3','当前任务的工具权限'));
   block.append(node('small',Array.isArray(granted)?(granted.length?granted.join(' · '):'当前没有匹配的授权'):'未取得执行中任务的权限信息'));
  }
  const actions=node('div',undefined,'actions');
  if(enabled()&&profile)actions.append(button('配置岗位技能',()=>edit(role,label)));
  else block.append(node('small',profile?'此项目只读。':'请先在项目团队中配置该岗位职责。','muted'));
  actions.append(button('打开项目技能库',openLibrary));block.append(actions);root.append(block);
 }
 return {render,describe,close(){if(editor.open)editor.close();}};
}
