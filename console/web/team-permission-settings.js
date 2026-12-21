import {confirmTeamAction} from './team-global-dialog.js';
const scopeLabels={project:'项目规则',task:'单个任务',session:'员工当前会话'};
const toolLabels={'source.read':'读取源码','source.write':'修改源码','workspace.read':'查看工作目录','git.commit':'提交 Git 变更','shell.execute':'运行命令','shell.result':'查看命令结果','shell.cancel':'取消命令'};
export function createPermissionSettings({$,node,fillRoles,api,run,refresh,context}){
 let edit=null;
 const canEdit=c=>!!c.project&&!document.body.classList.contains('lab-preview')&&c.board?.operatorControls?.saveCapabilityGrant===true;
 function targets(c,kind){
  if(kind==='project')return c.project?[{role:c.project,label:$('#project').selectedOptions[0]?.textContent??c.project}]:[];
  if(kind==='task')return (c.board?.tasks??[]).map(t=>({role:t.id,label:t.title}));
  return (c.board?.members??[]).filter(m=>m.generation>0&&m.chatBinding?.state==='bound').map(m=>({role:m.id+':'+m.generation,label:m.name+' · 会话 '+m.generation}));
 }
 const current=(b,kind,subject)=>b?.capabilityGrants?.find(g=>g.kind===kind&&g.subject===subject);
 function close(){edit=null;$('#grantEditor').open=false;}
 function load(){
  const c=context(),kind=$('#grantKind').value,subject=$('#grantSubject').value,old=current(c.board,kind,subject);
  edit=canEdit(c)&&targets(c,kind).some(row=>row.role===subject)?{project:c.project,kind,subject,revision:old?.revision??0,previous:old?.capabilities??[]}:null;
  const root=$('#grantOptions');root.replaceChildren(node('legend','本层允许的工具'));
  const choices=new Set([...(edit?.previous??[]),...(c.board?.capabilityGrants??[]).flatMap(g=>g.capabilities??[]),
   ...(c.board?.roleProfiles??[]).flatMap(row=>row.requestedCapabilities??[])]);
  for(const id of [...choices].sort()){
   const input=node('input');input.type='checkbox';input.value=id;input.checked=edit?.previous.includes(id)===true;input.disabled=!edit;
   const label=node('label');label.append(input,document.createTextNode(' '+(toolLabels[id]??id)));label.title=id;root.append(label);
  }
  $('#saveGrant').disabled=!edit;
  $('#grantEditHint').textContent=!edit?'当前范围没有可授权的目标。':choices.size?'只修改这一层；其他范围仍需授权。':'暂无已登记或由岗位申请的工具。先在项目岗位配置中核对所需能力。';
 }
 function fill(){const c=context();fillRoles('#grantSubject',targets(c,$('#grantKind').value));load()}
 function render(){
  const c=context(),root=$('#grantInventory');root.replaceChildren();
  const editable=canEdit(c);$('#grantReadOnly').textContent='当前项目只允许查看授权。';$('#grantEditor').hidden=!editable;$('#grantReadOnly').hidden=editable;
  if(!editable)close();
  for(const [kind,label] of Object.entries(scopeLabels)){
   const block=node('article',undefined,'lobby-panel');block.append(node('h3',label));
   const actual=new Map(targets(c,kind).map(r=>[r.role,r.label]));
   const grants=(c.board?.capabilityGrants??[]).filter(g=>g.kind===kind);
   if(!grants.length)block.append(node('p','没有已保存的授权','muted'));
   for(const g of grants){
    const chips=node('p');
    for(const tool of g.capabilities??[]){const chip=node('span',toolLabels[tool]??tool,'pill');chip.title=tool;chips.append(chip,document.createTextNode(' '));}
    if(!chips.childNodes.length)chips.textContent='未允许任何工具';
    block.append(node('strong',actual.get(g.subject)??'历史或未绑定目标'),chips,node('small','版本 '+g.revision,'muted'));
   }
   root.append(block);
  }
  fill();
 }
 $('#grantKind').onchange=fill;$('#grantSubject').onchange=load;
 $('#saveGrant').onclick=async()=>{
  const prior=edit,c=context();
  if(c.view!=='permissions'||!prior||!canEdit(c))return;
  const {project,kind,subject,revision,previous}=prior;
  const capabilities=[...$('#grantOptions').querySelectorAll('input:checked')].map(el=>el.value).sort();
  const add=capabilities.filter(t=>!previous.includes(t)),remove=previous.filter(t=>!capabilities.includes(t));
  if(!add.length&&!remove.length){$('#grantEditHint').textContent='没有需要保存的更改。';return}
  const names=tools=>tools.map(t=>toolLabels[t]??t).join('、')||'无';
  const label=targets(c,kind).find(row=>row.role===subject)?.label;
  if(!label||!await confirmTeamAction('确认修改 '+label+' 的'+scopeLabels[kind]+'授权？\n新增：'+names(add)+'\n撤销：'+names(remove)))return;
  void run(async()=>{
   const now=context();
   if(now.view!=='permissions'||!canEdit(now)||project!==now.project||prior!==edit||
    !targets(now,kind).some(t=>t.role===subject)||(current(now.board,kind,subject)?.revision??0)!==revision)throw Error('授权目标或版本已改变，请刷新');
   await api('saveCapabilityGrant',{grant:{kind,subject,expectedRevision:revision,capabilities}});await refresh();close();
  });
 };
 return {render,close};
}
