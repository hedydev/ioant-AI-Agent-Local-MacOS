import {bindCeoWorkbench,bindOfficeAssistant} from './team-ceo-workbench-ui.js';
import {renderSuccession} from './team-succession.js';
import {bindSecretaryInbox} from './team-secretary-ui.js';
import {bindOfficeStereo} from './team-office-stereo-ui.js';
import {employeeBindingStatus,paintEmployeeBindingHealth} from './team-employee-binding-health-ui.js';
import {bindServiceHealth,bindServiceHealthDialog} from './team-service-health-ui.js';
import {renderProviderHostMetrics} from './team-provider-host-metrics-ui.js';
import {officeHealthRows} from './team-office-health.js';
import {bindChatRegistry} from './team-chat-registry-ui.js';
import {confirmTeamAction,installTeamDialogs} from './team-global-dialog.js';
import {renderScreenshotEvidenceRegistration} from './team-screenshot-registration-ui.js';
import {renderScreenshotReviewCards} from './team-screenshot-review-ui.js';
import {renderEmployeeScreenshotReceipts} from './team-employee-screenshot-card.js';
import {renderChatRecoveryCards} from './team-chat-recovery-ui.js';
import {createRoleSkillsUI} from './team-role-skills-ui.js';
import {navIcon,moduleIcon,applyModuleIcons,projectIcon,projectIdentity} from './team-module-icons.js';
import {bindOfficeMode,bindOfficeWorkspace,bindOfficeTaskDialog} from './team-office-mode.js';
import {encodeNativeAttachments,nativeAttachmentEligible,nativeAttachmentReady,sameDraftFiles} from './team-native-attachment-send.js';
import {bindWorkChatInput} from './team-chat-input.js';
import {employeeAvailability,createEmployeeStatusBadge} from './team-chat-availability.js';
import {createExecutionSettings} from './team-execution-settings.js';
import {createPermissionSettings} from './team-permission-settings.js';
import {createSkillReader} from './team-skill-reader.js';
import {bindProviderSettings} from './team-provider-settings.js';
import {createPersonnelCard} from './team-personnel-card.js';
import {bindProjectSetup,formatProjectGit,projectHiringView,openStandaloneChatBinding} from './team-project-setup-ui.js';
import {bindTeamSession} from './team-session.js';
import {renderLeadDraftAction} from './team-lead-draft-ui.js';
import {createPlanRoomView} from './team-plan-room-ui.js';
import {renderProjectPhaseDigest} from './team-plan-execution-ui.js';
import {renderTaskPlanReviews} from './team-plan-review-ui.js';
import {renderEnrollmentStatus,renderOpenEnrollmentIssues,showEmployeePersona,employeeEnrollmentAction,advanceProjectEmployeeEnrollment,checkEmployeeEnrollmentReceipt,createEnrollmentReceiptPolling,createAsyncFeedback,paintAsyncFeedback,enrollmentFeedbackLocked,enrollmentInitialFeedback} from './team-enrollment-status-ui.js';
import {createBehaviorView,bindExecutionWatchDisplay} from './team-behavior-ui.js';
import {renderWorkChatMessageBody} from './team-work-chat-files.js';
import {renderChatMarkdown} from './team-chat-markdown.js';
import {displayRequestTitle,listOwnerActions,listLeadPlanningNext,renderOwnerInbox,orderWorkContacts,formalChatRoster,renderFormalConversation,renderThreadMessage} from './team-owner-inbox.js';
import {renderAutonomousDelivery} from './team-delivery-ui.js';
const $=s=>document.querySelector(s);
const teamSession=bindTeamSession();
let busy=false,board=null,boardProject=null;
const lines=s=>s.split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
function fillRoles(id,roles){const el=$(id),old=el.value;el.replaceChildren();for(const r of roles){const o=document.createElement('option');o.value=r.role;o.textContent=r.label;el.append(o);}if(roles.some(r=>r.role===old))el.value=old;}
function loadProfile(){const p=board?.roleProfiles?.find(p=>p.role===$('#role').value);$('#responsibilities').value=p?.responsibilities??'';$('#capabilities').value=(p?.requestedCapabilities??[]).join('\n');}
async function api(action,fields={}){
 const projectKey=$('#project').value.trim();
 const global=['projectSetupOptions','createStandaloneProject','dashboard','talentCatalog','saveTalent','teamTemplates','saveTeamTemplate','providerConnectionStatus','renamePilotProviderNode'].includes(action);
 if(!global&&!projectKey)throw Error('请选择项目');
 if(!global&&action!=='board'&&boardProject!==projectKey)throw Error('请先加载当前项目');
 return teamSession(global?{action,...fields}:{projectKey,action,...fields});
}
bindChatRegistry({root:document,request:teamSession});
const serviceHealth=bindServiceHealth({root:document,request:teamSession,icon:navIcon,onHostMetrics:(rows,options)=>renderProviderHostMetrics(document,rows,options)});
serviceHealth?.subscribe(rows=>{
 const danger=rows.filter(r=>r.tone==='danger');
 for(const id of ['workChatProviderWarning','planRoomProviderWarning']){
  const warning=document.getElementById(id);if(!warning)continue;
  warning.hidden=!danger.length;warning.textContent=danger.map(r=>r.name+' · '+r.status).join('；');warning.title=warning.textContent;
 }
});

const skillReader=createSkillReader({api,selectedProject:()=>boardProject===$('#project').value?boardProject:null});
const roleSkillsUI=createRoleSkillsUI({api,reader:skillReader,getContext:()=>({project:boardProject=== $('#project').value?boardProject:null,board}),
 onSaved:async()=>{await refresh();const memberId=$('#employeeDetail').dataset.memberId;if(memberId&&$('#employeeDetail').open)renderEmployeeDetail(board,memberId);},
 openLibrary:()=>{$('#employeeDetail').close();location.hash='skills';}});
function render(id,rows,format){
 const parent=$(id);parent.replaceChildren();
 for(const row of rows??[]){const card=document.createElement('article');card.textContent=format(row);parent.append(card);}
 if(!parent.childNodes.length)parent.textContent='暂无记录';
}
async function refresh(){
 const p=$('#project').value.trim();const b=await api('board');if(p!==$('#project').value.trim())throw Error('项目已改变，请刷新');board=b;boardProject=p;
 const selected=projects.find(row=>row.projectKey===p);
 if(selected&&Object.hasOwn(b,'projectChatBinding'))selected.chatProjectLinked=Boolean(b.projectChatBinding?.providerProjectId);
 $('#currentName').replaceChildren(projectIdentity(picker.selectedOptions[0]?.textContent??p,{linked:selected?.chatProjectLinked===true}));
 renderProjectPickerIcon();
 renderProjectWorkState(b);
 fillRoles('#role',b.roles??[]);loadProfile();
 permissionSettings.render();
 skillReader.list($('#skillInventory'),b.skills,{enable:b.operatorControls?.approveSkill===true&&!document.body.classList.contains('lab-preview')?item=>run(async()=>{
  if(!await confirmTeamAction('启用 '+item.id+' / '+item.version+'？本项目引用此技能的岗位将使用新版本。'))return;
  await api('approveSkill',{id:item.id,version:item.version});await refresh();
 }):null});
 $('#skillRegisterEditor').hidden=b.operatorControls?.registerSkill!==true||document.body.classList.contains('lab-preview');
 $('#advancedRoleDefaults').hidden=view()!=='permissions'||b.operatorControls?.saveRoleProfile!==true;
 fillRoles('#bindMemberId',(b.members??[]).filter(m=>['unbound','idle'].includes(m.state)&&!m.task_id).map(m=>({role:m.id,label:m.name+' / g'+m.generation})));
 renderMembers(b);renderHire(b);$('#openRoleMerge').hidden=b.roleMergeAvailable!==true;
 if(view()==='people'){void updateEmployeeBindingHealth(b);void refreshProjectSecretary();}
 renderOpenEnrollmentIssues({container:$('#enrollmentIssues'),members:b.members??[],node});
 const memberName=id=>b.members?.find(m=>m.id===id)?.name??id;
 render('#readiness',b.readiness?.checks,c=>c.id+' · '+(c.configured?'已配置':'未配置'));
 executionSettings.render(b);
 $('#responseMode').textContent='响应保护：'+(b.responseProtectionEnabled?'启用':'未启用')+' · 自动消息：'+(b.messageDeliveryEnabled?'启用':'未启用');
 render('#onboarding',b.onboarding,o=>[memberName(o.memberId),'g'+o.generation,o.ready?'入职已确认':'待入职确认'].join(' · '));
 render('#responseLanes',b.responseLanes,l=>[memberName(l.member),l.kind,l.state].join(' · '));
 renderOrganization(b);renderKnowledge(b);


 renderTaskBoard(b);renderLeader(b);renderOverview(b);renderProjectWorkspace(b);populateApprovals(b);
 render('#recovery',b.recoveryRequired,d=>[d.taskId,d.memberId,d.state,d.dispatchId].join(' · '));
 render('#workspaces',b.workspaces,w=>[w.branch,w.state,w.task_id].join(' · '));
}
async function run(fn,quiet=false){
 if(busy)return;busy=true;$('#project').disabled=true;
 const buttons=[...document.querySelectorAll('button')];const previous=buttons.map(b=>b.disabled);buttons.forEach(b=>b.disabled=true);
 if(!quiet){$('#status').dataset.state='loading';$('#status').textContent='正在加载…'}
 try{await fn();$('#status').dataset.state='ready';$('#status').textContent='';}
 catch(e){$('#status').dataset.state='error';$('#status').textContent=({team_service_not_connected:'团队服务尚未连接',team_operator_unavailable:'团队管理服务未启动',operator_access_denied:'当前环境未授权此操作',team_session_renewed_retry_manually:'会话已恢复，本次操作未提交，输入内容已保留',team_browser_origin_required:'当前浏览器无法确认同源，请从 Tailscale 完整链接直接打开 AI Team，不要嵌在其他页面中',team_session_unavailable:'无法恢复页面会话，请通过原入口重新打开',tailnet_owner_required:'请使用被授权的 Tailscale 账号访问'}[e.message]??e.message)+'；请核对状态后再操作。';}
 finally{busy=false;$('#project').disabled=false;buttons.forEach((b,i)=>b.disabled=previous[i]);if(board)renderHire(board);$('#newTalent').disabled=!talentAvailable;showView();if(workChatVisible()){if(location.hash==='#leader'&&!chatMember){const lead=board?.members.find(m=>m.role==='lead');if(lead)chooseWorkMember(lead.id);else void refreshWorkChat();}else void refreshWorkChat();planRoomUI.tick();}}
}
function renderProjectWorkState(b){
 const el=$('#projectWorkState'),state=b?.projectWorkState,can=b?.operatorControls?.setProjectWorkState===true;
 el.hidden=!state||!can||$('#projectScopeBar').hidden;
 if(!state)return;
 const names={open:'开工中',draining:'收尾中',stopped:'已停工'},kind={employee:'员工任务',dispatch:'任务派发',provider:'通信回执',enrollment:'入职',succession:'交接',delivery:'交付',scheduler:'调度',projectSetup:'项目初始化',assistant:'助理任务',roleMerge:'岗位合并'};
 const reasons=(state.blockers??[]).map(r=>(kind[r.kind]??r.kind)+' '+r.count).join('、');
 el.dataset.state=state.state;el.textContent=names[state.state]??'状态未知';
 el.title=state.state==='draining'?'等待现有工作和回执：'+(reasons||'正在核对'):state.state==='stopped'?'点击恢复开工，保留原人员、任务和权限。':'点击安排停工；先完成在途工作。';
 el.setAttribute('aria-label',el.textContent+' · '+el.title);
}
let projectStatePolling=false;
setInterval(async()=>{
 if(projectStatePolling||busy||document.hidden||$('#projectWorkState').hidden||board?.projectWorkState?.state!=='draining')return;
 const p=boardProject;projectStatePolling=true;
 try{const state=await api('getProjectWorkState');if(!busy&&boardProject===p&&picker.value===p){board.projectWorkState=state;renderProjectWorkState(board);}}catch{}finally{projectStatePolling=false;}
},5000);
$('#projectWorkState').onclick=()=>run(async()=>{
 const p=boardProject,state=board?.projectWorkState;if(!p||!state||board?.operatorControls?.setProjectWorkState!==true)return;
 const desired=state.state==='open'?'stop':'open';
 if(!await confirmTeamAction(desired==='stop'?'项目进入收尾中，停止新任务、保留在途工作及所有回执，完成后自动停工。继续？':'恢复开工？仅恢复项目接收新工作，不自动扩大原有权限。'))return;
 if(boardProject!==p||$('#project').value!==p)throw Error('项目已改变，请刷新');
 await api('setProjectWorkState',{expectedRevision:state.revision,desired});await refresh();
});
const roleMergeDialog=$('#roleMergeDialog'),roleMergeContent=$('#roleMergeContent');
$('#closeRoleMerge').onclick=()=>roleMergeDialog.close();
function mergeLabel(value){return {not_started:'未发送',queued:'等待发送',sending:'发送中',uncertain:'待核对原回执',complete:'已回复',not_sent:'已确认未发送'}[value]??value;}
function mergeButton(root,label,fn,disabled=false){const button=node('button',label);button.type='button';button.disabled=disabled;button.onclick=()=>run(fn);root.append(button);return button;}
async function renderRoleMerge(){
 const p=boardProject;if(!p||board?.roleMergeAvailable!==true)throw Error('岗位合并不可用');
 const item=await api('roleMergeStatus');if(boardProject!==p||picker.value!==p)throw Error('项目已改变，请刷新');
 roleMergeContent.replaceChildren();
 if(item?.state==='prepared'){
  roleMergeContent.append(node('h3',item.sources.map(s=>s.name).join('、')+' → '+item.keep.name),node('p','交接编号 '+item.id),node('p','文档：'+item.documents.join('、')),node('p','待交接任务：'+item.tasks.length+' 项'));
  const states=item.receipts??{};
  for(const [k,title] of [['keep','保留员工签收'],['lead','Leader 已重新分工确认']]){
   const r=states[k]??{},row=node('div');row.className='role-merge-row';row.append(node('span',title+' · '+(r.verified?'已核实':mergeLabel(r.state??'not_started'))));
   mergeButton(row,'发送签收请求',async()=>{if(!await confirmTeamAction('发送该项目的交接文档与签收请求？'))return;await api('sendRoleMerge',{id:item.id,packageDigest:item.packageDigest,recipient:k,confirm:true});await renderRoleMerge();},
    r.state!=='not_started'||k==='lead'&&!states.keep?.verified);
   roleMergeContent.append(row);
  }
  const reasons={active_task_or_response:'仍有工作或回执',plan_reassignment_required:'待 Leader 重新分工',pending_messages:'消息待处理',workspace_or_capability:'工作区或权限未释放',provider_receipt_pending:'Provider 回执待核实'};
  for(const b of item.blockers??[])roleMergeContent.append(node('p',(item.sources.find(m=>m.id===b.memberId)?.name??b.memberId)+' · '+(reasons[b.reason]??b.reason)));
  if(!item.retirementVerificationAvailable)roleMergeContent.append(node('p','当前项目尚未配置可验证的旧会话权限释放。交接可准备和签收，但无法退出旧员工。'));
  const actions=node('div');actions.className='actions';
  mergeButton(actions,'刷新签收',renderRoleMerge);
  mergeButton(actions,'完成合并并退出原员工',async()=>{if(!await confirmTeamAction('仅在所有签收、权限及工作均核实后退出所选员工；不删除 Chat 和历史。确认？'))return;await api('finishRoleMerge',{id:item.id,packageDigest:item.packageDigest,confirm:true});await refresh();await renderRoleMerge();},!item.readyToCheckRetirement);
  mergeButton(actions,'取消合并',async()=>{if(!await confirmTeamAction('取消该交接流程？保留已有聊天和记录。'))return;await api('cancelRoleMerge',{id:item.id,packageDigest:item.packageDigest,confirm:true});await renderRoleMerge();});
  roleMergeContent.append(actions);return;
 }
 if(item?.state==='completed')roleMergeContent.append(node('p','上次岗位合并已完成，历史保留。'));
 const roster=board.members.filter(m=>m.role!=='lead'&&m.state!=='retired');
 const choice=document.createElement('select');choice.setAttribute('aria-label','保留员工');
 for(const m of roster){if(!['idle','working','waiting'].includes(m.state)||!roster.some(x=>x.id!==m.id&&x.role===m.role))continue;const o=node('option',m.name+' · '+m.role);o.value=m.id;choice.append(o);}
 if(!choice.options.length){roleMergeContent.append(node('p','暂无可合并的重复岗位。'));return;}
 const sourceBox=node('div'),previewBox=node('div');function sources(){sourceBox.replaceChildren();previewBox.replaceChildren();const keep=roster.find(m=>m.id===choice.value);for(const m of roster.filter(m=>m.role===keep?.role&&m.id!==keep.id)){const l=node('label');l.className='role-merge-row';const c=document.createElement('input');c.type='checkbox';c.value=m.id;l.append(c,node('span',m.name));sourceBox.append(l);}}
 choice.onchange=sources;sources();roleMergeContent.append(node('p','保留员工'),choice,node('p','合并退出员工（完成交接后）'),sourceBox);
 mergeButton(roleMergeContent,'预览交接范围',async()=>{
  const sourceIds=[...sourceBox.querySelectorAll('input:checked')].map(e=>e.value),keepId=choice.value;
  if(!sourceIds.length)throw Error('请选择至少一位需要交接的员工');
  const plan=await api('roleMergePreview',{keepId,sourceIds});previewBox.replaceChildren();
  previewBox.append(node('p','关联未完成任务 '+plan.tasks.length+' 项 · Git '+plan.commit.slice(0,8)));
  for(const t of plan.tasks)previewBox.append(node('p',t.title+' · '+t.state));
  const summary=document.createElement('textarea');summary.maxLength=600;summary.placeholder='简短交接摘要；详细内容放 docs';summary.setAttribute('aria-label','交接摘要');
  const docs=document.createElement('select');docs.multiple=true;docs.size=4;docs.setAttribute('aria-label','选择已提交的交接文档（最多四份）');
  for(const file of plan.documents){const o=node('option',file);o.value=file;docs.append(o);}
  previewBox.append(node('p','选择 docs 交接文档（最多四份）'),docs,summary);
  mergeButton(previewBox,'准备交接',async()=>{if(!summary.value.trim()||!docs.selectedOptions.length)throw Error('请选择交接文档并填写摘要');if(!await confirmTeamAction('只准备交接，不退出员工。继续？'))return;await api('prepareRoleMerge',{keepId,sourceIds,previewDigest:plan.previewDigest,summary:summary.value,documents:[...docs.selectedOptions].map(x=>x.value),confirm:true});await renderRoleMerge();});
 });roleMergeContent.append(previewBox);
}
$('#openRoleMerge').onclick=()=>run(async()=>{await renderRoleMerge();roleMergeDialog.showModal();});
$('#refresh').onclick=()=>run(async()=>{await refreshTalent();await refresh();});
const settingsContext=()=>({view:view(),project:boardProject===$('#project').value?boardProject:null,board});
const executionSettings=createExecutionSettings({$,node,api,run,refresh,context:settingsContext});
const permissionSettings=createPermissionSettings({$,node,fillRoles,api,run,refresh,context:settingsContext});

$('#role').onchange=loadProfile;


$('#saveProfile').onclick=()=>run(async()=>{if(boardProject!==$('#project').value.trim())throw Error('请先刷新项目');const role=$('#role').value;const old=board?.roleProfiles?.find(p=>p.role===role);await api('saveRoleProfile',{role,profile:{expectedRevision:old?.revision??0,responsibilities:$('#responsibilities').value,skills:old?.skills??[],requestedCapabilities:lines($('#capabilities').value)}});await refresh();});

$('#skillMarkdownFile').onchange=async e=>{
 const input=e.currentTarget,file=input.files?.[0],project=boardProject,notice=$('#skillDraftStatus');
 if(!file)return;
 if(!/\.md$/i.test(file.name)||file.size>32768){notice.textContent='请选择不超过 32 KB 的 .md 文件。';input.value='';return;}
 try{
  const content=await file.text();
  if(project!==boardProject||!project||project!==$('#project').value||input.files?.[0]!==file)return;
  $('#skillContent').value=content;notice.textContent='Markdown 已读入草稿，尚未登记。';
 }catch{notice.textContent='文件无法读取。';}
};
const skillIdentity=()=>({id:$('#skillId').value.trim(),version:$('#skillVersion').value.trim()});
$('#registerSkill').onclick=()=>run(async()=>{await api('registerSkill',{...skillIdentity(),content:$('#skillContent').value});await refresh();});

$('#bindMember').onclick=()=>run(async()=>{
 if(!boardProject||boardProject!==$('#project').value.trim())throw Error('请先刷新项目');
 const member=board.members.find(m=>m.id===$('#bindMemberId').value);
 const sessionKey=$('#bindSessionKey').value.trim();
 if(!member||!sessionKey)throw Error('请选择员工并输入已授权会话标识');
 if(!await confirmTeamAction('确认绑定 '+boardProject+' / '+member.name+'？'))return;
 try{await api('bindMember',{memberId:member.id,sessionKey,expectedGeneration:member.generation});}finally{$('#bindSessionKey').value='';}
 await refresh();
});


for(const a of document.querySelectorAll('[data-view]'))a.prepend(navIcon(a.dataset.view));
for(const shortcut of document.querySelectorAll('#mobileTeamNav a[href^="#"]')){
 const sidebarLink=[...document.querySelectorAll('#sidebar a[data-view]')].find(link=>link.hash===shortcut.hash);
 if(sidebarLink)shortcut.prepend(navIcon(sidebarLink.dataset.view));
}
$('#mobileMore').prepend(navIcon('menu'));
applyModuleIcons();
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
let teamTemplates=[],talentTab='roles';
let talent=[],talentAvailable=false,editingTalent=null,hireCounts=new Map(),pendingHire=[];
function talentCard(r){
 const card=node('article',undefined,'talent-card');
 card.append(navIcon(r.icon),node('strong',r.label),node('small',r.english),node('p',r.responsibilities));
 if(r.recruitment==='consultation_only')card.append(node('small','仅咨询 · 暂不可招募','pill'));
 return card;
}
function showTalent(t){
 if(busy)return;
 editingTalent=t;
 $('#talentDetailTitle').textContent=t?.label??'新建职业';
 const body=$('#talentDetailBody');body.replaceChildren();
 $('#talentEditStatus').textContent='';
 $('#talentEditor').hidden=!!t?.builtin;
 if(t?.builtin){
  body.append(node('small',t.english+' · '+t.role),node('p',t.responsibilities,'employee-intro'));
  if(t.outputs)roleSkillsUI.describe(body,{outputs:t.outputs,methods:t.specialties});
  if(t.recruitment==='consultation_only')body.append(node('p','全局模板仅供咨询；经授权的项目可在招聘面板启用并核验七项固定版本产品技能，之后仅该项目可招聘。其他项目仍不可招聘。'));
  else if(t.readinessNote)body.append(node('p',t.readinessNote));
  for(const s of t.outputs?[]:t.specialties??[]){
   const row=node('p',s.label+'：'+s.description),d=s.draft;
   if(d?.status==='draft'&&d.repository==='hedydev/hero-skills'&&/^[a-f0-9]{40}$/.test(d.revision)&&
      /^skills\/product-[a-z-]+\/SKILL\.md$/.test(d.path)){
    const link=node('a',' 查看技能草案');link.href='https://github.com/hedydev/hero-skills/blob/'+d.revision+'/'+d.path;
    link.target='_blank';link.rel='noopener noreferrer';row.append(link);
   }
   body.append(row);
  }
 }else{
  for(const [id,v] of Object.entries({talentRole:t?.role??'',talentLabel:t?.label??'',talentEnglish:t?.english??'',talentResponsibilities:t?.responsibilities??'',talentSkills:(t?.skills??[]).join('\n'),talentCapabilities:(t?.requestedCapabilities??[]).join('\n')}))$('#'+id).value=v;
  $('#talentRole').readOnly=!!t;
 }
 $('#talentDetail').showModal();
}
function renderTalent(){
 const root=$('#talentCards');root.replaceChildren();
 for(const t of talent){
  const {card,body,actions}=createPersonnelCard({kind:'template',title:t.label,subtitle:t.english??'职业模板',roleLabel:t.label,
   status:t.recruitment==='consultation_only'?'按项目启用':'职业模板',
   robot:employeeAvatar(t.role),occupation:navIcon(t.icon??'roles')});
  const intro=node('p',t.responsibilities);intro.title=t.responsibilities;body.append(intro);
  const detail=node('button',t.builtin?'职业详情':'查看 / 编辑'),edit=node('button',t.builtin?'复制为自定义模板':'编辑模板');
  detail.type=edit.type='button';detail.onclick=()=>showTalent(t);edit.disabled=!talentAvailable;edit.onclick=()=>editTeamTemplate(t);
  actions.append(detail);
  if(t.recruitment!=='consultation_only')actions.append(edit);
  root.append(card);
 }
 $('#newTalent').disabled=!talentAvailable;
}
function editTeamTemplate(template){
 const dialog=node('dialog'),title=node('h2',template?.builtin?'复制团队模板':template?'编辑团队模板':'新建团队模板');
 const id=node('input'),label=node('input'),description=node('textarea'),rows=node('div'),status=node('p'),save=node('button','保存模板'),close=node('button','取消'),add=node('button','＋ 增加成员');
 const editing=template&&!template.builtin?template:null;
 id.value=editing?.id??'';id.readOnly=!!editing;label.value=template?.label??'';description.value=template?.description??'';
 const slots=(template?.slots??[{id:'slot-1',role:'lead',superior:null}]).map(s=>({...s}));
 function field(name,input){const l=node('label',name);l.append(input);return l;}
 function draw(){
  rows.replaceChildren();
  for(const slot of slots){
   const row=node('div',undefined,'org-card'),role=node('select'),superior=node('select'),remove=node('button','删除成员');
   for(const t of talent){const o=node('option',t.label);o.value=t.role;role.append(o);}
   role.value=slot.role;role.onchange=()=>{slot.role=role.value;};
   const owner=node('option','Product Owner');owner.value='';superior.append(owner);
   for(const other of slots.filter(s=>s.id!==slot.id)){const o=node('option',other.role+' / '+other.id);o.value=other.id;superior.append(o);}
   superior.value=slot.superior??'';superior.onchange=()=>{slot.superior=superior.value||null;};
   remove.disabled=slots.length===1;remove.onclick=()=>{if(slots.some(s=>s.superior===slot.id)){status.textContent='请先调整该成员的下级。';return;}slots.splice(slots.indexOf(slot),1);draw();};
   row.append(node('small',slot.id),field('职业',role),field('直属上级',superior),remove);rows.append(row);
  }
  add.disabled=slots.length>=12;
 }
 add.onclick=()=>{let n=1;while(slots.some(s=>s.id==='slot-'+n))n++;slots.push({id:'slot-'+n,role:'developer',superior:slots.find(s=>s.role==='lead')?.id??null});draw();};
 close.onclick=()=>dialog.close();
 save.onclick=async()=>{save.disabled=true;close.disabled=true;try{await api('saveTeamTemplate',{template:{id:id.value.trim(),label:label.value.trim(),description:description.value.trim(),slots,expectedRevision:editing?.revision??0}});dialog.close();await refreshTalent();}catch(e){status.textContent='保存失败：'+e.message;}finally{save.disabled=false;close.disabled=false;}};
 dialog.addEventListener('cancel',e=>{if(save.disabled)e.preventDefault();});
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.append(title,field('模板标识',id),field('模板名称',label),field('用途说明',description),rows,add,status,save,close);document.body.append(dialog);draw();dialog.showModal();
}
function renderTeamTemplates(){
 const root=$('#teamTemplateCards');root.replaceChildren();
 const create=node('button','＋ 新建团队模板');create.disabled=!talentAvailable;create.onclick=()=>editTeamTemplate(null);root.append(create);
 for(const t of teamTemplates){
  const card=node('article',undefined,'talent-card'),counts=new Map();
  for(const slot of t.slots)counts.set(slot.role,(counts.get(slot.role)??0)+1);
  card.append(node('strong',t.label),node('small',t.slots.length+' 人 · '+(t.builtin?'内置模板':'自定义模板')),node('p',t.description));
  for(const [role,count] of counts)card.append(node('small',(talent.find(x=>x.role===role)?.label??role)+' × '+count));
  const detail=node('details');detail.append(node('summary','查看组织架构'));
  for(const slot of t.slots){const superior=t.slots.find(x=>x.id===slot.superior);detail.append(node('p',(superior?superior.role+' / '+superior.id:'Product Owner')+' → '+slot.role+' / '+slot.id));}
  card.append(detail);root.append(card);
 }
}
function showTalentTab(tab){
 talentTab=tab;$('#talentRolePanel').hidden=tab!=='roles';$('#talentTeamPanel').hidden=tab!=='teams';
 $('#talentRoleTab').setAttribute('aria-pressed',String(tab==='roles'));$('#talentTeamTab').setAttribute('aria-pressed',String(tab==='teams'));$('#newTalent').hidden=tab!=='roles';
}
$('#talentRoleTab').onclick=()=>showTalentTab('roles');
$('#talentTeamTab').onclick=()=>showTalentTab('teams');
async function refreshTalent(){
 try{const d=await api('talentCatalog');talent=d.templates;talentAvailable=true;$('#talentStatus').textContent='';}
 catch(e){talent=[];talentAvailable=false;$('#talentStatus').textContent='职业库不可用：'+e.message;}
 try{teamTemplates=(await api('teamTemplates')).templates;$('#teamTemplateStatus').textContent='';}catch(e){teamTemplates=[];$('#teamTemplateStatus').textContent='团队模板不可用：'+e.message;}
 renderTeamTemplates();showTalentTab(talentTab);
 renderTalent();if(board){renderMembers(board);renderHire(board);}
}
$('#newTalent').onclick=()=>showTalent(null);
$('#closeTalent').onclick=()=>$('#talentDetail').close();
$('#saveTalent').onclick=()=>run(async()=>{
 try{
  await api('saveTalent',{template:{role:$('#talentRole').value.trim(),label:$('#talentLabel').value.trim(),english:$('#talentEnglish').value.trim(),responsibilities:$('#talentResponsibilities').value.trim(),skills:lines($('#talentSkills').value),requestedCapabilities:lines($('#talentCapabilities').value),expectedRevision:editingTalent?.revision??0}});
  await refreshTalent();$('#talentDetail').close();
 }catch(e){$('#talentEditStatus').textContent=e.message==='stale_talent_template'?'模板已更新，请关闭后重新打开。':'保存失败：'+e.message;}
});
const memberState={unbound:'待绑定',idle:'空闲',working:'工作中',replacement_pending:'待替换',handoff_pending:'待交接'};
const employeeColors={lead:'#8B5CF6',developer:'#2563EB',qa:'#16A34A',devops:'#EA580C',designer:'#DB2777',reviewer:'#0891B2',writer:'#64748B'};
function employeeAvatar(role){
 const avatar=node('span',undefined,'employee-avatar');
 const color=employeeColors[role]??'#64748B';
 avatar.style.color=color;
 avatar.style.backgroundColor=color+'18';
 avatar.style.display='inline-flex';avatar.style.alignItems='center';avatar.style.justifyContent='center';
 avatar.style.width='48px';avatar.style.height='48px';avatar.style.borderRadius='12px';
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 for(const [k,v] of Object.entries({width:'28',height:'28',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);
 for(const [tag,attrs] of [['rect',{x:4,y:7,width:16,height:13,rx:3}],['path',{d:'M12 3v4M2 11v5M22 11v5M9 16h6'}],['circle',{cx:9,cy:12,r:0.8}],['circle',{cx:15,cy:12,r:0.8}]]){
  const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));svg.append(el);
 }
 avatar.append(svg);return avatar;
}
const bindingHealthReads=new Map(),liveBindingEvidence=new Map(),enrollmentFeedbackByProject=new Map();
const enrollmentKey=(p,m)=>JSON.stringify([p,m.id,m.generation]);
function enrollmentWidget(b,m){
 const el=createAsyncFeedback(document),key=enrollmentKey(boardProject,m);
 el.dataset.enrollmentFeedback=key;
 paintAsyncFeedback(el,enrollmentFeedbackByProject.get(key)??enrollmentInitialFeedback(b,m)??{});
 return el;
}
function setEnrollmentFeedback(p,m,value){
 const key=enrollmentKey(p,m);enrollmentFeedbackByProject.set(key,value);
 if(enrollmentFeedbackByProject.size>150)enrollmentFeedbackByProject.delete(enrollmentFeedbackByProject.keys().next().value);
 for(const el of document.querySelectorAll('[data-enrollment-feedback]'))if(el.dataset.enrollmentFeedback===key)paintAsyncFeedback(el,value);
 for(const button of document.querySelectorAll('[data-enrollment-submit]'))if(button.dataset.enrollmentSubmit===key){
  button.disabled=enrollmentFeedbackLocked(value.state)||button.dataset.enrollmentChoiceReady==='false';
  if(button.dataset.enrollmentCheck==='true'&&['paused','receipt_missing'].includes(value.state))button.textContent='核对原回执';
  if(button.dataset.enrollmentCheck==='true'&&value.state==='creation_verified')button.textContent='继续入职';
 }
}
const feedbackOutcome=r=>r.ready?'onboarded':r.phase==='creation_not_submitted'?'not_submitted':r.reconciliationReason==='receipt_not_observed'?'receipt_missing':r.phase==='ordinary_route_pending'?'paused':r.phase==='creation_pending'?'pending':'checking';

function liveBindingNode(m,kind){
 const el=node(kind==='detail'?'p':'span',employeeBindingStatus('checking')[kind==='detail'?'detail':'label'],kind==='detail'?'employee-binding-health-note':'pill');
 el.dataset.liveEmployeeBinding=kind;el.dataset.memberId=m.id;el.dataset.generation=String(m.generation);el.dataset.bindingHealth='checking';return el;
}
function memberLiveBinding(m){
 const row=m&&liveBindingEvidence.get(enrollmentKey(boardProject,m));
 return row&&Date.now()-row.observedAt<45000?row:null;
}
async function updateEmployeeBindingHealth(b){
 const projectKey=boardProject,selected=(b?.members??[]).filter(m=>m.chatBinding?.state==='bound'&&m.state!=='retired');
 const still=()=>board===b&&boardProject===projectKey&&picker.value===projectKey;
 if(!projectKey||!still()||!selected.length)return;
 let read=bindingHealthReads.get(projectKey);
 if(!read){read=api('readEmployeeBindingHealth').catch(()=>null).finally(()=>bindingHealthReads.delete(projectKey));bindingHealthReads.set(projectKey,read);}
 const result=await read;if(!still())return;
 for(const m of selected){
  const item=result?.projectKey===projectKey?result.members?.find(r=>r.memberId===m.id&&r.generation===m.generation):null;
  const state=item?.state==='missing'?'missing':m.enrollmentStatus?.state==='onboarding_running'?'initializing':item?.state==='verified'?'verified':'unverified';
  const historical=b.onboarding?.some(x=>x.memberId===m.id&&x.generation===m.generation&&x.ready===true);
  const checkedAt=Number.isFinite(result?.checkedAt)?Math.min(result.checkedAt,Date.now()):Date.now();
  liveBindingEvidence.set(enrollmentKey(projectKey,m),{state,checkedAt,observedAt:Date.now()});
  if(liveBindingEvidence.size>200)liveBindingEvidence.delete(liveBindingEvidence.keys().next().value);
  paintEmployeeBindingHealth(document,m.id,m.generation,historical&&state==='unverified'?'onboarded_unverified':state,item?.sessionTitle,checkedAt);
 }
 if(formalChatAvailable()&&workChatVisible()&&!planRoomUI.selected())refreshFormalChat(false);
}
function employeeThinkingText(b,m){
 if(m.chatBinding?.state!=='bound')return ['',''];
 const e=b?.boundModels?.[m.id],verified=e?.source==='creation'&&e.lastVerifiedMode==='instant';
 const concise='默认 Instant · '+(verified?'创建时已验证 Instant':'当前档位未核验');
 const detail=verified?'当前档位未实时核验'+(e.actualModel?'；创建时回复模型：'+e.actualModel:''):'没有此会话的档位核验回执';
 return [concise,detail];
}
function renderEmployeeChat(body,m){
 const projectKey=boardProject,section=node('section'),status=node('p','正在查询会话…'),url=node('input'),save=node('button','登记已有会话');
 section.classList.add('employee-chat-detail');
 section.setAttribute('aria-label','ChatGPT 会话');
 const sectionHeader=node('div',undefined,'employee-section-header');sectionHeader.append(node('h3','ChatGPT 会话'));
 const boundHref=m.chatBinding?.state==='bound'?m.chatBinding.url:null;
 if(/^https:\/\/chatgpt\.com\/g\/g-p-[0-9a-f]{32}\/c\/[0-9a-f-]{36}$/.test(boundHref??'')){
  const a=node('a','打开会话');a.href=boundHref;a.target='_blank';a.rel='noopener noreferrer';a.dataset.liveEmployeeLink='';a.dataset.memberId=m.id;a.dataset.generation=String(m.generation);sectionHeader.append(a);
 }
 status.className='employee-session-summary';status.hidden=m.chatBinding?.state==='bound';
 section.append(sectionHeader,status,enrollmentWidget(board,m));
 const mappingSummary=node('div',undefined,'employee-summary-item');mappingSummary.append(node('small','ChatGPT 项目'),node('strong','尚未关联'));
 section.append(mappingSummary);
 const [thinkingLabel,thinkingNote]=employeeThinkingText(board,m);
 if(thinkingLabel){
  const thinking=node('div',undefined,'employee-summary-item employee-thinking-mode');
  thinking.append(node('small','思考模式'),node('strong',thinkingLabel),node('small',thinkingNote));section.append(thinking);
 }


 if(m.chatBinding?.state==='bound'){const health=node('div',undefined,'employee-chat-health');health.setAttribute('role','status');
const title=node('p','正在核验会话名称…','employee-binding-health-note');
  title.dataset.liveEmployeeTitle='true';title.dataset.memberId=m.id;title.dataset.generation=String(m.generation);
    const checked=node('time',undefined,'employee-binding-health-note'),recheck=node('button','核对实时连接');
    checked.hidden=true;checked.dataset.liveEmployeeChecked='';checked.dataset.memberId=m.id;checked.dataset.generation=String(m.generation);
    recheck.type='button';recheck.onclick=async()=>{
     if(!current()||recheck.disabled)return;
     recheck.disabled=true;recheck.textContent='正在核对…';
     try{await updateEmployeeBindingHealth(board);}finally{recheck.disabled=false;recheck.textContent='核对实时连接';}
    };
    health.append(liveBindingNode(m,'badge'),liveBindingNode(m,'detail'),title,checked,recheck);section.append(health);
   if(board?.lostEmployeeChatReplacementEnabled&&m.state==='idle'&&!m.task_id){
    const replacement=node('div',undefined,'employee-chat-replacement'),begin=node('button','重新绑定'),confirm=node('button','确认解除失联绑定'),cancel=node('button','取消'),message=node('p'),providerChoice=node('label'),useDefault=node('input'),pickLabel=node('label','新会话 Provider 节点'),nodePicker=node('select');
    let priorNode='',nodeOptions=null;
    replacement.dataset.liveEmployeeRebind='true';replacement.dataset.memberId=m.id;replacement.dataset.generation=String(m.generation);
    replacement.hidden=true;confirm.hidden=cancel.hidden=message.hidden=providerChoice.hidden=pickLabel.hidden=true;
    begin.type=confirm.type=cancel.type='button';message.setAttribute('role','status');useDefault.type='checkbox';useDefault.setAttribute('aria-label','允许用项目默认入职连接创建替代会话');providerChoice.append(useDefault,document.createTextNode('允许用项目默认入职连接创建替代会话（保留原节点的历史配置）'));nodePicker.setAttribute('aria-label','新会话 Provider 节点');pickLabel.append(nodePicker);replacement.append(begin,message,pickLabel,providerChoice,cancel,confirm);section.append(replacement);
    if(board?.employeeProviderNodeSelectionAvailable||projectKey==='ai-team-lab')void api('employeeProviderNodeOptions',{memberId:m.id,expectedGeneration:m.generation}).then(v=>{
     if(current()&&v.selected?.state==='pilot_bound')priorNode=v.nodes.find(n=>n.id===v.selected.nodeId)?.label??v.selected.nodeLabel??v.selected.nodeId;
    }).catch(()=>{});
    cancel.onclick=()=>{confirm.hidden=cancel.hidden=message.hidden=providerChoice.hidden=pickLabel.hidden=true;useDefault.checked=false;begin.hidden=false;};
    nodePicker.onchange=()=>{confirm.disabled=nodeOptions?.configurable&&!nodePicker.value;};
    begin.onclick=async()=>{
     if(!current()||busy||replacement.hidden||begin.disabled)return;
     begin.disabled=true;message.hidden=false;message.textContent='正在核对可用节点…';
     try{
      nodeOptions=await api('lostEmployeeChatNodeOptions',{memberId:m.id,expectedGeneration:m.generation});
      if(!current())return;
      begin.hidden=true;confirm.hidden=cancel.hidden=false;
      pickLabel.hidden=!nodeOptions.configurable;providerChoice.hidden=nodeOptions.configurable||!priorNode;
      if(nodeOptions.configurable){
       nodePicker.replaceChildren(new Option('请选择节点',''),...nodeOptions.nodes.map(n=>{const o=new Option(n.label+(n.selectable?'':' · 未就绪'),n.id);o.disabled=!n.selectable;return o;}));
       const preferred=nodeOptions.nodes.find(n=>n.id===nodeOptions.preferredNodeId);
       if(preferred){priorNode=preferred.label;if(preferred.selectable)nodePicker.value=preferred.id;}
       confirm.disabled=!nodePicker.value;
      }
      message.textContent=(priorNode?'原工作聊天节点：'+priorNode+'。':'')+'先解除已失联的旧绑定，任务和历史保留。这一步不创建会话；下一步需单独确认。';
     }catch{if(current())message.textContent='暂时无法核对可用节点，未解除绑定。';}
     finally{begin.disabled=false;}
    };
    confirm.onclick=async()=>{
     if(!current()||busy||replacement.hidden||confirm.disabled)return;
     confirm.disabled=cancel.disabled=true;
     setEnrollmentFeedback(projectKey,m,{state:'checking',title:'正在验证旧会话失联',detail:'检查精确项目、会话与在途任务；现在不会创建会话。'});
     try{
      await api('prepareLostEmployeeChatReplacement',{memberId:m.id,expectedGeneration:m.generation,confirm:true,useDefaultProvider:useDefault.checked,...(nodeOptions?.configurable?{replacementNodeId:nodePicker.value}:{})});
      if(current()){await refresh();if(boardProject===projectKey&&$('#employeeDetail').open)renderEmployeeDetail(board,m.id);}
     }catch(e){if(current()){setEnrollmentFeedback(projectKey,m,{state:'error',title:'没有解除旧绑定',detail:'请核对节点、员工状态与原会话后重试。'});if(e.message==='lost_employee_chat_default_provider_confirmation_required')providerChoice.hidden=false;message.textContent=({lost_employee_chat_default_provider_confirmation_required:'原节点不是当前项目配置的入职连接。只有明确允许使用项目默认入职连接，才能继续。',lost_employee_chat_not_confirmed:'旧会话仍在，或 Provider 现在无法确认失联。没有解除绑定。',employee_chat_replacement_requires_idle:'员工仍有进行中或待核对的工作。请先处理原任务，不会解除绑定。',pinned_enrollment_node_reconciliation_required:'所选 Provider 正在保护未确认的请求，暂不能创建会话。未解除旧绑定，请先核对原任务。',pinned_enrollment_node_busy:'所选 Provider 忙碌，未解除旧绑定，请稍后核对。',pinned_enrollment_node_admission_unverified:'所选 Provider 写入能力未核验，未解除旧绑定。'}[e.message]??'没有解除绑定，请刷新后重试。');}}
     finally{confirm.disabled=cancel.disabled=false;}
    };
   }
  if(board?.employeeProviderNodeSelectionAvailable||projectKey==='ai-team-lab'){
   const provider=node('div',undefined,'employee-provider-setting'),line=node('div',undefined,'employee-summary-item employee-provider-summary'), meta=node('div'), name=node('strong','正在核对'),change=node('button','切换节点'),
    lostReason=node('small','原会话已失联，请先重新绑定。','employee-node-unavailable'),editor=node('div',undefined,'employee-provider-editor'),label=node('label','工作聊天节点'),select=node('select'),apply=node('button','确认切换'),out=node('p');
   meta.append(node('small','Provider 节点'),name);lostReason.hidden=true;lostReason.dataset.liveEmployeeSwitchReason='';lostReason.dataset.memberId=m.id;lostReason.dataset.generation=String(m.generation);line.append(meta,change,lostReason);
   change.type='button';change.hidden=true;change.dataset.liveEmployeeSwitch='';change.dataset.memberId=m.id;change.dataset.generation=String(m.generation);change.setAttribute('aria-expanded','false');
   editor.hidden=true;change.onclick=()=>{editor.hidden=!editor.hidden;change.setAttribute('aria-expanded',String(!editor.hidden));if(!editor.hidden)select.focus();};
   select.setAttribute('aria-label','工作聊天节点');apply.type='button';apply.disabled=true;
   out.setAttribute('role','status');label.append(select);editor.append(label,apply,out);provider.append(line,editor);section.append(provider);
   const active=()=>provider.isConnected&&boardProject===projectKey&&$('#employeeDetail').dataset.memberId===m.id;
   const args={memberId:m.id,expectedGeneration:m.generation};
   let revision=0,loaded=null;
   const ready=()=>{apply.disabled=!loaded?.idle||!loaded?.nodes.some(n=>n.id===select.value&&n.selectable)||(loaded.selected.workChatEnabled===true&&select.value===loaded.selected.nodeId);};
   select.onchange=ready;
   const paint=data=>{
    if(!active())return;
    loaded=data;revision=data.selected.revision;change.hidden=!data.workChatConfigurable;
    const routed=data.selected.workChatEnabled===true;
    name.textContent=routed?(data.nodes.find(n=>n.id===data.selected.nodeId)?.label??data.selected.nodeLabel??'已选节点'):'项目默认节点';
    change.disabled=!data.idle||!data.nodes.some(n=>n.selectable);
    change.dataset.providerDisabled=String(change.disabled);if(change.dataset.chatMissing==='true'){change.disabled=true;change.title='会话已失联，请先重新绑定。';}
    line.querySelector('.employee-node-state-reason')?.remove();
    if(!change.hidden&&change.dataset.providerDisabled==='true')line.append(node('small',!data.idle?'员工有在途工作，结束后可切换。':'没有通过核验的可用节点。','employee-node-unavailable employee-node-state-reason'));

    select.replaceChildren(new Option('请选择节点',''),...data.nodes.map(n=>{
     const o=new Option(n.label+(n.selectable?'':' · 未就绪或员工忙碌'),n.id);o.disabled=!n.selectable;return o;
    }));
    select.value=data.selected.nodeId??'';
    out.textContent='只切换此员工的文字工作聊天连接，保留会话和历史。所选节点不可用时，不会自动改用另一节点。';
    ready();
   };
   apply.onclick=async()=>{
    if(!active()||apply.disabled)return;
    apply.disabled=true;select.disabled=true;out.textContent='正在核对所选节点与会话…';
    try{
     const r=await api('saveEmployeeProviderNode',{...args,nodeId:select.value,expectedRevision:revision,workChatEnabled:true});
     if(active()){paint({...loaded,selected:r.selected});editor.hidden=true;change.setAttribute('aria-expanded','false');change.focus();}
    }catch{if(active())out.textContent='未保存：节点、员工状态或会话可能已变化。重新打开详情再核对。';}
    finally{if(active()){select.disabled=false;ready();}}
   };
   void api('employeeProviderNodeOptions',args).then(paint).catch(()=>{if(active())name.textContent='暂无法核对节点';});
  }
  if(board?.employeeOrdinaryProfileSelectionAvailable){
   const provider=node('div',undefined,'employee-provider-setting ordinary-profile-setting'),line=node('div',undefined,'employee-summary-item employee-provider-summary'),meta=node('div'),name=node('strong','正在核对'),change=node('button','选择 Profile'),editor=node('div',undefined,'employee-provider-editor'),label=node('label','执行 Profile'),select=node('select'),apply=node('button','核验并启用'),out=node('p');
   provider.hidden=true;editor.hidden=true;meta.append(node('small','普通 Chrome · Provider Profile'),name);line.append(meta,change);label.append(select);editor.append(label,apply,out);provider.append(line,editor);section.append(provider);change.type=apply.type='button';change.setAttribute('aria-expanded','false');select.setAttribute('aria-label','普通 Chrome 执行 Profile');out.setAttribute('role','status');
   const args={memberId:m.id,expectedGeneration:m.generation},active=()=>provider.isConnected&&boardProject===projectKey&&$('#employeeDetail').dataset.memberId===m.id;let data=null;
   const ready=()=>{apply.disabled=!data?.editable||!data.idle||!data.profiles.some(p=>p.profileId===select.value&&p.selectable);};
   const paint=v=>{if(!active()||!v.configured)return;data=v;provider.hidden=false;for(const old of section.querySelectorAll('.employee-provider-setting'))if(old!==provider)old.hidden=true;
    name.textContent=v.selected?v.selected.nodeLabel+' · '+v.selected.profileLabel:'尚未启用执行 Profile';change.disabled=!v.editable||!v.idle;
    select.replaceChildren(new Option('请选择普通 Chrome Profile',''),...v.profiles.map(p=>{const o=new Option(p.nodeLabel+' · '+p.profileLabel+(p.selectable?'':p.eligible?' · 连接/账号待核验':' · 未绑定此会话'),p.profileId);o.disabled=!p.selectable;return o;}));select.value=v.selected?.profileId??'';
    out.textContent=!v.editable?'项目暂停后可核验并选择；不同账号不会共用原会话。':!v.idle?'员工存在在途操作，不能切换。':'只启用有明确账号与会话授权的 Profile；发送前仍会再次核验，不会自动回落到 CDP。';ready();};
   change.onclick=()=>{editor.hidden=!editor.hidden;change.setAttribute('aria-expanded',String(!editor.hidden));if(!editor.hidden)select.focus();};select.onchange=ready;
   apply.onclick=async()=>{if(!active()||apply.disabled)return;apply.disabled=select.disabled=true;out.textContent='正在核验目标浏览器、账号与原会话…';try{const next=await api('saveEmployeeOrdinaryProfile',{...args,profileId:select.value,expectedRevision:data.revision});if(active()){paint(next);editor.hidden=true;change.setAttribute('aria-expanded','false');out.textContent='已核验并启用该 Profile。';change.focus();}}catch{if(active())out.textContent='未启用：账号、会话、节点或员工状态未核实。不会切换。';}finally{if(active()){select.disabled=false;ready();}}};
   void api('employeeOrdinaryProfileOptions',args).then(paint).catch(()=>{});
  }
  const status=node('p',undefined,'muted');status.hidden=true;section.append(status);
  void api('readProviderNodeBindingHealth').then(result=>{
   if(!status.isConnected||result.projectKey!==projectKey||boardProject!==projectKey||$('#employeeDetail').dataset.memberId!==m.id)return;
   const x=result.bindings?.find(r=>r.memberId===m.id&&r.generation===m.generation);if(!x)return;
   const labels={verified:'绑定已核对',missing:'未找到对应会话',binding_mismatch:'与当前员工绑定不一致',unverified:'暂无法核对'};
   status.textContent='节点 '+x.nodeId+' · '+(labels[x.state]??'状态未知')+'（只读）';status.hidden=false;
  }).catch(()=>{});
 }

 if(['unbound','replacement_pending'].includes(m.state)){
  const action=employeeEnrollmentAction(board,m);
  if(action?.label&&(m.state==='replacement_pending'||action.retry||board.ordinaryCreationProfiles?.length&&!action.requestId)){
   const target=board?.replacementEnrollmentNodes?.[m.id],where=target?'在所选节点「'+target+'」':'在项目配置的入职 Provider';
   const paused=['paused','receipt_missing'].includes(enrollmentFeedbackByProject.get(enrollmentKey(projectKey,m))?.state??enrollmentInitialFeedback(board,m)?.state)&&action.requestId&&!action.retry;
   const create=node('button',paused?'核对原回执':action.label),result=node('p','保留原员工和历史。新会话将'+where+'创建并入职。');
   create.type='button';create.dataset.enrollmentSubmit=enrollmentKey(projectKey,m);create.dataset.enrollmentCheck=String(!!action.requestId&&!action.retry);
   create.disabled=enrollmentFeedbackLocked((enrollmentFeedbackByProject.get(enrollmentKey(projectKey,m))??enrollmentInitialFeedback(board,m))?.state);
   result.setAttribute('role','status');section.append(result,create);
   let nodeOptions=null,chosenNode=null;
   let chosenProfile=null;const ordinaryOptions=!action.requestId&&!action.retry?(board.ordinaryCreationProfiles??[]):[];
   if(ordinaryOptions.length){const options=node('label','入职普通 Chrome Profile'),choose=node('select');choose.setAttribute('aria-label','入职普通 Chrome Profile');options.append(choose);section.insertBefore(options,create);choose.replaceChildren(new Option('请选择运行节点和 Profile',''),...ordinaryOptions.map(p=>new Option(p.nodeLabel+' · '+p.profileLabel+(p.default?'（默认）':''),p.profileId)));choose.value=ordinaryOptions.find(p=>p.default)?.profileId??'';
    choose.onchange=()=>{chosenProfile=ordinaryOptions.find(p=>p.profileId===choose.value)??null;create.dataset.enrollmentChoiceReady=String(!!chosenProfile);create.disabled=!chosenProfile||enrollmentFeedbackLocked((enrollmentFeedbackByProject.get(enrollmentKey(projectKey,m))??enrollmentInitialFeedback(board,m))?.state);result.textContent=chosenProfile?'将在 '+chosenProfile.nodeLabel+' · '+chosenProfile.profileLabel+' 核验账号和 Instant 后创建会话。不可用时不会切换账户。':'请选择已配置的 Profile。';};choose.onchange();
   }

   if(action.ordinaryRetry){const p=(board.ordinaryCreationProfiles??[]).find(x=>x.profileId===action.profileId);result.textContent='原请求已明确未提交，只能使用原 Profile '+(p?p.nodeLabel+' · '+p.profileLabel:'')+'重新核验；不会回落其他账户。';}
   if(action.retry&&!action.ordinaryRetry){
    const options=node('label','重试使用的 Provider 节点'),choose=node('select');options.hidden=true;choose.setAttribute('aria-label','重试使用的 Provider 节点');options.append(choose);section.insertBefore(options,create);
    create.disabled=true;create.dataset.enrollmentChoiceReady='false';result.textContent='选择具备 Instant 的节点后再确认创建。';
    void api('lostEmployeeChatNodeOptions',{memberId:m.id,expectedGeneration:m.generation}).then(r=>{
     if(!current())return;nodeOptions=r;
     if(!r.configurable){create.disabled=false;create.dataset.enrollmentChoiceReady='true';return;}
     options.hidden=false;choose.replaceChildren(new Option('请选择节点',''),...r.nodes.map(n=>{const opt=new Option(n.label,n.id);opt.disabled=!n.selectable;return opt;}));
     if(r.preferredNodeId&&r.nodes.some(n=>n.id===r.preferredNodeId&&n.selectable))choose.value=r.preferredNodeId;
     choose.onchange=()=>{chosenNode=r.nodes.find(n=>n.id===choose.value&&n.selectable)??null;create.dataset.enrollmentChoiceReady=String(!!chosenNode);create.disabled=!chosenNode;};choose.onchange();
    }).catch(()=>{if(current())result.textContent='无法核对入职节点。原请求不会重新提交。';});
   }
   create.onclick=async()=>{
    if(!current()||busy||create.disabled)return;
    create.disabled=true;
    try{
     const destination=chosenProfile?'在「'+chosenProfile.nodeLabel+' · '+chosenProfile.profileLabel+'」':chosenNode?'在所选节点「'+chosenNode.label+'」':where;
     if((!action.requestId||action.retry)&&!await confirmTeamAction(destination+'创建一个新会话并发送入职说明（仅限已核实的 Instant）。旧历史不会被复制或删除。所选节点不可用时不会切换到其他节点。',{title:'确认创建替代会话',approveLabel:'创建并重新入职'}))return;
     if(!current()||busy)return;
     const readOnly=enrollmentFeedbackByProject.get(enrollmentKey(projectKey,m))?.state==='paused'&&action.requestId&&!action.retry;
     setEnrollmentFeedback(projectKey,m,{state:action.requestId&&!action.retry?'checking':'starting'});
     if(readOnly){
      const verified=await checkEmployeeEnrollmentReceipt({api,member:m,action});
      setEnrollmentFeedback(projectKey,m,{...verified,checkedAt:Date.now()});await refresh();if(boardProject===projectKey&&$('#employeeDetail').open)renderEmployeeDetail(board,m.id);return;
     }
     const next=await advanceProjectEmployeeEnrollment({api,member:m,action,stillCurrent:current,replacementNodeId:chosenNode?.id,profileId:chosenProfile?.profileId});
     setEnrollmentFeedback(projectKey,m,{state:feedbackOutcome(next),checkedAt:Date.now()});
     if(current()){result.textContent=next.ready?'已重新入职。':next.phase==='ordinary_route_pending'?'原会话已登记，仍需核验当前账号和入职通道。不会重复创建。':next.phase==='creation_not_submitted'?'Instant 模式未能核验，没有提交。请选择可用节点后重试。':next.reconciliationReason==='receipt_not_observed'?'暂未找到原创建回执，不能确认未提交；不要重新创建。':'正在等待原请求回执。不要重复创建。';await refresh();if(boardProject===projectKey&&$('#employeeDetail').open)renderEmployeeDetail(board,m.id);}
    }catch(e){if(current())setEnrollmentFeedback(projectKey,m,{state:'error'});}
    finally{
     create.disabled=enrollmentFeedbackLocked(enrollmentFeedbackByProject.get(enrollmentKey(projectKey,m))?.state)||action.retry&&nodeOptions?.configurable&&!chosenNode;
     enrollmentReceiptPoll.sync();
    }
   };
  }
 }

 const mapping=node('details'),summary=node('summary','项目 ChatGPT 关联配置'),projectUrl=node('input'),prefix=node('input'),configure=node('button','保存项目关联'),mappingStatus=node('p');
 projectUrl.type='url';projectUrl.placeholder='https://chatgpt.com/g/g-p-…';projectUrl.setAttribute('aria-label','ChatGPT Project 链接');
 prefix.placeholder='项目会话名称前缀';prefix.value=($('#project').selectedOptions[0]?.textContent??'').trim();prefix.setAttribute('aria-label','项目会话名称前缀');
 configure.type='button';mapping.append(summary,projectUrl,prefix,configure,mappingStatus);section.append(mapping);
 configure.onclick=async()=>{
  if(!current()||busy||configure.disabled)return;
  configure.disabled=true;
  try{
   const parsed=new URL(projectUrl.value.trim());
   const match=parsed.pathname.match(new RegExp('^/g/(g-p-[0-9a-f]{32})(?:-[^/]+)?/?$'));
   if(parsed.origin!=='https://chatgpt.com'||parsed.username||parsed.password||parsed.search||parsed.hash||!match)throw Error('请输入 ChatGPT Project 首页链接');
   const alias=projectKey.slice(0,11)+'-'+match[1].slice(-8);
   await api('registerChatProject',{project:{alias,providerProjectId:match[1],projectName:prefix.value.trim()}});
   if(current()){mappingStatus.textContent='项目关联已保存';mapping.open=false;await load();}
  }catch(e){if(current())mappingStatus.textContent='保存失败：'+e.message;}
  finally{if(current()&&!projectUrl.disabled)configure.disabled=false;}
 };
 url.type='url';url.placeholder='https://chatgpt.com/g/…/c/…';url.setAttribute('aria-label','员工 ChatGPT 会话链接');
 save.type='button';save.disabled=true;
 if(m.state==='unbound'){section.append(url,save,node('small','登记不代表身份验证或入职。自动分配尚未启用。'));}
 const verification=node('div'),profile=node('select'),refreshProfiles=node('button','刷新可用账号'),verify=node('button','核查会话'),verificationStatus=node('p');
 profile.setAttribute('aria-label','员工 Provider 账号');refreshProfiles.type=verify.type='button';verify.disabled=true;verification.hidden=true;
 verification.append(node('small','Provider 账号'),profile,refreshProfiles,verify,verificationStatus);section.append(verification);
 let enrolled=null;
 refreshProfiles.onclick=async()=>{
  if(!current()||refreshProfiles.disabled)return;
  refreshProfiles.disabled=true;verify.disabled=true;
  try{const result=await api('listChatDockProfiles');if(!current())return;profile.replaceChildren();const empty=node('option','请选择已授权账号');empty.value='';profile.append(empty);for(const p of result.profiles){const opt=node('option',p.name);opt.value=p.id;profile.append(opt);}verificationStatus.textContent=result.profiles.length?'选择账号后核查会话':'暂无可用账号，请在 ChatDock 登录并启动会话。';}
  catch{if(current())verificationStatus.textContent='账号查询失败，请检查 Provider 连接。';}
  finally{if(current())refreshProfiles.disabled=false;}
 };
 profile.onchange=()=>{verify.disabled=!profile.value||!enrolled;verificationStatus.textContent='待核查';};
 verify.onclick=async()=>{
  if(!current()||verify.disabled||!enrolled)return;
  verify.disabled=profile.disabled=refreshProfiles.disabled=true;
  try{const result=await api('inspectEmployeeChat',{chatId:enrolled.chatId,accountId:profile.value});if(current()){const blocker={employee_not_unbound:'员工状态已变化',enrollment_missing_or_stale:'入职记录已失效',fresh_provider_verification_required:'需要重新核查会话',authenticated_transport_unavailable:'等待独立 MCP 授权通道',independent_transport_verification_required:'等待 MCP 身份验证'}[result.enrollment?.state]??'尚未激活员工绑定';verificationStatus.textContent=result.verified?'会话归属已验证 · '+({idle:'空闲',busy:'忙碌',unknown:'活动状态未知'}[result.activity]??'未知')+' · '+blocker:'核查未通过 · '+(result.reason??'无法确认身份');}}
  catch{if(current())verificationStatus.textContent='核查失败，请重新检查账号及项目关联。';}
  finally{if(current()){profile.disabled=refreshProfiles.disabled=false;verify.disabled=!profile.value;}}
 };
 body.append(section);
 const current=()=>boardProject===projectKey&&$('#project').value===projectKey&&section.isConnected;
 async function load(){
  try{
   const [{mapping:configured},rows]=await Promise.all([api('getChatProject'),api('listEmployeeChats')]);if(!current())return;
   if(configured&&/^g-p-[0-9a-f]{32}$/.test(configured.providerProjectId??'')){
    projectUrl.disabled=prefix.disabled=configure.disabled=true;
    const link=node('a',configured.providerProjectName??configured.projectName??'打开已关联项目');
    link.href='https://chatgpt.com/g/'+configured.providerProjectId;link.target='_blank';link.rel='noopener noreferrer';
    mappingSummary.replaceChildren(node('small','ChatGPT 项目'),link);
    mapping.remove();
   }
   else{mapping.open=true;mappingStatus.textContent='请先关联项目，再登记员工会话。';}
   const row=rows.find(c=>c.memberId===m.id&&c.generation===(['unbound','replacement_pending'].includes(m.state)?m.generation+1:m.generation));
   const onboarded=board?.onboarding?.some(r=>r.memberId===m.id&&r.generation===m.generation&&r.ready===true);
   status.textContent=m.chatBinding?.state==='bound'?'已登记 · '+(onboarded?'入职记录已确认':'入职待确认'):row?'计划名称：'+row.desiredTitle+' · '+(row.state==='pending_verification'?(row.verifiedAt?'曾通过会话核查 · 尚未入职':'待身份验证'):row.state):'尚未登记会话';
   enrolled=row??null;verification.hidden=!row||m.state!=='unbound';if(!verification.hidden)await refreshProfiles.onclick();
   save.disabled=!configured||!!row||m.state!=='unbound';url.disabled=!configured||!!row;
  }catch(e){if(current())status.textContent='查询失败：'+e.message;}
 }
 save.onclick=async()=>{
  if(!current()||busy||save.disabled)return;
  save.disabled=true;
  try{const result=await api('prepareEmployeeChat',{memberId:m.id,url:url.value.trim(),expectedGeneration:m.generation});if(current()){status.textContent=result.desiredTitle+' · 待身份验证';url.disabled=true;await load();}}
  catch(e){if(current()){status.textContent='登记失败：'+e.message;save.disabled=false;}}
 };
 void load();
}
function showTaskTab(kind){
 const execution=kind==='execution';
 $('#taskExecutionPanel').hidden=!execution;$('#taskPlanningPanel').hidden=execution;
 $('#taskExecutionTab').setAttribute('aria-pressed',String(execution));
 $('#taskPlanningTab').setAttribute('aria-pressed',String(!execution));
}
$('#taskExecutionTab').onclick=()=>showTaskTab('execution');
$('#taskPlanningTab').onclick=()=>showTaskTab('planning');
// Requirement intake is a local owner registration, independent from the
// deliberately disabled dispatch policy. Keep the same operation ID on a
// retry after a lost acknowledgement, and reject edited in-flight drafts.
const formalIntakePending=new Map(),formalIntakeDrafts=new Map();
let formalIntakeProject=null;
$('#taskFormalDraft').oninput=()=>{if(formalIntakeProject)formalIntakeDrafts.set(formalIntakeProject,$('#taskFormalDraft').value);};
$('#taskFormalSave').onclick=()=>run(async()=>{
 const project=$('#project').value.trim(),draft=$('#taskFormalDraft'),status=$('#taskFormalSaveStatus'),body=draft.value.trim();
 if(!project||boardProject!==project||formalIntakeProject!==project||!body)throw Error('请选择项目并填写正式需求');
 let pending=formalIntakePending.get(project);
 if(pending&&pending.body!==body){status.textContent='上次保存结果尚未核实，请恢复原需求文本后以同一编号核对。';return;}
 if(!pending){pending={body,id:crypto.randomUUID()};formalIntakePending.set(project,pending);}
 try{
  const saved=await api('submitProductRequest',{body,requestId:pending.id});
  if(saved?.id!==pending.id)throw Error('保存未确认');
  formalIntakePending.delete(project);formalIntakeDrafts.delete(project);
  if($('#project').value.trim()===project){draft.value='';status.textContent='已登记正式需求，尚未批准或派发。';}
  await refresh();
 }catch(e){status.textContent='保存结果待核对。保留原需求与编号，可安全再次核对；不会重复登记。';}
});
const taskLabels={held:'等待开工',ready:'待处理',assigned:'已分配',running:'进行中',review:'待验收',completed:'已完成',blocked:'阻塞',cancelled:'已取消'};
$('#taskSearch').oninput=$('#taskState').onchange=()=>{if(board)renderTaskList(board);};
function formalMarkdown(text){
 const root=node('div',undefined,'formal-record-markdown');
 renderChatMarkdown(root,String(text??''),node);return root;
}
function formalProposalSource(r){
 return r.proposal_source==='observed_owner_review'?node('small','人工核对的原网页回复 · 历史模型未证实 · 不作自动执行凭据','muted'):null;
}
function renderTaskBoard(b){
 const archive=$('#validationArchiveSummary'),summary=b.archiveSummary;
 archive.hidden=!summary?.requests;
 archive.textContent=summary?.requests?'已归档验证需求 '+summary.requests+' 条、验证任务 '+summary.tasks+' 项，不计入当前任务。':'';
 renderTaskPlanReviews($('#taskPlanReviews'),b,{activate:async(plan,release)=>{
  if(release&&!await confirmTeamAction('允许调度这批定稿任务？如果调度器正在运行，符合依赖和人员条件的任务可以开始。'))return;
  void run(async()=>{await api(release?'releaseFinalizedTaskPlan':'stageFinalizedTaskPlan',{
   id:plan.requestId,requestRevision:plan.requestRevision,version:plan.version,...(release?{confirm:true}:{})
  });await refresh();});
 }});
 const pending=(b.productRequests??[]).filter(r=>['submitted','proposed','revision_requested','clarification_requested'].includes(r.state)).length;
 $('#taskIntakeStatus').textContent=pending?pending+' 条需求仍在 Leader 办公室等待方案或批准。需求确认后，Lead 才能发起分工讨论。':'在这里登记需求、审阅方案和跟进分工。';
 const intakeProject=$('#project').value.trim();
 if(formalIntakeProject!==intakeProject){formalIntakeProject=intakeProject;$('#taskFormalDraft').value=formalIntakeDrafts.get(intakeProject)??'';$('#taskFormalSaveStatus').textContent='';}
 const savedPending=formalIntakePending.get(intakeProject);
 if(savedPending&&(b.productRequests??[]).some(r=>r.id===savedPending.id&&r.body===savedPending.body)){
  formalIntakePending.delete(intakeProject);formalIntakeDrafts.delete(intakeProject);$('#taskFormalDraft').value='';$('#taskFormalSaveStatus').textContent='原需求已登记，尚未批准或派发。';
 }
 const registered=$('#taskRegisteredRequests');registered.replaceChildren(node('h3','已登记需求'));
 for(const r of b.productRequests??[]){
  const card=node('article',undefined,'team-task-card'),labels={submitted:'已保存 · 未确认派发',proposed:'待审批',approved:'已确认方案',revision_requested:'待修改',clarification_requested:'待补充'};
  card.append(node('strong',displayRequestTitle(r.body)),node('small',labels[r.state]??r.state));
  const body=node('details',undefined,'formal-proposal-details');
  body.append(node('summary','需求全文'),formalMarkdown(r.body));card.append(body);
  const source=formalProposalSource(r);if(source)card.append(source);
  appendOwnerProposalAction(card,b,r);
  if(r.proposal){
   const detail=node('details',undefined,'formal-proposal-details');detail.open=r.state==='proposed';
   detail.append(node('summary','Lead 方案'),formalMarkdown(r.proposal));card.append(detail);
   if(r.state==='proposed'){const link=node('a','前往待我处理');link.href='#approvals';card.append(link);}
  }
  if(r.state==='approved')renderLeadDraftAction(card,r,b,{api,run,refresh});
  registered.append(card);
 }
 if(!(b.productRequests??[]).length)registered.append(node('p','暂无已登记正式需求。'));


 renderTaskList(b);
}
function selectTaskList(state){
 showTaskTab('execution');
 $('#taskSearch').value='';$('#taskState').value=state;
 if(board)renderTaskList(board);
}
$('#overviewAllTasks').onclick=()=>selectTaskList('');
$('#overviewCompletedTasks').onclick=()=>selectTaskList('completed');
function renderTaskList(b){
 const metrics=$('#taskMetrics'),root=$('#tasks');
 const expanded=new Set([...root.querySelectorAll('details[open]')].map(card=>card.dataset.taskId));
 metrics.replaceChildren();root.replaceChildren();
 const query=$('#taskSearch').value.trim().toLowerCase(),state=$('#taskState').value;
 const filterIcons={'':['tasks','accent'],held:['clock','neutral'],ready:['tasks','info'],assigned:['people','info'],running:['active','success'],review:['review','warning'],completed:['completed','accent'],blocked:['alert','danger'],cancelled:['close','neutral']};
 const taskStatus=t=>t.executionHold===true&&['ready','assigned'].includes(t.state)?'held':t.state;
 const ownerOf=t=>b.members.find(m=>m.id===(t.memberId??t.hierarchicalPlan?.memberId)||m.task_id===t.id);
 for(const option of $('#taskState').options){
  const key=option.value,count=b.tasks.filter(t=>!key||taskStatus(t)===key).length,label=taskLabels[key]??'全部';
  option.textContent=label+' ('+count+')';
  if(!count&&key&&key!==state)continue;
  const chip=node('button',undefined,'task-filter-chip');chip.type='button';chip.setAttribute('aria-pressed',String(state===key));
  const caption=node('span',undefined,'task-filter-caption');
  caption.append(moduleIcon(...filterIcons[key]),node('span',label));
  chip.append(caption,node('strong',String(count)));
  chip.onclick=()=>{
   $('#taskState').value=key;renderTaskList(b);
   metrics.querySelector('[aria-pressed="true"]')?.focus();
  };metrics.append(chip);
 }
 const filtered=b.tasks.filter(t=>(!state||taskStatus(t)===state)&&(!query||[t.title,ownerOf(t)?.name].join(' ').toLowerCase().includes(query))).sort((a,b)=>b.priority-a.priority||b.createdAt-a.createdAt);
 $('#taskResultCount').textContent='显示 '+filtered.length+' / '+b.tasks.length+' 项';
 for(const t of filtered){
  const card=node('details',undefined,'team-task-card'),head=node('summary'),owner=ownerOf(t);
  card.dataset.taskId=t.id;card.open=expanded.has(String(t.id));
  const heading=node('div',undefined,'task-row-title');heading.append(node('strong',t.title),node('small',owner?.name??'未分配'));
  head.append(heading,node('span',taskLabels[taskStatus(t)]??taskStatus(t),'pill'));card.append(head);
  const line=node('div',undefined,'team-task-owner');if(owner)line.append(employeeAvatar(owner.role),node('span',owner.name));else line.append(node('small','暂无当前负责人'));
  if(t.hierarchicalPlan?.path?.length)card.append(node('small',t.hierarchicalPlan.path.map(p=>p.title).join(' / ')));
  card.append(line,node('p','需求：'+(t.requirements??'暂无')),node('p','验收标准：'+(Array.isArray(t.acceptance)?t.acceptance.join('；'):'暂无')),node('p','依赖任务：'+((t.dependencies??[]).map(id=>{const d=b.tasks.find(x=>x.id===id);return d?d.title+'（'+(taskLabels[d.state]??d.state)+'）':id;}).join('；')||'无')),node('small','优先级 '+(t.priority??0)+' · 版本 '+t.revision+' · '+new Date(t.updatedAt??t.createdAt).toLocaleString()));if(t.evidenceId)card.append(node('p','验收凭证：'+t.evidenceId));root.append(card);
 }
 if(!root.childElementCount){const empty=node('div',undefined,'task-empty');empty.append(node('p',b.tasks.length?'没有符合筛选条件的任务':'暂无执行任务。'));
  const btn=node('button',b.tasks.length?'清除筛选':'前往需求与计划');btn.type='button';btn.onclick=()=>{if(b.tasks.length){$('#taskSearch').value='';$('#taskState').value='';renderTaskList(b);}else showTaskTab('planning');};empty.append(btn);root.append(empty);}
}
const refreshProviderSettings=bindProviderSettings({root:document.querySelector('[data-panel="providers"]'),load:()=>api('providerConnectionStatus'),onSignal:value=>serviceHealth?.acceptDetails(value),rename:(nodeId,label)=>api('renamePilotProviderNode',{nodeId,label})});
let documentsCycle=0;
const closeProjectDocument=()=>{const dialog=$('#projectDocumentDialog');if(dialog.open)dialog.close();};
$('#closeProjectDocument').onclick=closeProjectDocument;
function renderKnowledge(b){
 if(view()==='knowledge'&&b===board)void loadProjectDocuments();
}
async function loadProjectDocuments(){
 const project=boardProject;
 if(!project||picker.value!==project||view()!=='knowledge')return;
 const cycle=++documentsCycle,root=$('#knowledgeCards'),status=$('#knowledgeStatus');
 const current=()=>cycle===documentsCycle&&boardProject===project&&picker.value===project&&view()==='knowledge';
 root.replaceChildren();status.hidden=false;status.textContent='正在读取本项目的文档…';
 try{
  const result=await api('listProjectDocuments');
  if(!current())return;
  const labels={no_checkout:'这个项目还没有关联可读取的 Git 工作目录。',checkout_unavailable:'已配置的 Git 工作目录目前无法核对。',no_commit:'工作目录还没有 Git 提交。',no_documents:'当前提交没有 README.md 或 docs 下的 Markdown 文档。'};
  status.textContent=result.state==='ready'?'提交 '+result.commit.slice(0,8)+(result.truncated?' · 仅显示前 100 项':''):labels[result.state]??'没有可用的项目文档。';
  for(const doc of result.documents??[]){
   const row=node('article',undefined,'project-document-row'),label=node('strong',doc.path);
   const button=node('button',doc.previewable?'查看':'超出预览大小');button.type='button';button.disabled=!doc.previewable;
   button.onclick=async()=>{
    if(!current())return;
    const dialog=$('#projectDocumentDialog'),title=$('#projectDocumentTitle'),source=$('#projectDocumentSource'),body=$('#projectDocumentText');
    title.textContent=doc.path;source.textContent='Git · '+result.commit.slice(0,8);body.textContent='正在读取…';
    if(!dialog.open)dialog.showModal();
    try{
     const receipt=await api('readProjectDocument',{path:doc.path,expectedCommit:result.commit});
     if(current()&&dialog.open&&title.textContent===doc.path){
      body.textContent=receipt.content;
      if(receipt.redacted)source.textContent+=' · 已遮盖敏感信息';
     }
    }catch(e){
     if(current()&&dialog.open&&title.textContent===doc.path)body.textContent=e.message==='project_documents_scope_changed'?'项目提交已变更，请关闭并刷新列表。':'暂时不能预览这份文档。';
    }
   };
   row.append(label,node('small',Math.ceil(doc.sizeBytes/1024)+' KB'),button);root.append(row);
  }
 }catch{if(current())status.textContent='无法读取这个项目的文档，请刷新项目再试。';}
 if(!current())return;
 const records=(board.productRequests??[]).filter(r=>r.proposal);
 if(records.length){
  const heading=node('h3','项目方案记录');root.append(heading);
  for(const record of records.slice(0,12)){
   const row=node('article',undefined,'project-document-row');
   row.append(node('strong',displayRequestTitle(record.body)),node('small','正式需求 · 不是 Git 文档'));
   const button=node('button','查看记录');button.type='button';
   button.onclick=()=>{if(current())approvalCard(record,'proposal',board).onclick();};
   row.append(button);root.append(row);
  }
 }
}
function renderOrganization(b){
 const root=$('#organization');root.replaceChildren();
 const members=(b.members??[]).filter(m=>m.state!=='retired'),edges=b.organization??[],byId=new Map(members.map(m=>[m.id,m]));
 const owner=node('div',undefined,'org-owner');owner.append(node('strong','项目负责人'),node('small','需求方向与最终决策'));root.append(owner);
 if(!members.length){root.append(node('p','还没有员工。招聘后，这里会显示汇报关系。','org-empty muted'));return;}
 const parent=new Map();
 for(const m of members){
  const e=edges.find(e=>e.subordinate===m.id&&e.kind==='reporting'&&e.scope==='project'&&byId.has(e.superior));
  if(e)parent.set(m.id,e.superior);
 }
 const rendered=new Set();
 function branch(m){
  rendered.add(m.id);
  const group=node('div',undefined,'org-branch'),card=node('article',undefined,'org-card'),head=node('div',undefined,'org-head');
  const identity=node('div',undefined,'org-identity');
  const role=b.roles?.find(r=>r.role===m.role)?.label;
  identity.append(node('strong',m.name),node('small',role&&role!==m.role?role:memberRole(m.role)));
  head.append(employeeAvatar(m.role),identity);card.append(head);
  const direct=parent.get(m.id);
  for(const [label,names] of [['汇报给',[direct?byId.get(direct).name:'项目负责人']],['同时汇报',edges.filter(e=>e.subordinate===m.id&&!(e.kind==='reporting'&&e.scope==='project')).map(e=>byId.get(e.superior)?.name).filter(Boolean)]]){
   if(!names.length)continue;const line=node('div',undefined,'org-relation');line.append(node('small',label),node('span',names.join('、')));card.append(line);
  }
  const edit=node('button','调整直属上级');
  edit.onclick=()=>{
   const dialog=node('dialog'),select=node('select'),save=node('button','确认修改'),cancel=node('button','取消');
   const ownerOption=node('option','项目负责人');ownerOption.value='';select.append(ownerOption);
   for(const other of members.filter(x=>x.id!==m.id)){const option=node('option',other.name+' · '+other.role);option.value=other.id;select.append(option);}
   select.value=direct??'';
   const project=boardProject;
   save.onclick=()=>run(async()=>{if(boardProject!==project||$('#project').value.trim()!==project)throw Error('项目已改变');await api('setDirectSuperior',{subordinate:m.id,superior:select.value||null});dialog.close();await refresh();});
   cancel.onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});
   dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
   dialog.append(node('h2','调整 '+m.name+' 的直属上级'),select,save,cancel);document.body.append(dialog);dialog.showModal();
  };
  if(b.operatorControls?.setDirectSuperior===true&&!document.body.classList.contains('lab-preview')){edit.className='org-edit';card.append(edit);}
  group.append(card);
  const children=members.filter(x=>parent.get(x.id)===m.id&&!rendered.has(x.id));
  if(children.length){const grid=node('div',undefined,'org-grid org-children');for(const child of children)if(!rendered.has(child.id))grid.append(branch(child));group.append(grid);}
  return group;
 }
 const grid=node('div',undefined,'org-grid org-children');
 for(const m of [...members].sort((a,b)=>Number(b.role==='lead')-Number(a.role==='lead')))if(!parent.has(m.id)&&!rendered.has(m.id))grid.append(branch(m));
 for(const m of members)if(!rendered.has(m.id))grid.append(branch(m));
 root.append(grid);
 if(!members.some(m=>m.role==='lead'))root.append(node('p','尚未招聘 Leader'));
}
const enrollmentReceiptPoll=createEnrollmentReceiptPolling({api,getBoard:()=>board,
  getProject:()=>boardProject===$('#project').value?boardProject:null,
  isActive:()=>!busy&&view()==='people'&&!document.hidden&&!document.querySelector('dialog[open]:not(#employeeDetail)'),
  refresh,onPending:(kind,item,checkedAt)=>{
   if(view()==='people'&&item?.memberId&&boardProject)setEnrollmentFeedback(boardProject,{id:item.memberId,generation:item.generation},{state:kind,checkedAt});
  }});
 document.addEventListener('visibilitychange',()=>enrollmentReceiptPoll.sync());
 document.addEventListener('close',()=>queueMicrotask(()=>enrollmentReceiptPoll.sync()),true);
 const executionWatchDisplay=bindExecutionWatchDisplay({controls:$('#openclawExecutionWatch'),read:()=>api('openclawExecutionStatus'),selection:()=>boardProject===$('#project').value?boardProject:null,isActive:()=>view()==='tasks'});
const behaviorUI=createBehaviorView({api,getBoard:()=>board,isActive:()=>view()==='behavior'&&!!boardProject&&boardProject===picker.value});
const officeRoot=$('#projectOfficeMode');
const officeAssistant=bindOfficeAssistant({request:teamSession,dialog:$('#officeAssistantDialog'),onChange:()=>officeMode.refresh(),onWorkbench:()=>{location.hash='secretary';}});
const officeStereo=bindOfficeStereo({dialog:$('#officeStereoDialog'),trigger:$('#officeStereoButton')});
 const officeWorkspace=bindOfficeWorkspace({root:officeRoot,onClose:()=>{
  rememberChatDraft();chatInput.stop();chatCycle++;clearTimeout(chatTimer);
 }});
 function workChatVisible(){return view()==='work-chat'||view()==='office'&&officeWorkspace.isChatOpen();}
 let officeStatus=[];
 const officeServiceDialog=bindServiceHealthDialog({dialog:$('#serviceHealthDialog'),list:$('#serviceHealthDialogList'),stamp:$('#serviceHealthDialogChecked'),service:serviceHealth,icon:navIcon});
 $('#officeHealthKeyboard').onclick=()=>officeServiceDialog.open();
 const officeMode=bindOfficeMode({root:officeRoot,assistant:officeAssistant,onStereo:officeStereo.open,onHealth:officeServiceDialog.open,getHealth:()=>officeStatus,
  musicPlaying:()=>{const a=$('#officeStereoDialog audio');return !!a&&!a.paused&&!a.ended&&a.currentTime>0;},
  getState:()=>boardProject===$('#project').value?{projectKey:boardProject,board}:null,
  openMember:id=>{
   if(view()!=='office'||boardProject!==$('#project').value||!board?.members.some(m=>m.id===id))return;
   if($('#officeDirectoryDialog').open)$('#officeDirectoryDialog').close();
   const openingOfficeChat=!officeWorkspace.isChatOpen();officeWorkspace.openChat();
   if(chatSending&&chatMember!==id){$('#workChatStatus').textContent='正在处理上一位员工的消息，请等待回执后切换。';return;}
   chooseWorkMember(id);
   if(openingOfficeChat)requestAnimationFrame(()=>{const pin=chatViewportPins.get(workScroll);if(pin)pin.pinned=true;pinVisibleChat(workScroll);});
  }});
 serviceHealth?.subscribe(rows=>{officeStatus=officeHealthRows(rows);officeMode.refresh();});
 const officeApproval=$('#officeApprovalDialog');
 $('#officeApprovalButton').onclick=()=>officeApproval.showModal();
 const officeTaskDialog=bindOfficeTaskDialog({dialog:$('#officeTaskDialog'),getBoard:()=>boardProject===picker.value?board:null,node,taskStateLabel:s=>taskLabels[s]});
 $('#officeTasksButton').onclick=()=>officeTaskDialog.open();

function showChatRecovery(root,b){
 renderChatRecoveryCards(root,b,{api,project:boardProject,isCurrent:p=>p===boardProject&&p===$('#project').value,refresh});
}
function renderOverview(b){
 showChatRecovery($('#overviewChatRecovery'),b);
 const root=$('#overviewMetrics');root.replaceChildren();
 for(const [label,n,icon,tone,target,state] of [
  ['项目员工',b.members.length,'people','info','people',''],
  ['工作中员工',b.members.filter(m=>m.state==='working').length,'active','success','people','working'],
  ['待验收任务',b.tasks.filter(t=>t.state==='review').length,'review','warning','tasks','review'],
  ['已完成任务',b.tasks.filter(t=>t.state==='completed').length,'completed','accent','tasks','completed']
 ]){
  const card=node('button',undefined,'team-metric');
  card.type='button';card.title='查看'+label;card.setAttribute('aria-label','查看'+label+'（'+n+'）');
  card.onclick=()=>{
   if(board!==b||boardProject!==picker.value)return;
   if(target==='people'){
    showTeamDirectory(true);$('#memberSearch').value='';$('#memberState').value=state;filterMembers();
   }else{
    selectTaskList(state);
   }
   location.hash=target;
  };
  card.append(node('small',label),node('strong',String(n)),moduleIcon(icon,tone));root.append(card);
 }
 const name=id=>b.members.find(m=>m.id===id)?.name??'未分配';
 const title=t=>t.title+' · '+name(t.memberId??b.members.find(m=>m.task_id===t.id)?.id)+' · '+(taskLabels[t.state]??t.state);
 const active=b.tasks.filter(t=>t.executionHold!==true&&['ready','assigned','running','review'].includes(t.state)).slice(0,5);
 const activeIds=new Set(active.map(t=>t.id));
 const otherWorkers=b.members.filter(m=>m.state==='working'&&!activeIds.has(m.task_id)&&!active.some(t=>t.memberId===m.id)).slice(0,5);
 render('#overviewPeople',otherWorkers,m=>m.name+' · 工作中');
 $('#overviewPeople').hidden=!otherWorkers.length;
 render('#overviewActive',active,title);
 $('#overviewActive').hidden=!active.length&&otherWorkers.length>0;
 if(!active.length&&!otherWorkers.length)$('#overviewActive').textContent='暂无进行中的任务';
 const completed=b.tasks.filter(t=>t.state==='completed').sort((a,b)=>(b.updated_at??0)-(a.updated_at??0)).slice(0,4);
 render('#overviewDone',completed,title);
 if(!completed.length)$('#overviewDone').textContent='暂无已完成任务';
 renderAutonomousDelivery($('#overviewDelivery'),b.autonomousDelivery,{approve:scope=>{
  void run(async()=>{await api('beginAutonomousDelivery',scope);await refresh();});
 }});
 renderProjectPhaseDigest($('#overviewPlanProgress'),b);
 renderTeamActivity(b);
 officeMode.refresh();
 behaviorUI.renderRecent(b.recentBehavior);
 if(view()==='behavior')void behaviorUI.load();
 const attention=[...b.tasks.filter(t=>t.state==='blocked').map(t=>'任务阻塞：'+t.title),...(b.recoveryRequired??[]).map(d=>'执行待核对：'+d.taskId),...(b.staffingRequests??[]).filter(r=>r.state==='pending').map(r=>'待审批招聘：'+r.role+' ×'+r.count)];
 render('#overviewAttention',attention,s=>s);
}
$('#submitProductRequest').onclick=()=>run(async()=>{
 const body=$('#leaderDraft').value.trim();if(!body)throw Error('请输入产品需求');
 const saved=await api('submitProductRequest',{body});$('#leaderDraft').value='';await refresh();
 if(saved?.id)$('#status').textContent='';
});
let observedProposalContext=null;
$('#closeObservedProposal').onclick=()=>$('#observedProposalDialog').close();
$('#confirmObservedProposal').onclick=()=>run(async()=>{
 const ctx=observedProposalContext,path=$('#observedProposalDocument').value,replyDigest=$('#observedProposalDigest').value.trim();
 if(!ctx||ctx.project!==boardProject||ctx.project!==picker.value||!path||!(/^[a-f0-9]{64}$/.test(replyDigest)))throw Error('请核对原始回复证据');
 if(!await confirmTeamAction('仅人工核对这一条原网页回复，保留未核验模型的来源，并登记为待审批方案。不会重发或派工。确认？'))return;
 await api('reviewOwnerLeadProposal',{id:ctx.id,expectedRevision:ctx.revision,operationId:ctx.operationId,replyDigest,documentPath:path,documentCommit:ctx.commit,confirm:true});$('#observedProposalDialog').close();await refresh();
});
function appendOwnerProposalAction(root,b,r,cssClass){
 if(!b.ownerLeadProposalEnabled)return;
 const pending=b.ownerLeadPending?.find(x=>x.id===r.id&&x.revision===r.revision);
 if(!pending)return;
 if(pending.state==='blocked'){root.append(node('small','Lead 尚有未结案的原始响应，先核对原回执，不能重复发送。','muted'));return;}
 const send=['ready','reserved','not_submitted'].includes(pending.state),check=!!pending.operationId&&['running','uncertain'].includes(pending.state);
 if(!send&&!check){root.append(node('small',pending.state==='retry_limit'?'已达到明确未提交重试次数，请检查浏览器后重新评估需求。':'响应状态待核对，不会再次发送。','muted'));return;}
 const scopedProject=boardProject,button=node('button',check?'核对 Lead 回执':pending.state==='not_submitted'?'已确认未发送 · 重试 Lead':'送给 Lead',cssClass);
 button.type='button';button.onclick=()=>run(async()=>{
  if(!scopedProject||boardProject!==scopedProject||$('#project').value!==scopedProject)throw Error('项目已切换，请重新选择需求');
  await api(check?'reconcileOwnerLeadProposal':'sendOwnerLeadProposal',{id:r.id,expectedRevision:r.revision,...(check?{operationId:pending.operationId}:{})});await refresh();
 });root.append(button);
 if(check){const manual=node('button','人工核对原网页回复',cssClass);manual.type='button';manual.onclick=()=>run(async()=>{
  if(boardProject!==scopedProject||picker.value!==scopedProject)throw Error('项目已切换，请重新选择需求');
  const list=await api('listProjectDocuments'),select=$('#observedProposalDocument');select.replaceChildren();
  for(const d of list.documents??[]){if(!d.path.startsWith('docs/')||!d.previewable)continue;const option=node('option',d.path);option.value=d.path;select.append(option);}
  if(!list.commit||!select.options.length)throw Error('请先归档原网页观察稿到 docs 并提交 Git');
  observedProposalContext={project:scopedProject,id:r.id,revision:r.revision,operationId:pending.operationId,commit:list.commit};
  $('#observedProposalCommit').textContent='Git '+list.commit;$('#observedProposalDigest').value='';$('#observedProposalDialog').showModal();
 });root.append(manual);}
}
function renderProductRequests(b,root=$('#productRequests')){
 root.replaceChildren();
 const closeDetails=()=>{if(root===$('#approvalBody')&&$('#approvalDetails').open)$('#approvalDetails').close();};
 const q=b.leaderQueue;
 if(root===$('#productRequests')&&q?.pending?.length){const labels={waiting_binding:'等待 Lead 绑定',waiting_employee:'等待 Lead 空闲',ready_for_delivery:'等待投递（尚未发送）'};root.append(node('p',(labels[q.state]??'Lead 处理队列')+' · '+q.pending.length+' 项','muted'));}
 const labels={submitted:b.leaderDeliveryEnabled?'待 Leader 处理':'已保存 · 未投递',proposed:'待审批',approved:b.manualLeadReview?'已确认方案 · 待评估人手':'已批准',revision_requested:'待修改',clarification_requested:'等待你补充'};
 const requests=b.productRequests??[];
 const ownerIds=new Set(listOwnerActions(b,memberRole).filter(x=>x.kind==='proposal').map(x=>x.row.id));
 const ordered=[...requests.filter(r=>ownerIds.has(r.id)),...requests.filter(r=>!ownerIds.has(r.id))];
 for(const r of ordered){
  const card=node('article',undefined,'team-task-card');card.append(node('small',new Date(r.created_at).toLocaleString()+' · '+labels[r.state]),formalMarkdown(r.body));
  const source=formalProposalSource(r);if(source)card.append(source);
  const pending=q?.pending.find(x=>x.id===r.id&&x.revision===r.revision);
  if(pending){const labels={pending:'待投递',reserved:'已预约响应通道',running:'正在处理，等待完成确认',uncertain:'投递结果不确定，禁止自动重发',settled:'响应已结束，尚未提交方案',cancelled:'发送前取消，待恢复'};card.append(node('small',labels[pending.deliveryState]??'未知状态'));if(pending.executionId)card.append(node('small','执行记录：'+pending.executionId));}
  if(b.ownerLeadProposalEnabled){
   appendOwnerProposalAction(card,b,r);
   if(!b.manualLeadReview)for(const d of r.dialogue??[])card.append(node('strong',d.kind==='question'?'Lead 追问':'你的补充'),formalMarkdown(d.body));
   if(!b.manualLeadReview&&r.state==='clarification_requested'){
    const input=node('textarea'),response=node('button','保存补充');
    input.maxLength=4000;input.setAttribute('aria-label','回答 Lead 追问');
    response.onclick=()=>run(async()=>{
     const body=input.value.trim();if(!body)throw Error('请先补充内容');
     await api('answerOwnerLeadClarification',{id:r.id,expectedRevision:r.revision,body});await refresh();
    });
    card.append(input,response);
   }
  }
  if(b.manualLeadReview){
   for(const d of r.dialogue??[])card.append(node('strong',d.kind==='question'?'Leader 追问':'你的补充'),formalMarkdown(d.body));
   if(r.state==='clarification_requested'){
    const input=node('textarea');input.maxLength=4000;input.setAttribute('aria-label','回答 Leader 的追问');
    const reply=node('button','保存补充');reply.onclick=()=>run(async()=>{
     const body=input.value.trim();if(!body)throw Error('请先补充内容');
     await api('labLeadAnswer',{id:r.id,expectedRevision:r.revision,body});closeDetails();await refresh();
    });card.append(input,reply);
   }
   if(r.leadReview){
    const state=r.leadReview.state;
    const label={ready:'送给 Leader',running:'等待 Leader 回复',needs_review:'结果待核对，不要重发',preflight_failed:'发送前检查失败，见终端；重试检查'}[state]??'状态未知';
    const deliver=node('button',label);
    deliver.disabled=!['ready','preflight_failed'].includes(state);
    deliver.onclick=()=>run(async()=>{await api('labLeadSend',{id:r.id,expectedRevision:r.revision});if(imEnabled())$('#approvalDetails').close();await refresh();});
    card.append(deliver);
   }
  }
  if(r.staffing){
   const labels={lead:'负责人',developer:'开发',qa:'QA',devops:'运维'};
   const st=r.staffing;
   card.append(node('h3','交付人手盘点'),node('p','以下名单来自真实绑定。候选不是派单。'));
   const staff=node('ul');
   for(const v of st.coverage)staff.append(node('li',(labels[v.role]??v.role)+'：需要 '+(v.count??v.required)+'，可安排 '+v.available+
    (v.absent?' · 缺 '+v.absent+' 人':'')+(v.unavailable?' · 有 '+v.unavailable+' 人未绑定或不空闲':'')+
    (v.candidates.length?' · '+v.candidates.map(x=>x.name).join('、'):'')));
   card.append(staff);
   for(const gap of st.coverage.filter(g=>g.absent>0)){
    const req=(b.staffingRequests??[]).find(x=>x.request_key==='im-'+r.id+'-'+r.revision+'-'+gap.role);
    if(req){card.append(node('small',labels[gap.role]+'招聘审批：'+({pending:'待审批',approved:'已批准名额，未入职',rejected:'已拒绝'})[req.state]));continue;}
    const recruit=node('button','提交'+(labels[gap.role]??gap.role)+'招聘审批（'+gap.absent+' 名）');
    recruit.onclick=()=>run(async()=>{await api('labImRecruit',{id:r.id,expectedRevision:r.revision,role:gap.role});$('#approvalDetails').close();await refresh();});
    card.append(recruit);
   }
   if(st.leaderReport)card.append(node('strong','Leader 人手评估'),node('p',st.leaderReport));
   else{
    const state=st.reviewStatus?.state;
    const assess=node('button',({ready:'请 Leader 评估分工',running:'等待 Leader 评估',needs_review:'评估结果待核对，不要重发',
     preflight_failed:'检查失败，见终端；重试检查'})[state]??'尚未就绪');
    assess.disabled=!['ready','preflight_failed'].includes(state);
    assess.onclick=()=>run(async()=>{await api('labAssessStaffing',{id:r.id,expectedRevision:r.revision});if(imEnabled())$('#approvalDetails').close();await refresh();});card.append(assess);
   }
   if(st.coverage.length)card.append(node('p',st.coverage.every(x=>!x.absent&&!x.unavailable)?'岗位可覆盖；仍未派单。':'缺岗或不可用的步骤仍阻塞；未创建执行任务。'));
  }
  if(r.proposal)card.append(node('strong','Leader 方案'),formalMarkdown(r.proposal));
  const progress=b.productProgress?.find(p=>p.requestId===r.id&&p.revision===r.revision);
  if(progress&&r.state==='approved'){const labels={execution_on_hold:'已生成任务，等待开工',awaiting_dispatch:'已开放调度，等待首项任务开始',no_task_plan:'无可执行任务',activation_pending:'等待任务创建',tasks_completed:'关联任务已完成（不代表已部署）',attention_required:'需要处理阻塞或取消任务',in_progress:'执行中'};card.append(node('strong',labels[progress.state]??progress.state),node('p','完成 '+progress.counts.completed+' / '+progress.planned+' · 审查 '+progress.counts.review+' · 阻塞 '+progress.counts.blocked));for(const t of progress.tasks)card.append(node('small',t.title+' · '+t.state+(t.evidenceId?' · 验收证据 '+t.evidenceId:'')));}
  renderLeadDraftAction(card,r,b,{api,run,refresh});
  const report=b.productReports?.find(x=>x.request_id===r.id&&x.approved_revision===r.revision);
  if(report){const labels={submitted:'待最终验收',accepted:'已验收',revision_requested:'要求补充报告'};card.append(node('strong','交付报告 · '+labels[report.state]),node('p',report.summary));if(report.state==='submitted')for(const [label,approve] of [['确认验收',true],['要求补充报告',false]]){const btn=node('button',label);btn.onclick=()=>run(async()=>{await api('decideProductReport',{id:r.id,expectedRevision:report.revision,approve});closeDetails();await refresh();});card.append(btn);}}
  if(r.task_plan){
   const plans=JSON.parse(r.task_plan);
   const list=node('ol');for(const p of plans)list.append(node('li',p.title+' · '+(p.requiredRole??'developer')));card.append(node('strong','任务计划'),list);
   if(r.state==='approved'){
    const created=b.tasks.filter(t=>t.productRequestId===r.id&&t.approvedRevision===r.revision);
    card.append(node('small','已创建 '+created.length+' / '+plans.length+' 项任务'));
    if(created.length!==plans.length){const retry=node('button','恢复任务创建');retry.onclick=()=>run(async()=>{await api('activateProductRequest',{id:r.id,expectedRevision:r.revision});await refresh();});card.append(retry);}
   }
  }
  if(r.state==='proposed'){
   const actions=node('div',undefined,'approval-decisions');
   for(const [label,approve] of [['退回修改',false],[b.manualLeadReview?'确认方案（暂不派单）':'批准方案',true]]){
    const btn=node('button',label,approve?'primary':undefined);btn.type='button';
    btn.onclick=()=>run(async()=>{await api('decideProductRequest',{id:r.id,expectedRevision:r.revision,approve});closeDetails();await refresh();});actions.append(btn);
   }
   card.append(actions);
  }
  if(root===$('#productRequests')&&r.state==='approved'&&!ownerIds.has(r.id)&&!r.task_plan){
   const history=node('details',undefined,'leader-request-history');
   history.append(node('summary',displayRequestTitle(r.body)+' · 已确认'),card);
   root.append(history);
  }else root.append(card);
 }
 if(!(b.productRequests??[]).length)root.append(node('p','暂无产品需求'));
}
function renderLeader(b){
 $('#requestDeliveryStatus').textContent=b.manualLeadReview?'保存后在需求卡上点「送给 Leader」。等他回来后点刷新，查看追问或方案。':b.leaderDeliveryEnabled?
  '提交后进入需求队列；负责人确认前不算送达。':
  '可保存正式需求。负责人自动投递未接通，提交不等于已发到 Chat。';
 const button=$('#submitProductRequest');
 button.textContent=b.leaderDeliveryEnabled?'提交需求':'保存正式需求';

 renderProductRequests(b);
 renderLeadEnrollmentInbox(b);
 const root=$('#leaderIdentity'),lead=b.members.find(m=>m.role==='lead');root.replaceChildren(employeeAvatar('lead'),node('strong',lead?.name??'尚未招聘 Leader'),node('small',lead?(memberState[lead.state]??lead.state):'请先组建项目团队'));
}
let chatMember=null,chatTimer,chatCycle=0,chatSending=false,chatSignature='',chatRosterSignature='',pendingDraft=null;
const chatLayout=$('[data-panel="work-chat"]');
const chatViewportPins=new WeakMap();
function pinVisibleChat(scroller){
 if(!scroller)return;const state=chatViewportPins.get(scroller);if(!state)return;
 if(scroller.clientHeight>0&&state.pinned)scroller.scrollTop=scroller.scrollHeight;
}
function trackChatViewport(scroller){
 const state={height:scroller.clientHeight,pinned:true};chatViewportPins.set(scroller,state);
 scroller.addEventListener('scroll',()=>{if(scroller.clientHeight>0&&scroller.clientHeight===state.height)state.pinned=scroller.scrollHeight-scroller.scrollTop-scroller.clientHeight<64;},{passive:true});
 if(window.ResizeObserver){new ResizeObserver(()=>{const h=scroller.clientHeight;if(!h||h===state.height)return;state.height=h;pinVisibleChat(scroller);}).observe(scroller);}
}
const setMobileChatThread=show=>{const opening=show&&chatLayout.dataset.thread!=='true';chatLayout.dataset.thread=String(show);if(opening)requestAnimationFrame(()=>{const active=$('#workDirectThread:not([hidden]) #workChatScroll')||$('#planRoomThread:not([hidden]) .im-scroll');if(active){const pin=chatViewportPins.get(active);if(pin)pin.pinned=true;active.scrollTop=active.scrollHeight;}});};
const chatSearch=$('#workChatSearch');
function filterWorkContacts(){
 const query=chatSearch.value.trim().toLocaleLowerCase();
 let matches=0;
 for(const list of [$('#workChatPeople'),$('#planRoomContacts')]){
  const buttons=[...list.querySelectorAll('button')];
  const heading=list.id==='workChatPeople'?$('#directContactHeading'):list.querySelector('h3');
  const visible=buttons.filter(button=>{
   button.hidden=!((button.title+' '+button.textContent).toLocaleLowerCase().includes(query));
   return !button.hidden;
  }).length;
  if(heading)heading.hidden=!visible;
  matches+=visible;
 }
 $('#chatSearchEmpty').hidden=!query||matches>0;
}
chatSearch.addEventListener('input',filterWorkContacts);
for(const id of ['#workChatBack','#planRoomBack'])$(id).onclick=()=>{setMobileChatThread(false);chatSearch.focus();};
const workEnabled=()=>document.body.classList.contains('lab-work-chat');
const imEnabled=()=>document.body.classList.contains('lab-unified-im');
const formalChatAvailable=()=>!workEnabled()&&!!boardProject&&boardProject===$('#project').value;
const chatLayoutAvailable=()=>workEnabled()||formalChatAvailable();
const leadShortcutAvailable=()=>imEnabled()||(formalChatAvailable()&&formalChatRoster(board).some(m=>m.role==='lead'));

const approvalLabel=s=>({submitted:'待送给 Leader',revision_requested:'待修改',clarification_requested:'等你补充',proposed:'待审批',approved:'已确认',pending:'待审批',rejected:'已拒绝'})[s]??s;
function approvalCard(row,kind,source,{entry='待我处理'}={}){
 const button=node('button',undefined,'im-approval-card');
 button.type='button';
 const title=kind==='hire'?'招聘审批 · '+memberRole(row.role):displayRequestTitle(row.body);
 button.append(node('strong',title),node('small',approvalLabel(row.state)),node('span','查看详情 →'));
 button.onclick=()=>{
  if(!boardProject||$('#project').value!==boardProject)return;
  $('#approvalTitle').textContent=title;
  const root=$('#approvalBody');root.replaceChildren();
  const context=$('#approvalSource');
  context.textContent=entry+' · '+approvalLabel(row.state)+(Number.isInteger(row.revision)?' · 版本 '+row.revision:'');
  if(entry==='待我处理'&&(imEnabled()||formalChatAvailable())&&board?.members.some(m=>m.role==='lead')){
   const link=node('a','打开 Leader 对话 →');link.href='#leader';
   link.onclick=()=>$('#approvalDetails').close();context.append('　',link);
  }
  if(kind==='proposal')renderProductRequests({...source,productRequests:[row]},root);
  else{
   root.append(node('p','申请 '+row.count+' 名 · '+memberRole(row.role)),node('p',row.reason));
   if(row.state==='pending')for(const [label,approve] of [['批准招聘名额',true],['拒绝申请',false]]){
    const decision=node('button',label);decision.onclick=()=>run(async()=>{
     await api('decideStaffing',{id:row.id,approve});$('#approvalDetails').close();await refresh();
    });root.append(decision);
   }else root.append(node('p',row.state==='approved'?'名额已批准；尚未创建员工或绑定 Chat。':'已拒绝'));
  }
  $('#approvalDetails').showModal();
 };
 return button;
}
function populateApprovals(b){
 const items=listOwnerActions(b,memberRole);
 const planning=listLeadPlanningNext(b);
 const open=({row,kind})=>{if(board===b&&boardProject===$('#project').value)approvalCard(row,kind,b).onclick();};
 const showAll=()=>{location.hash='approvals';};
 const lobbyInbox=$('#ownerInbox');
 lobbyInbox.hidden=true;
 const banner=$('#workbenchPending');banner.hidden=!items.length;
 $('#workbenchPendingText').textContent='有 '+items.length+' 项需要你决定';
 renderOwnerInbox($('#approvalPending'),items,{node,open,showAll,limit:items.length,icon:moduleIcon('approvals','warning')});
 renderOwnerInbox($('#officeApprovalPending'),items,{node,open:({row,kind})=>{
  if(board!==b||boardProject!==picker.value)return;
  officeApproval.close();approvalCard(row,kind,b,{entry:'办公室'}).onclick();
 },showAll,limit:items.length});
 const officeBadge=$('#officeApprovalCount');officeBadge.textContent=String(items.length);officeBadge.dataset.empty=String(!items.length);
 $('#officeApprovalButton').setAttribute('aria-label','待审批 '+items.length+' 项');
 const planningRoot=$('#leadPlanningNext');
 planningRoot.hidden=!planning.length;
 if(planning.length)renderOwnerInbox(planningRoot,planning,{node,open,limit:planning.length,title:'方案分工',icon:moduleIcon('organization','info')});
 const pending=new Set(items.map(({kind,row})=>kind+':'+row.id));
 const history=[...(b.productRequests??[]).filter(r=>['approved','revision_requested','rejected'].includes(r.state)).map(r=>[r,'proposal']),
  ...(b.staffingRequests??[]).filter(r=>r.state!=='pending').map(r=>[r,'hire'])];
 const officeHistory=$('#officeApprovalHistory');officeHistory.replaceChildren();
 for(const [r,kind] of history)if(!pending.has(kind+':'+r.id)){
  const card=approvalCard(r,kind,b,{entry:'办公室'}),open=card.onclick;
  card.onclick=()=>{if(board!==b||boardProject!==picker.value)return;officeApproval.close();open();};
  officeHistory.append(card);
 }
 if(!officeHistory.childElementCount)officeHistory.append(node('p','暂无审批记录。'));
 const root=$('#approvalHistory');root.replaceChildren();
 for(const [r,kind] of history)if(!pending.has(kind+':'+r.id))root.append(approvalCard(r,kind,b));
 if(!root.childElementCount)root.append(node('p','暂无历史记录。','owner-inbox-empty'));
}
$('#closeApproval').onclick=()=>$('#approvalDetails').close();
const workMessages=$('#workChatMessages'),workScroll=$('#workChatScroll');
trackChatViewport(workScroll);const planScroll=$('#planRoomThread .im-scroll');if(planScroll)trackChatViewport(planScroll);
const planRoomUI=createPlanRoomView({api,active:()=>workChatVisible()&&!!boardProject&&boardProject===picker.value,
 onContactsChange:filterWorkContacts,getBoard:()=>board,directEnabled:chatLayoutAvailable,roleLabel:memberRole,avatar:employeeAvatar});
const localChatDrafts=new Map(), ownerSendIntents=new Map();
function localChatKey(){
 const m=board?.members?.find(row=>row.id===chatMember);
 return boardProject&&m?JSON.stringify([boardProject,m.id,m.generation??0]):null;
}
const chatInput=bindWorkChatInput({$,draftKey:localChatKey,icon:navIcon,canDirectSend:()=>nativeAttachmentReady(board,directContact())&&!planRoomUI.selected(),onAttachmentChange:()=>{if(formalChatAvailable()&&!planRoomUI.selected())refreshFormalChat(false);}});
function rememberChatDraft(){
 const key=localChatKey(),value=$('#workChatDraft').value;
 if(!key)return;
 localChatDrafts.delete(key);if(value)localChatDrafts.set(key,value);
 if(localChatDrafts.size>80)localChatDrafts.delete(localChatDrafts.keys().next().value);
}
function restoreChatDraft(){$('#workChatDraft').value=localChatDrafts.get(localChatKey())??'';chatInput.refresh();}
function chooseWorkMember(id){
 planRoomUI.direct();setMobileChatThread(true);
 if(chatMember!==id){
  chatInput.stop();rememberChatDraft();chatMember=id;restoreChatDraft();chatSignature='';workMessages.replaceChildren();
  $('#workChatCards').replaceChildren();$('#workChatCards').dataset.key='';$('#workChatSend').disabled=true;
 }
 void refreshWorkChat();
}
async function refreshWorkChat(){
 clearTimeout(chatTimer);
 if(!workChatVisible()||!boardProject||boardProject!==picker.value)return;
 if(formalChatAvailable()){refreshFormalChat();return;}
 if(planRoomUI.selected()||!workEnabled())return;
 const cycle=++chatCycle;
 try{
  const state=await api('labWorkChatList',chatMember?{memberId:chatMember}:{});
  if(cycle!==chatCycle||!workChatVisible()||planRoomUI.selected()||boardProject!==picker.value)return;
  const contacts=orderWorkContacts(state.members);
  if((!chatMember||!contacts.some(m=>m.id===chatMember))&&contacts.length){chatMember=contacts[0].id;return void refreshWorkChat();}
  const selected=state.members.find(m=>m.id===chatMember);
  renderDirectEmployeeHeader(selected);
  const rosterSignature=JSON.stringify([chatMember,state.members]);
  if(rosterSignature!==chatRosterSignature){
  chatRosterSignature=rosterSignature;
  const list=$('#workChatPeople');list.replaceChildren();
  for(const m of contacts){
   const button=node('button',undefined,'im-contact employee-contact');
   const title=node('span',undefined,'employee-contact-identity');
   const member=board?.members?.find(row=>row.id===m.id)??m;
   title.append(node('strong',m.name,'employee-contact-name'),node('small',memberRole(m.role),'employee-contact-role'),createEmployeeStatusBadge(board,member));
   button.append(employeeAvatar(m.role),title);
   button.type='button';button.setAttribute('aria-pressed',String(m.id===chatMember));
   button.onclick=()=>chooseWorkMember(m.id);list.append(button);
  }
  filterWorkContacts();
  }
  const signature=JSON.stringify(state.messages);
  if(signature!==chatSignature){
   const scroll=workScroll.scrollTop;
   const follow=!chatSignature||workScroll.scrollHeight-workScroll.clientHeight-scroll<64;
   chatSignature=signature;workMessages.replaceChildren();
   for(const row of state.messages){
    const bubble=(who,body,kind,at)=>renderThreadMessage(workMessages,{who,body,kind,at,role:row.role},{node,renderBody:renderWorkChatMessageBody,avatar:employeeAvatar});
    bubble(row.from+' · 项目负责人',row.body,'owner',row.createdAt??row.created_at);
    if(row.reply)bubble(row.to+' · '+memberRole(row.role),row.reply,'employee',row.repliedAt??row.replyAt);
    else workMessages.append(node('small',({queued:state.busy?'等待投递':'投递未确认，请查终端，不要重发',sending:state.busy?'已开始投递，等待回复':'投递结果待核对，不要重发',not_sent:'未发送，请先检查终端',uncertain:'投递结果待核对，不要重发'})[row.state]??'等待状态确认'));
   }
   workScroll.scrollTop=follow?workScroll.scrollHeight:scroll;
  }
  const cards=$('#workChatCards');
  if(imEnabled()&&selected?.role==='lead'){
   const signature=JSON.stringify(state.approvals??{});
   if(cards.dataset.key!==signature){
    cards.dataset.key=signature;cards.replaceChildren();
    const sources={manualLeadReview:true,...(state.approvals??{})};
    for(const row of sources.productRequests??[])cards.append(approvalCard(row,'proposal',sources,{entry:'工作聊天 · Leader'}));
    for(const row of sources.staffingRequests??[])cards.append(approvalCard(row,'hire',sources,{entry:'工作聊天 · Leader'}));
   }
   const last=state.messages.filter(m=>m.state==='complete').at(-1);
   const old=cards.querySelector('[data-promotion]');if(old)old.remove();
   if(last&&!state.busy){
    const plan=node('button','请 Lead 将上条消息整理为方案');plan.dataset.promotion='true';
    plan.onclick=async()=>{plan.disabled=true;try{await api('labImPlan',{messageId:last.id});await refreshWorkChat();}
     catch(e){$('#workChatStatus').textContent=e.message;}};cards.prepend(plan);
   }
  }else{cards.replaceChildren();cards.dataset.key='';}
  $('#workChatSend').disabled=!selected||state.busy||chatSending||chatInput.hasLocalFiles();
  $('#workChatStatus').textContent=state.busy?'有一条消息正在处理…':'';
 }catch(e){if(cycle===chatCycle){$('#workChatSend').disabled=true;$('#workChatStatus').textContent='读取工作聊天失败：'+e.message;}}
 finally{if(cycle===chatCycle&&workChatVisible())chatTimer=setTimeout(refreshWorkChat,2200);}
}
let directChatState=null,directChatRead=false;
const directContact=()=>formalChatAvailable()&&board?.ownerWorkChatReady?.[chatMember]===true?
 formalChatRoster(board).find(m=>m.id===chatMember)??null:null;
const directKey=member=>boardProject+':'+member.id+':'+member.generation;
function renderOwnerDirectMessages(root,member,rows){
 const states={queued:'尚未确认投递',sending:'等待回复',uncertain:'投递结果待核对，不要重复发送',not_sent:'未发送，可重新选择发送'};
 for(const row of rows){
  renderThreadMessage(root,{who:'我 · 项目负责人',body:row.body,kind:'owner',at:row.submittedAt??row.createdAt,recorded:!row.submittedAt},{node,renderBody:renderWorkChatMessageBody,avatar:employeeAvatar});
  if(Array.isArray(row.attachments)&&row.attachments.length){
   const chip=node('div',undefined,'im-direct-receipt');
   for(const f of row.attachments)chip.append(node('small',f.name+' · '+Math.max(1,Math.ceil(f.size/1024))+' KB'));
   chip.append(node('small',row.attachmentsVerified===true?'附件已送达':'附件回执待核对'));
   root.lastElementChild?.querySelector('article')?.append(chip);
  }
  if(row.reply)renderThreadMessage(root,{who:member.name+' · '+memberRole(member.role),body:row.reply,kind:'employee',at:row.repliedAt,role:member.role,replySource:row.replySource,sourceUrl:member.chatBinding?.state==='bound'?member.chatBinding.url:null},{node,renderBody:renderWorkChatMessageBody,avatar:employeeAvatar});
  const actions=node('div',undefined,'im-direct-receipt');
  if(states[row.state])actions.append(node('small',states[row.state]));
  if(['queued','uncertain','sending'].includes(row.state)){
   const check=node('button','核对回执');
   check.type='button';check.onclick=async()=>{
    if(!directContact()||directKey(member)!==directKey(directContact()))return;
    check.disabled=true;
    try{await api('reconcileOwnerWorkChat',{memberId:member.id,expectedGeneration:member.generation,messageId:row.id});await syncOwnerChat();}
    catch(e){$('#workChatStatus').textContent='暂时无法核对：'+e.message;}
    finally{check.disabled=false;}
   };actions.append(check);
   if(row.state==='uncertain'){const recover=node('button','核对原网页');recover.type='button';recover.onclick=async()=>{if(!directContact()||directKey(member)!==directKey(directContact()))return;if(!await confirmTeamAction('只读取并核对原会话已完成的回复，不重发消息，也不把网页观察当成原生自动任务回执。',{title:'核对原网页',approveLabel:'确认核对'}))return;if(!directContact()||directKey(member)!==directKey(directContact()))return;recover.disabled=true;try{await api('reconcileOwnerWorkChat',{memberId:member.id,expectedGeneration:member.generation,messageId:row.id,observeCompleted:true});await syncOwnerChat();}catch(e){$('#workChatStatus').textContent='暂时无法核对：'+e.message;}finally{recover.disabled=false;}};actions.append(recover);const review=node('button','核对历史模型未验证回复');review.type='button';review.onclick=async()=>{if(!directContact()||directKey(member)!==directKey(directContact()))return;if(!await confirmTeamAction('仅核对该原请求已经实际完成的网页回复。历史模型保持未核实，不当成原生回执，不自动提案或重发；需要独立的单请求审阅授权。',{title:'人工观察回执审阅',approveLabel:'确认只核对原回复'}))return;if(!directContact()||directKey(member)!==directKey(directContact()))return;review.disabled=true;try{const r=await api('reconcileOwnerWorkChat',{memberId:member.id,expectedGeneration:member.generation,messageId:row.id,reviewUnverified:true});await syncOwnerChat();if(r?.state!=='complete')$('#workChatStatus').textContent='原网页证据或该请求专用审阅授权尚未满足，保留待核对。';}catch(e){$('#workChatStatus').textContent='暂时无法审阅：'+e.message;}finally{review.disabled=false;}};actions.append(review);}
  }else if(row.state==='complete'&&row.replySource?.adapter!=='chatdock-observed'&&!row.attachments?.length&&member.role==='lead'&&board.ownerLeadProposalEnabled){
   const promote=node('button','登记为需求');
   promote.type='button';promote.onclick=()=>run(async()=>{
    if(!directContact()||directKey(member)!==directKey(directContact()))throw Error('项目或会话已切换');
    await api('promoteOwnerWorkChatToRequest',{memberId:member.id,expectedGeneration:member.generation,messageId:row.id});await refresh();
   });actions.append(promote);
  }
  if(actions.childElementCount)root.append(actions);
 }
}
async function syncOwnerChat(){
 const contact=directContact();
 if(!contact||directChatRead||planRoomUI.selected()||!workChatVisible()||busy)return;
 const snapshot=directKey(contact),input={memberId:contact.id,expectedGeneration:contact.generation};
 const valid=()=>{const now=directContact();return !!now&&directKey(now)===snapshot&&workChatVisible()&&!planRoomUI.selected();};
 directChatRead=true;
 try{
  let result=await api('listOwnerWorkChat',input);
  if(!valid())return;
  const awaiting=(result.messages??[]).filter(m=>m.state==='sending').at(-1);
  if(awaiting&&!chatSending){
   const next=await api('reconcileOwnerWorkChat',{...input,messageId:awaiting.id});
   if(!valid())return;
   if(next?.id===awaiting.id)result={...result,messages:result.messages.map(r=>r.id===next.id?next:r)};
  }
  const intent=ownerSendIntents.get(snapshot),own=result.messages?.find(m=>m.id===intent?.id);
  if(intent?.files&&own?.state==='complete'&&own.attachmentsVerified===true){
   if(chatInput.clearNativeIf(intent.rawBody,intent.files))rememberChatDraft();
   ownerSendIntents.delete(snapshot);
  }else if(intent?.files&&own?.state==='not_sent')ownerSendIntents.delete(snapshot);
  directChatState={key:snapshot,rows:result.messages??[],error:''};
 }catch(e){if(valid())directChatState={key:snapshot,rows:directChatState?.key===snapshot?directChatState.rows:[],error:e.message};}
 finally{directChatRead=false;if(valid())refreshFormalChat(false);}
}
function refreshFormalChat(read=true){
 const contacts=formalChatRoster(board);
 const selected=contacts.find(m=>m.id===chatMember)??contacts[0];
 if(chatMember!==(selected?.id??null)){rememberChatDraft();chatMember=selected?.id??null;restoreChatDraft();}
 const roster=JSON.stringify([chatMember,contacts,board.ownerWorkChatReady,board.responseLanes,Boolean(planRoomUI.selected())]);
 if(roster!==chatRosterSignature){
  chatRosterSignature=roster;
  const root=$('#workChatPeople');root.replaceChildren();
  if(!contacts.length)root.append(node('p','项目还没有员工。','muted'));
  for(const contact of contacts){
   const button=node('button',undefined,'im-contact employee-contact'),title=node('span',undefined,'employee-contact-identity');
   const name=node('strong',contact.name,'employee-contact-name'),role=node('small',board.roleDetails?.[contact.role]?.label??memberRole(contact.role),'employee-contact-role');
   if(contact.role==='lead')name.append(node('small','置顶','employee-contact-pin'));
   title.append(name,role,createEmployeeStatusBadge(board,contact));
   button.type='button';button.dataset.memberId=contact.id;button.setAttribute('aria-pressed',String(!planRoomUI.selected()&&chatMember===contact.id));
   button.append(employeeAvatar(contact.role),title);button.onclick=()=>chooseWorkMember(contact.id);root.append(button);
  }
  filterWorkContacts();
 }
 if(planRoomUI.selected())return;
 const isLead=selected?.role==='lead';
 if(isLead)showChatRecovery($('#workChatRecovery'),board);
 else $('#workChatRecovery').hidden=true;
 renderDirectEmployeeHeader(selected);
 const direct=directContact(),directState=direct&&directChatState?.key===directKey(direct)?directChatState:null;
 const enabled=isLead&&board.ownerLeadProposalEnabled===true&&selected.state!=='unbound';
 const availability=employeeAvailability(board,selected);
 const inProgress=directState?.rows?.some(row=>['queued','sending','uncertain'].includes(row.state)),live=memberLiveBinding(direct);
 if(direct&&!live&&workChatVisible()&&!bindingHealthReads.has(boardProject))void updateEmployeeBindingHealth(board);
 const canCompose=Boolean(direct)&&live?.state==='verified'&&!!directState&&!directState.error&&!chatSending&&!availability.busy&&!inProgress||!direct&&enabled;
 // Keep the composer and draft visible for any chosen employee, even when
 // readiness blocks dispatch. The disabled send control explains the state.
 $('#workChatForm').hidden=!selected;
 const nativeFiles=chatInput.localFiles(),nativeReady=nativeAttachmentReady(board,direct)&&nativeAttachmentEligible(nativeFiles);
 const fileIntent=direct?ownerSendIntents.get(directKey(direct)):null;
 $('#workChatSend').disabled=!canCompose||busy||(nativeFiles.length>0&&!nativeReady)||Boolean(fileIntent?.files);
 $('#workChatSend').title=direct?'发送私聊消息':'登记需求（不会立即投递）';
 $('#workChatDraft').placeholder=direct||!enabled?'写消息…':'描述需求，登记后可在卡片上送给 Lead…';
 const cards=$('#workChatCards');
 const next=JSON.stringify([board.employeeScreenshotReceipts,board.employeeScreenshotReviews,board.screenshotEvidenceRegistrationEnabled&&[board.tasks,board.recentMessages],selected?.id,enabled,directState,board.productRequests,board.ownerLeadPending,board.productReports,board.staffingRequests,board.leadPlanDrafts]);
 if(chatSignature!==next){
  chatSignature=next;cards.replaceChildren();
  const scroll=workScroll.scrollTop,follow=!workMessages.childElementCount||chatViewportPins.get(workScroll)?.pinned===true||workScroll.scrollHeight-workScroll.clientHeight-scroll<55;
 const conversation=direct&&isLead?node('div'):workMessages;
  if(isLead)renderFormalConversation(conversation,board,selected,{node,renderBody:renderWorkChatMessageBody,avatar:employeeAvatar,onApproval:(row,kind)=>{
   const card=approvalCard(row,kind,board,{entry:'工作聊天 · Leader'});
   const pending=kind==='proposal'&&board.ownerLeadPending?.find(q=>q.id===row.id&&q.revision===row.revision);
   if(!enabled||!pending)return card;
   const shell=node('section',undefined,'im-workflow-entry');shell.append(card);appendOwnerProposalAction(shell,board,row,'im-workflow-action');return shell;
  }});
  if(direct){
   workMessages.replaceChildren();
   if(isLead&&board.productRequests?.length){
    const section=node('details',undefined,'im-system-card');section.append(node('summary','项目需求与审批 · '+board.productRequests.length),conversation);workMessages.append(section);
   }
   if(directState?.rows?.length)renderOwnerDirectMessages(workMessages,direct,directState.rows);
   else if(!directState?.error)workMessages.append(node('p',directState?'还没有私聊消息。':'正在读取私聊…','muted'));
  }else if(!isLead){
   workMessages.replaceChildren(node('p',selected?'这个项目尚未启用此员工的私聊。请通过分工群或与 Leader 沟通。':'选择已有联系人，或前往项目团队查看成员。','muted'));
  }
  renderEmployeeScreenshotReceipts(workMessages,board,selected,node);
  const reviewProject=boardProject,reviewContact=selected?.id;
  const reviewUi={project:reviewProject,node,isCurrent:()=>boardProject===reviewProject&&$("#project").value===reviewProject&&chatMember===reviewContact&&workChatVisible()&&!planRoomUI.selected(),api,refresh};
  renderScreenshotReviewCards(cards,board,selected,reviewUi);
  renderScreenshotEvidenceRegistration(cards,board,selected,reviewUi);
  workScroll.scrollTop=follow?workScroll.scrollHeight:scroll;
 }
 if(fileIntent?.files&&!chatSending)$('#workChatStatus').textContent='附件发送结果待核对；草稿已保留，不会重发。';
 else if(direct&&live?.state!=='verified'&&!chatSending)$('#workChatStatus').textContent=live?'实时连接暂无法核验；消息和附件草稿会保留。':'正在核对员工的实时连接，草稿会保留。';
 else if(nativeFiles.length&&!nativeReady)$('#workChatStatus').textContent='此会话直传未就绪，或文件不符合最多两份、每份 1 MB 的 PNG、JPEG、PDF、TXT 限制。附件仍在本机。';
 else if(nativeFiles.length)$('#workChatStatus').textContent=chatSending?'正在验证并送出本地附件…':'将通过 ChatDock 连正文一同发送。';
 else if(direct)$('#workChatStatus').textContent=directState?.error?'私聊读取失败，请刷新项目。':chatSending?'正在提交…':
  availability.busy?'对方当前'+availability.label+'。草稿会保留，不会自动发送。':
  inProgress?'有消息尚未确认。先核对回执，草稿不会自动发送。':'';
 else if(isLead)$('#workChatStatus').textContent=enabled?'消息先记录在此对话，确认投递后才会发送给 Lead。':'此项目的 Leader 投递尚未启用。可查看历史，不会模拟发送。';
 else $('#workChatStatus').textContent=selected?'此员工的私聊尚未就绪。可保留草稿；请在员工详情核对绑定与连接。':'';
 if(read&&direct&&!directState)void syncOwnerChat();
}
function memberRole(role){return ({lead:'技术负责人',developer:'开发工程师',qa:'测试',devops:'运维'})[role]??role;}
$('#workChatForm').onsubmit=async e=>{
 e.preventDefault();if(chatSending||!chatMember||$('#workChatSend').disabled)return;
 const rawBody=chatInput.body(),files=chatInput.localFiles();
 const body=rawBody||(files.length?'（附件）':'');
 if(!body)return;
 if(body.length>4000){$('#workChatInputStatus').textContent='文字和附件链接合计不能超过 4000 字。';return;}
 if(formalChatAvailable()){
  const member=directContact();
  if(member){
   const snapshot=directKey(member);
   if(memberLiveBinding(member)?.state!=='verified'){refreshFormalChat();return;}
   if(files.length){
    if(planRoomUI.selected()||!nativeAttachmentReady(board,member)||!nativeAttachmentEligible(files)||employeeAvailability(board,member).busy||ownerSendIntents.has(snapshot))return;
    const intent={body,rawBody,files,id:crypto.randomUUID()};
    chatSending=true;refreshFormalChat(false);
    let attempted=false;
    try{
     const attachments=await encodeNativeAttachments(files),now=directContact();
     if(!now||directKey(now)!==snapshot||!workChatVisible()||planRoomUI.selected()||
      !nativeAttachmentReady(board,now)||memberLiveBinding(now)?.state!=='verified'||employeeAvailability(board,now).busy||rawBody!==chatInput.body()||
      !sameDraftFiles(files,chatInput.localFiles()))return;
     ownerSendIntents.set(snapshot,intent);attempted=true;
     const receipt=await api('sendOwnerWorkChatAttachments',{memberId:member.id,expectedGeneration:member.generation,messageId:intent.id,body,attachments});
     if(receipt?.id!==intent.id)throw Error('attachment_receipt_unverified');
     const current=directContact();
     if(receipt.state==='not_sent'||receipt.state==='complete'&&receipt.attachmentsVerified===true)ownerSendIntents.delete(snapshot);
     if(receipt.state==='complete'&&receipt.attachmentsVerified===true&&current&&directKey(current)===snapshot&&
        chatInput.clearNativeIf(rawBody,files))rememberChatDraft();
    }catch{
     if(!attempted)$('#workChatInputStatus').textContent='无法读取本地文件，未发送。';
    }finally{chatSending=false;await syncOwnerChat();refreshFormalChat(false);}
    return;
   }
   if(employeeAvailability(board,member).busy)return;
   const prior=ownerSendIntents.get(snapshot);
   if(prior&&prior.body!==body){$('#workChatStatus').textContent='上一条发送仍未确认，请先核对回执。';return;}
   const draft=prior??{body,id:crypto.randomUUID()};
   ownerSendIntents.set(snapshot,draft);
   chatSending=true;refreshFormalChat(false);let error=null,notSent=false;
   try{
    const receipt=await api('sendOwnerWorkChat',{memberId:member.id,expectedGeneration:member.generation,messageId:draft.id,body});
    if(receipt?.id!==draft.id)throw Error('未确认投递');
    const now=directContact();notSent=receipt.state==='not_sent';
    ownerSendIntents.delete(snapshot);
    if(!notSent&&now&&directKey(now)===snapshot&&chatInput.clearIf(body))rememberChatDraft();
    if(notSent&&now&&directKey(now)===snapshot)rememberChatDraft();
   }catch(e){error=e;}
   finally{chatSending=false;}
   await syncOwnerChat();refreshFormalChat(false);
   if(directContact()&&directKey(directContact())===snapshot){
    if(error)$('#workChatStatus').textContent='发送未确认。原消息标识保留，请先核对。';
    else if(notSent)$('#workChatStatus').textContent='这条消息没有发送，草稿保留。请核对员工状态后再手动发送。';
   }
   return;
  }
  if(files.length)return;
  const lead=formalChatRoster(board).find(m=>m.id===chatMember&&m.role==='lead');
  if(busy||!lead||lead.state==='unbound'||!board.ownerLeadProposalEnabled||planRoomUI.selected())return;
  await run(async()=>{
   const saved=await api('submitProductRequest',{body});
   if(!saved?.id)throw Error('需求登记未确认，请刷新核对，不要重复提交');
   if(chatInput.clearIf(body))rememberChatDraft();
   await refresh();
  });
  refreshFormalChat();return;
 }
 if(files.length)return;
 chatSending=true;$('#workChatSend').disabled=true;
 if(pendingDraft?.memberId!==chatMember||pendingDraft?.body!==body)pendingDraft={memberId:chatMember,id:crypto.randomUUID(),body};
 try{await api('labWorkChatSend',pendingDraft);if(chatInput.clearIf(body))rememberChatDraft();pendingDraft=null;}
 catch(err){chatSending=false;$('#workChatSend').disabled=false;$('#workChatStatus').textContent='未确认发送：'+err.message;return;}
 chatSending=false;await refreshWorkChat();
};
function renderTeamActivity(b){
 const name=id=>b.members.find(m=>m.id===id)?.name??'历史员工';
 const types={question:'提问',answer:'回复',update:'更新',notice:'通知',handoff:'交接'};
 const messages=$('#teamMessageRows');messages.replaceChildren();
 for(const m of (b.recentMessages??[]).slice(0,4)){
  const row=node('article',undefined,'team-message-row'),info=node('div');
  info.append(node('strong',name(m.sender)+' → '+name(m.recipient)),
   node('small',(types[m.type]??'项目通信')+' · '+new Date(m.created_at).toLocaleString()));
  row.append(info,node('span',m.ack_at?'已确认':'未确认','pill'));messages.append(row);
 }
 if(!messages.childElementCount)messages.append(node('p',b.messageDeliveryEnabled?'暂无团队消息':'员工间消息投递未接通'));
 const waits=b.messageWaits??[];
 $('#messageWaits').replaceChildren();
 if(waits.length)render('#messageWaits',waits,w=>'等待回复：'+name(w.waiter)+' → '+name(w.recipient)+' · '+new Date(w.deadline).toLocaleString());
}
function openEmployeeDetail(b,id){
 const dialog=$('#employeeDetail');
 if(busy||!b||b!==board||boardProject!==picker.value||dialog.open)return;
 if(renderEmployeeDetail(b,id)){dialog.showModal();void updateEmployeeBindingHealth(b);}
}
function renderEmployeeDetail(b,id){
 const m=b.members?.find(member=>member.id===id),dialog=$('#employeeDetail');
 if(!m)return false;
 dialog.dataset.memberId=id;
 const body=$('#employeeDetailBody'),head=$('#employeeDetailIdentity');
 const profile=b.roleProfiles?.find(p=>p.role===m.role);
 const info=b.roleDetails?.[m.role];
 const roleLabel=info?.label??b.roles?.find(r=>r.role===m.role)?.label??memberRole(m.role);
 const leadName=leaderId=>b.members?.find(x=>x.id===leaderId)?.name;
 const heading=node('div',undefined,'employee-detail-identity'),meta=node('div',undefined,'employee-detail-meta'),name=node('h2',m.name);
 name.id='employeeDetailTitle';
 const line=node('div',undefined,'employee-detail-role');line.append(node('span',roleLabel),createEmployeeStatusBadge(b,m));
 meta.append(name,line);heading.append(employeeAvatar(m.role),meta);head.replaceChildren(heading);
 const task=node('div',undefined,'employee-summary-item employee-current-task-compact');
 task.append(node('small','当前任务'),node('strong',b.tasks?.find(t=>t.id===m.task_id)?.title??'暂无'));
 body.replaceChildren(task);
 if(info)body.append(node('p',info.intro,'employee-intro'));
 renderEmployeeChat(body,m);
 const work=node('details',undefined,'employee-detail-extra');work.append(node('summary','能力与技能'+(info?' · '+info.methods.length+' 项内置方法':'')));
 if(profile?.responsibilities&&(!info||info.customized))work.append(node('p','项目职责　'+profile.responsibilities,'employee-role-copy'));
 roleSkillsUI.render(work,m.role,roleLabel,m);body.append(work);
 const project=boardProject;
 const current=()=>dialog.open&&dialog.dataset.memberId===id&&boardProject===project&&$('#project').value===project&&body.contains(work);
 const reload=async()=>{await refresh();if(current())renderEmployeeDetail(board,id);};
 const ordinaryOnboarding=b.chatCreations?.some(c=>c.memberId===m.id&&c.generation===m.generation&&c.transport==='ordinary_chrome'&&c.verifiedInstant===true&&c.state==='complete');
 const priorOperation=m.enrollmentStatus?.operationId;
 if(ordinaryOnboarding&&m.state==='idle'&&m.chatBinding?.state==='bound'&&['onboarding_running','onboarding_unknown'].includes(m.enrollmentStatus?.state)&&priorOperation){
  const recovery=node('section',undefined,'employee-chat-detail'),retry=node('button','核对未提交并重试入职'),out=node('p','只在 Provider 明确证明该条入职说明未提交时，才在同一会话重新发送。不会创建新会话或重放待核对请求。');
  retry.type='button';out.setAttribute('role','status');recovery.append(retry,out);body.append(recovery);
  retry.onclick=async()=>{if(!current()||busy||retry.disabled)return;retry.disabled=true;
   try{
    if(!await confirmTeamAction('核对原入职回执。仅已明确未提交时在同一会话创建新的入职操作，保留原回执。',{title:'确认核对并恢复入职',approveLabel:'核对并重试'}))return;
    if(!current())return;
    const r=await api('retryUnsubmittedEmployeeInitialization',{memberId:m.id,generation:m.generation,expectedOperationId:priorOperation,confirm:true});
    out.textContent=r.ready?'入职已确认。':'等待新入职操作回执。';await reload();
   }catch(e){if(current())out.textContent=e.message==='onboarding_retry_not_verified'?'未确认原操作未提交，没有重试。':'入职恢复未完成；请刷新核对原操作。';}
   finally{retry.disabled=false;}
  };
 }
 renderSuccession({node,body,b,m,confirm:confirmTeamAction,current,refresh:()=>run(reload),
  submit:(input,status)=>run(async()=>{
   if(!current())return;
   try{await api('startLeadSuccession',input);await reload();}
   catch(e){status.textContent='交接未确认，请刷新检查员工、任务版本和权限。';throw e;}
  })});
 const persona=node('details',undefined,'employee-detail-extra');showEmployeePersona({body:persona,member:m,board:b,node});
 if(persona.childElementCount){persona.prepend(node('summary','机器人档案'));body.append(persona);}
 if(m.enrollmentStatus?.open&&!enrollmentInitialFeedback(b,m)){
  const notes=node('details',undefined,'employee-detail-extra');notes.append(node('summary','入职诊断'));
  renderEnrollmentStatus({m,container:notes,node,leadName,expanded:true});body.append(notes);
 }
 return true;
}
function renderDirectEmployeeHeader(selected){
 const target=$('#workChatEmployee'),title=$('#workChatTitle');
 const m=board?.members?.find(member=>member.id===selected?.id);
 target.hidden=!m;title.hidden=!!m;
 if(!m){title.textContent=selected?.name??'选择一位员工';target.dataset.headerKey='';target.onclick=null;return;}
 const info=board.roleDetails?.[m.role];
 const role=info?.label??board.roles?.find(r=>r.role===m.role)?.label??memberRole(m.role);
 const [thinkingLabel,thinkingNote]=employeeThinkingText(board,m);
 const key=JSON.stringify([boardProject,m.id,m.name,m.role,role,thinkingLabel,thinkingNote]);
 if(target.dataset.headerKey!==key){
  target.dataset.headerKey=key;
  const summary=node('span',undefined,'chat-employee-summary');
  summary.append(node('strong',m.name+' · '+role));
  if(thinkingLabel){const thinking=node('small',thinkingLabel,'chat-employee-thinking');thinking.title=thinkingNote;summary.append(thinking);}
  target.replaceChildren(employeeAvatar(m.role),summary,node('span','员工详情 ›','chat-employee-arrow'));
  target.setAttribute('aria-label','查看 '+m.name+' 的员工详情');
 }
 target.onclick=()=>openEmployeeDetail(board,m.id);
}
function showTeamDirectory(show){
 $('#teamDirectory').hidden=!show;
 $('#teamOrganization').hidden=show;
 $('#directoryTab').setAttribute('aria-pressed',String(show));
 $('#organizationTab').setAttribute('aria-pressed',String(!show));
}
$('#directoryTab').onclick=()=>showTeamDirectory(true);
$('#organizationTab').onclick=()=>showTeamDirectory(false);
function filterMembers(){
 const query=$('#memberSearch').value.trim().toLowerCase(),state=$('#memberState').value;
 const cards=$('#members').querySelectorAll('.employee-card');
 let count=0;
 for(const card of cards){
  card.hidden=!(card.dataset.search.includes(query)&&(!state||card.dataset.state===state));
  if(!card.hidden)count++;
 }
 $('#memberResultCount').textContent=!cards.length?'':!count?'没有符合条件的成员':count===cards.length?'共 '+count+' 位成员':'显示 '+count+' / '+cards.length+' 位成员';
}
$('#memberSearch').oninput=$('#memberState').onchange=filterMembers;
function renderMembers(b){
 const root=$('#members');root.className='talent-grid';root.replaceChildren();
 for(const m of b.members??[]){
  const r=talent.find(t=>t.role===m.role),roleLabel=r?.label??b.roleDetails?.[m.role]?.label??b.roles?.find(t=>t.role===m.role)?.label??m.role;
  const {card,body:cardBody,actions}=createPersonnelCard({kind:'employee',title:m.name,subtitle:roleLabel,roleLabel,
   statusBadge:createEmployeeStatusBadge(b,m),robot:employeeAvatar(m.role),occupation:navIcon(r?.icon??'roles')});
  card.classList.add('employee-card');
  card.dataset.search=[m.name,m.role,roleLabel].join(' ').toLowerCase();
  card.dataset.state=m.state==='idle'&&employeeAvailability(b,m).busy?'busy':m.state;
  const work=node('div',undefined,'employee-card-work');
  work.append(node('small','当前任务'),node('p',b.tasks?.find(t=>t.id===m.task_id)?.title??'暂无任务','employee-current-task'));
  cardBody.append(work);
  const binding=m.chatBinding, line=node('div',undefined,'employee-binding');
  const labels={bound:'已绑定',pending:'待验证',unbound:'未绑定',unknown:'绑定待核对'};
  line.append(node('small','ChatGPT 会话'),binding?.state==='bound'&&m.state!=='retired'?liveBindingNode(m,'badge'):node('span',labels[binding?.state]??'绑定待核对','pill'));
  let link=null;
  if(binding?.state==='bound'&&/^https:\/\/chatgpt\.com\/g\/g-p-[0-9a-f]{32}\/c\/[0-9a-f-]{36}$/.test(binding.url??'')){
   link=node('a','在 ChatGPT 打开 ↗');link.title=binding.title||'在 ChatGPT 打开';link.href=binding.url;link.target='_blank';link.rel='noopener noreferrer';link.dataset.liveEmployeeLink='';link.dataset.memberId=m.id;link.dataset.generation=String(m.generation);
  }else if(binding?.title)link=node('small',binding.title);
  if(link)line.append(link);
  cardBody.append(line);
  if(m.enrollmentStatus?.open&&!enrollmentInitialFeedback(b,m))cardBody.append(node('small',m.enrollmentStatus.label,'employee-card-enrollment'));
  cardBody.append(enrollmentWidget(b,m));
  const detail=node('button','员工详情');detail.onclick=()=>openEmployeeDetail(b,m.id);

  const enrollment=employeeEnrollmentAction(b,m);
  if(enrollment?.blocked)cardBody.append(node('small',enrollment.blocked,'employee-card-enrollment'));
  if(b.employeeEnrollmentAvailable&&enrollment?.label){
   const state=(enrollmentFeedbackByProject.get(enrollmentKey(boardProject,m))??enrollmentInitialFeedback(b,m))?.state;
   const enroll=node('button',state==='paused'&&enrollment.requestId?'核对原回执':enrollment.label);enroll.type='button';
   enroll.dataset.enrollmentSubmit=enrollmentKey(boardProject,m);enroll.dataset.enrollmentCheck=String(!!enrollment.requestId&&!enrollment.retry);
   enroll.disabled=enrollmentFeedbackLocked(state);
   enroll.onclick=async()=>{
    const p=boardProject, selector=$('#project');
    if(enroll.disabled||busy||board!==b||selector.value!==p)return;
    if(enrollment.retry||!enrollment.requestId&&b.ordinaryCreationProfiles?.length){openEmployeeDetail(b,m.id);return;}
    if(!enrollment.requestId&&!await confirmTeamAction('系统会在「'+(b.projectChatBinding?.providerProjectName??'当前项目关联的 ChatGPT Project')+'」中创建专属会话，并发送入职说明。不会自动派发开发任务。',{title:'为 '+m.name+' 办理入职',approveLabel:'创建并入职'}))return;
    if(busy||board!==b||selector.value!==p)return;
    void run(async()=>{
     const readOnly=enrollmentFeedbackByProject.get(enrollmentKey(p,m))?.state==='paused'&&enrollment.requestId;
     setEnrollmentFeedback(p,m,{state:enrollment.requestId?'checking':'starting'});
     try{
      if(readOnly){const verified=await checkEmployeeEnrollmentReceipt({api,member:m,action:enrollment});setEnrollmentFeedback(p,m,{...verified,checkedAt:Date.now()});await refresh();return;}
      const result=await advanceProjectEmployeeEnrollment({api,member:m,action:enrollment,stillCurrent:()=>boardProject===p&&selector.value===p});
      setEnrollmentFeedback(p,m,{state:feedbackOutcome(result),checkedAt:Date.now()});
     }catch(e){
      setEnrollmentFeedback(p,m,{state:'error',detail:({managed_team_project_not_verified:'ChatDock 尚无法验证这个项目。',employee_chat_creation_disabled:'该项目未启用会话创建。',operator_access_denied:'该项目未获准办理入职。',employee_enrollment_scope_changed:'项目已切换，未继续办理入职。'}[e.message]??'请核对原请求，不要另行创建。')});
     }
     await refresh();
    },true);
   };
   actions.prepend(enroll);
  }
  actions.append(detail);
  if(workEnabled()?binding?.state==='bound':m.state!=='retired'){
   const chat=node('button','打开私聊');chat.type='button';chat.onclick=()=>{
    chatSearch.value='';filterWorkContacts();chooseWorkMember(m.id);location.hash='work-chat';
   };actions.append(chat);
  }
  root.append(card);
 }
 if(!root.childElementCount)root.append(node('p',hiringView().emptyText));
 filterMembers();
}
function capacity(b){return Math.max(0,(b.staffingCapacity?.max??12)-(b.staffingCapacity?.reserved??0)-b.members.length);}
function hireTotal(){return [...hireCounts.values()].reduce((a,b)=>a+b,0);}
function hiringView(){return projectHiringView(projects.find(p=>p.projectKey===boardProject),board);}
function renderHire(b){
 const root=$('#hireCards');root.replaceChildren();
 const hiring=hiringView(),open=$('#openHire');
 const preview=document.body.classList.contains('lab-preview');
 const needsLead=hiring.managed&&!b.members.some(m=>m.role==='lead');
 bootstrapLead.hidden=preview||!needsLead;bootstrapLead.disabled=busy||!needsLead;
 open.hidden=groupHire.hidden=preview||!hiring.available;
 if(!preview&&setupTeams?.project===boardProject&&hiring.available){const choice=setupTeams.choice;setupTeams=null;if(choice==='template')setTimeout(()=>{if(hiringView().available&&!busy&&view()==='people')groupHire.click();},0);}
 open.disabled=!hiring.available||!talentAvailable;
 groupHire.disabled=!hiring.available;
 const notice=$('#projectHiringNotice');
 notice.replaceChildren();notice.hidden=hiring.available;
 if(hiring.managed&&!b.projectChatBinding?.providerProjectId){notice.hidden=false;notice.append(node('p','可以先添加员工。要完成入职并开始对话，请先关联这个项目自己的 ChatGPT Project。'));}
 if(!hiring.available){
  if($('#hireDetails').open&&!busy)$('#hireDetails').close();
  notice.append(node('p',hiring.details));
  if(hiring.parentProjectKey){
   const parent=projects.find(p=>p.projectKey===hiring.parentProjectKey);
   if(parent){
    const go=node('button','查看 '+label(parent)+' 团队');
    go.type='button';go.onclick=()=>choose(parent.projectKey,'people');notice.append(go);
   }
  }
  return;
 }
 const total=hireTotal(),available=capacity(b);
 for(const r of talent){
  const card=talentCard(r.role==='product'&&b.gameProductRecruitment?.ready===true?{...r,recruitment:'project_ready'}:r),controls=node('div',undefined,'hire-controls'),minus=node('button','−'),plus=node('button','＋'),count=node('span',String(hireCounts.get(r.role)??0));
  minus.type=plus.type='button';minus.setAttribute('aria-label','减少'+r.label);plus.setAttribute('aria-label','增加'+r.label);
  const productReady=r.role==='product'&&b.gameProductRecruitment?.ready===true;
  if(r.role==='product'&&b.gameProductRecruitment?.available===true&&!productReady){
   const prepare=node('button','启用本项目产品技能');prepare.type='button';prepare.disabled=busy;
   prepare.onclick=async()=>{const p=boardProject;if(!await confirmTeamAction('仅为当前项目启用 Hero Skills 的七项固定版本产品策划技能；不授予代码、终端、管理、派工或发布权限。',{title:'启用产品岗位',approveLabel:'确认启用'}))return;
    void run(async()=>{if(boardProject!==p)throw Error('项目已切换');await api('prepareGameProductRole',{confirm:true});await refresh();});
   };card.append(prepare);
  }
  const max=r.recruitment==='consultation_only'&&!productReady?0:r.role==='lead'?(b.members.some(m=>m.role==='lead')?0:1):10;
  const change=delta=>{if(busy||pendingHire.length)return;hireCounts.set(r.role,Math.max(0,Math.min(max,(hireCounts.get(r.role)??0)+delta)));renderHire(b);};
  minus.disabled=busy||!!pendingHire.length||!(hireCounts.get(r.role)??0);
  plus.disabled=busy||!!pendingHire.length||total>=available||(hireCounts.get(r.role)??0)>=max;minus.onclick=()=>change(-1);plus.onclick=()=>change(1);controls.append(minus,count,plus);card.append(controls);root.append(card);
 }
 $('#hireTotal').textContent='计划招聘 '+total+' 人 · 剩余名额 '+available;
 $('#discardHire').hidden=!pendingHire.length;$('#hireBatch').disabled=busy||!talentAvailable||total===0;$('#hireBatch').textContent=pendingHire.length?'继续未完成招聘':'确认招聘';
}
let setupTeams=null;
const bootstrapLead=node('button','＋ 添加 Leader');bootstrapLead.type='button';bootstrapLead.hidden=true;
$('#openHire').before(bootstrapLead);
bootstrapLead.onclick=()=>{const p=boardProject;if(!hiringView().managed||board?.members.some(m=>m.role==='lead')||busy)return;void run(async()=>{if(boardProject!==p||!hiringView().managed)throw Error('项目已切换');await api('bootstrapManagedLeader');await refresh();},true);};
const groupHire=node('button','组建团队');
$('#openHire').before(groupHire);
const projectHiringNotice=node('div');projectHiringNotice.id='projectHiringNotice';projectHiringNotice.hidden=true;
$('#members').before(projectHiringNotice);
const groupStorageKey='openclaw.team.pendingRecruitment.v1';
let pendingGroup=null;
try{const saved=JSON.parse(localStorage.getItem(groupStorageKey)??'null');if(saved&&typeof saved.project==='string'&&typeof saved.plan?.operationId==='string')pendingGroup=saved;}catch{}
function persistGroup(value){if(value)localStorage.setItem(groupStorageKey,JSON.stringify(value));else localStorage.removeItem(groupStorageKey);pendingGroup=value;}
groupHire.onclick=()=>{
 if(!board||!hiringView().available)return;
 const project=boardProject,dialog=node('dialog'),select=node('select'),preview=node('div'),status=node('p'),confirm=node('button','确认组建'),cancel=node('button','关闭');
 let plan=null;confirm.disabled=true;
 const placeholder=node('option','选择团队模板');placeholder.value='';select.append(placeholder);
 for(const t of teamTemplates){const o=node('option',t.label+' · '+t.slots.length+' 人');o.value=t.id;select.append(o);}
 const validProject=()=>hiringView().available&&boardProject===project&&$('#project').value===project;
 let sequence=0;
 select.onchange=async()=>{
  const seq=++sequence;plan=null;confirm.disabled=true;preview.replaceChildren();status.textContent='';
  const t=teamTemplates.find(x=>x.id===select.value);if(!t)return;
  if(pendingGroup){status.textContent='存在未完成的招聘，请先恢复原计划。';return;}
  try{if(!validProject())throw Error('项目已改变');const p=await api('previewTeamRecruitment',{templateId:t.id,revision:t.revision});if(seq!==sequence)return;
   for(const slot of p.slots)preview.append(node('p',(talent.find(x=>x.role===slot.role)?.label??slot.role)+' · '+slot.id+' → '+(slot.superior??'Product Owner')));
   status.textContent=p.ready?'可招聘 · 剩余容量 '+p.available:p.blockers.join(' / ');
   if(p.ready){plan={templateId:t.id,revision:t.revision,talentRevisions:Object.fromEntries(p.slots.map(s=>[s.id,s.talentRevision])),operationId:crypto.randomUUID()};confirm.disabled=false;}
  }catch(e){if(seq===sequence)status.textContent=e.message;}
 };
 if(pendingGroup?.project===project){plan=pendingGroup.plan;select.value=plan.templateId;select.disabled=true;confirm.disabled=false;confirm.textContent='恢复招聘';status.textContent='继续原招聘计划';}
 confirm.onclick=async()=>{
  if(!plan||!validProject()||busy)return;
  try{persistGroup({project,plan});}catch(e){status.textContent='无法保存恢复记录，未开始招聘：'+e.message;return;}confirm.disabled=true;cancel.disabled=true;select.disabled=true;
  try{const result=await api('recruitTeam',plan);persistGroup(null);status.textContent='组建完成：'+result.members.length+' 人';await refresh();}
  catch(e){status.textContent='招聘未完成：'+e.message;confirm.textContent='恢复招聘';confirm.disabled=false;}
  finally{cancel.disabled=false;}
 };
 cancel.onclick=()=>dialog.close();dialog.addEventListener('cancel',e=>{if(cancel.disabled)e.preventDefault();});dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.append(node('h2','组建开发小组'),select,preview,status,confirm,cancel);document.body.append(dialog);dialog.showModal();
};
$('#openHire').onclick=()=>{if(!board||!talentAvailable||!hiringView().available)return;if(!pendingHire.length){$('#hireStatus').textContent='';hireCounts.clear();}renderHire(board);$('#hireDetails').showModal();};
$('#closeHire').onclick=()=>{if(!busy)$('#hireDetails').close();};
$('#discardHire').onclick=async()=>{if(busy||!await confirmTeamAction('放弃尚未确认的招聘计划？已创建的员工不会删除。'))return;pendingHire=[];hireCounts.clear();$('#hireStatus').textContent='';renderHire(board);};
$('#closeEmployeeDetail').onclick=()=>$('#employeeDetail').close();
for(const id of ['hireDetails','talentDetail'])$('#'+id).addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('#hireBatch').onclick=()=>run(async()=>{
 if(!board||!hiringView().available)throw Error('此项目未开放独立招聘');
 if(!pendingHire.length){
  const prefix=$('#project').selectedOptions[0].textContent;
  const names=new Set(board.members.map(m=>m.name));
  for(const [role,n] of hireCounts){const t=talent.find(x=>x.role===role);if(!t)throw Error('职业模板已变化，请重新选择');for(let i=0;i<n;i++){let seq=1;const base=(prefix+' '+role).slice(0,90);while(names.has(base+' '+seq))seq++;const name=base+' '+seq;names.add(name);pendingHire.push({role,revision:t.revision,name,provisionId:crypto.randomUUID()});}}
 }
 let created=0;
 const done=()=>{const item=pendingHire.shift();hireCounts.set(item.role,Math.max(0,(hireCounts.get(item.role)??1)-1));created++;};
 try{
  while(pendingHire.length){await api('recruitTalent',pendingHire[0]);done();}
  await refresh();$('#hireDetails').close();
 }catch(e){
  try{await refresh();while(pendingHire.length&&board.members.some(m=>m.id===pendingHire[0].provisionId&&m.role===pendingHire[0].role&&m.name===pendingHire[0].name))done();}catch{}
  $('#hireStatus').textContent='本次确认成功 '+created+' 人，剩余 '+pendingHire.length+' 人。'+e.message+'。请核对项目员工后再继续；重试使用原招聘标识。';
 }
});
const picker=$('#project'), links=[...document.querySelectorAll('[data-view]')]
const panels=[...document.querySelectorAll('[data-panel]')]
let projects=[],ready=false
const view=()=>leadShortcutAvailable()&&location.hash==='#leader'?'work-chat':['#messages','#history'].includes(location.hash)?'overview':['#organization','#roles'].includes(location.hash)?'people':links.find(a=>a.hash===location.hash)?.dataset.view||'dashboard'
const globalView=()=>['dashboard','projects','talent','providers','runtime','secretary'].includes(view())
function menu(open){
 document.body.classList.toggle('drawer',open)
 $('#menu').setAttribute('aria-expanded',String(open))
 $('#mobileMore').setAttribute('aria-expanded',String(open))
 $('#shade').hidden=!open
}
$('#menu').onclick=()=>menu(!document.body.classList.contains('drawer'))
$('#shade').onclick=()=>menu(false)
$('#mobileMore').onclick=()=>menu(!document.body.classList.contains('drawer'))
$('#mobileTeamNav').addEventListener('click',e=>{if(e.target.closest('a'))menu(false)});
$('#planRoomContacts').addEventListener('click',e=>{if(e.target.closest('button')){setMobileChatThread(true);if(formalChatAvailable())refreshFormalChat();}});
$('#sidebar').onclick=e=>{if(e.target.closest('a'))menu(false)}
window.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)})
function theme(value){
 document.body.dataset.theme=value
 $('#theme').replaceChildren(navIcon(value==='dark'?'sun':'moon'))
}
theme(localStorage.teamTheme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'))
$('#theme').onclick=()=>theme(localStorage.teamTheme=document.body.dataset.theme==='dark'?'light':'dark')
$('#refreshDashboard').prepend(navIcon('refresh'))
function reflectPreview(){
 if(!document.body.classList.contains('lab-preview'))return;
 for(const selector of ['#openHire','#start','#stop','#tick','#approveStaffing','#rejectStaffing','#saveProfile','#saveGrant','#newTalent','#registerSkill','#bindMember','#registerType','#registerRole']){
  const button=$(selector);if(button)button.hidden=true;
 }
 $('#submitProductRequest').hidden=!document.body.classList.contains('lab-intake');

}
function syncChatViewport(){
 const body=document.body,v=window.visualViewport;
 if(!['work-chat','office'].includes(body.dataset.consoleView)||!v||v.scale!==1||!Number.isFinite(v.height)||v.height<=0){
  body.style.removeProperty('--team-visible-height');body.style.removeProperty('--team-visible-top');delete body.dataset.chatKeyboard;return;
 }
 body.style.setProperty('--team-visible-height',Math.floor(v.height)+'px');
 body.style.setProperty('--team-visible-top',Math.max(0,Math.round(v.offsetTop||0))+'px');
 // iOS WKWebView can change both innerHeight and visualViewport height, so
 // their difference alone fails to detect an open keyboard. Focus is the
 // reliable signal for the narrow chat shell; the visible viewport sizes it.
 body.dataset.chatKeyboard=String(matchMedia('(max-width:700px)').matches&&Boolean(document.activeElement?.matches('#workChatDraft,#planRoomDraft')));
}
window.visualViewport?.addEventListener('resize',syncChatViewport);
window.visualViewport?.addEventListener('scroll',syncChatViewport,{passive:true});
window.addEventListener('resize',syncChatViewport);
document.addEventListener('focusin',syncChatViewport);
document.addEventListener('focusout',()=>requestAnimationFrame(syncChatViewport));
// On narrow screens the composer geometry changes when the draft loses focus.
 // Keep focus during the send pointer gesture; otherwise the button can move
 // between pointerdown and click, dropping the intended submit entirely.
 let composerTouch=null,composerManualClick=null;
 const composerAction=target=>target instanceof Element?target.closest('.im-composer button,.work-chat-file button,.work-chat-file a,.work-chat-image-gallery button'):null;
 document.addEventListener('pointerdown',event=>{
  if(event.button!==0||!matchMedia('(max-width:700px)').matches||!document.activeElement?.matches('#workChatDraft,#planRoomDraft'))return;
  const hit=composerAction(event.target);
  if(!hit||hit.disabled)return;
  event.preventDefault();
  if(event.pointerType==='touch')composerTouch={id:event.pointerId,hit,x:event.clientX,y:event.clientY};
 },true);
 document.addEventListener('pointercancel',event=>{if(composerTouch?.id===event.pointerId)composerTouch=null;},true);
 document.addEventListener('pointerup',event=>{
  const press=composerTouch;if(!press||press.id!==event.pointerId)return;composerTouch=null;
  // WKWebView may suppress its compatibility click when pointerdown was
  // prevented. Complete only the actual short same-control touch gesture.
  if(!press.hit.isConnected||press.hit.disabled||composerAction(event.target)!==press.hit||Math.hypot(event.clientX-press.x,event.clientY-press.y)>12)return;
  event.preventDefault();composerManualClick={hit:press.hit,at:performance.now()};press.hit.click();
 },true);
 document.addEventListener('click',event=>{
  const prior=composerManualClick;if(prior&&event.isTrusted&&composerAction(event.target)===prior.hit&&performance.now()-prior.at<600){event.preventDefault();event.stopImmediatePropagation();composerManualClick=null;}
 },true);

function showView(){
 executionWatchDisplay.sync();
 enrollmentReceiptPoll.sync();
 const chatLink=$('[data-view="work-chat"]');if(chatLink)chatLink.hidden=false;
 const leaderLink=$('[data-view="leader"]');if(leaderLink)leaderLink.hidden=true;
 $('#leaderShortcut').hidden=!leadShortcutAvailable()||!picker.value;
 reflectPreview();
 const key=view(), home=key==='dashboard',global=globalView();
 document.body.dataset.consoleView=key;syncChatViewport();
 renderProjectPickerIcon();
 const current=$('#activeProjectName');current.hidden=true;current.textContent='';
 $('#projectScopeBar').hidden=global;renderProjectWorkState(boardProject===$('#project').value?board:null);
 if(key==='people'&&board&&boardProject===picker.value){void updateEmployeeBindingHealth(board);void refreshProjectSecretary();}
 $('#projectListHeadingText').textContent=home?'全部项目概况':'项目列表';
 $('#leaderShortcut').hidden=true;
 const actionCount=board&&boardProject===picker.value?listOwnerActions(board,memberRole).length:0;
 const badge=$('#ownerInboxBadge'),notice=$('#projectActionNotice');
 badge.textContent=String(actionCount);badge.hidden=!actionCount;
 const mobileBadge=$('#mobileInboxBadge');mobileBadge.textContent=String(actionCount);mobileBadge.hidden=!actionCount;
 for(const a of $('#mobileTeamNav').querySelectorAll('a')){if(a.hash==='#'+key)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
 notice.hidden=!actionCount||global||['approvals','overview','work-chat','leader'].includes(key);
 $('#projectActionText').textContent=actionCount+' 项需要你处理';
 for(const a of links){
  if(a.dataset.view===key)a.setAttribute('aria-current','page')
  else a.removeAttribute('aria-current')
 }
 const pageLink=links.find(a=>a.dataset.view===key)
 $('#viewTitle').textContent=pageLink.dataset.title??pageLink.textContent
 $('#dashboardUpdated').hidden=$('#refreshDashboard').hidden=!['dashboard','projects','runtime'].includes(key)
 $('#refresh').hidden=globalView()||!picker.value||Boolean(board&&boardProject===picker.value&&$('#status').dataset.state!=='error')
 const visible=key==='projects'?'dashboard':key
 for(const section of panels)section.hidden=section.dataset.panel!==visible||(!globalView()&&(!board||boardProject!==picker.value))
 $('#advancedRoleDefaults').hidden=key!=='permissions'||boardProject!==picker.value||board?.operatorControls?.saveRoleProfile!==true;
 const officeVisible=key==='office'&&!!board&&boardProject===picker.value;
 if(!officeVisible&&officeWorkspace.isChatOpen()){rememberChatDraft();chatInput.stop();}
 officeWorkspace.sync(officeVisible);if(!officeVisible){officeServiceDialog.close();officeTaskDialog.close();if(officeMode.isActive()){officeStereo.stop();officeStereo.close();}}officeMode.setActive(officeVisible);
 $('#dashboardMetrics').hidden=$('#dashboardAttention').hidden=!home
 if(home)$('#dashboardAttention').hidden=!$('#dashboardAttention').childElementCount
 let note=''
 if(!globalView()){
  if(!panels.some(p=>p.dataset.panel===key))note='此页面将在后续阶段开放。'
  else if(!picker.value)note='请在页面上方「当前项目」选择。'
  else if(!board&&!busy)note='项目数据暂不可用，请点击重试加载。'
 }
 $('#notice').hidden=!note
 $('#notice').textContent=note
}
function clearProject(){
 void secretaryInbox.refreshProject(null);
 officeWorkspace.sync(false);officeTaskDialog.close();if(officeMode.isActive()){officeStereo.stop();officeStereo.close();}officeMode.reset();
 chatInput.stop();rememberChatDraft();
 permissionSettings.close();
 skillReader.close();roleSkillsUI.close();
 if($('#approvalDetails').open)$('#approvalDetails').close();
 ++documentsCycle;closeProjectDocument();
 showTeamDirectory(true);planRoomUI.reset();setMobileChatThread(false);pendingDraft=null;directChatState=null;showTaskTab('execution');
 board=null;boardProject=null;chatMember=null;chatSignature='';chatRosterSignature='';clearTimeout(chatTimer);chatCycle++;hireCounts.clear();pendingHire=[];$('#hireDetails').close();$('#employeeDetail').close();
 for(const panel of panels.filter(p=>!['dashboard','talent','providers','runtime','office','secretary'].includes(p.dataset.panel))){
  for(const el of panel.querySelectorAll('input,textarea'))el.value=el.id==='type'?'development':''
  for(const el of panel.querySelectorAll('select'))if(!['grantKind','taskState','memberState'].includes(el.id))el.replaceChildren();else if(el.id!=='grantKind')el.value=''
  for(const el of panel.querySelectorAll('div[id],p[id],h2[id]'))if(!el.classList.contains('chat-provider-warning')&&!el.querySelector('[id]'))el.replaceChildren()
 }
}
function choose(key,target){
 if(busy)return
 rememberChatDraft();
 picker.value=key
 localStorage.teamProject=key
 clearProject()
 if(target&&view()!==target)location.hash=target
 else navigate()
}
function navigate(){
 if(!workChatVisible())chatInput.stop();
 showView()
 if(leadShortcutAvailable()&&location.hash==='#leader'){const lead=board?.members.find(m=>m.role==='lead');if(lead)chooseWorkMember(lead.id);else setMobileChatThread(true);}
 if(workChatVisible()){void refreshWorkChat();planRoomUI.tick();}
 if(view()==='behavior')void behaviorUI.load();
 if(view()==='knowledge'&&board&&boardProject===picker.value)void loadProjectDocuments();
 if(!ready||busy)return
 if(view()==='providers')void refreshProviderSettings()
 else if(view()==='talent')run(refreshTalent,true)
 else if(view()==='secretary'){void secretaryInbox.refresh();void ceoWorkbench.refresh();}
 else if(globalView())renderProjects()
 else if(picker.value&&boardProject!==picker.value)run(async()=>{await refreshTalent();await refresh();})
}
window.addEventListener('hashchange',navigate)
picker.onchange=()=>{const target=globalView()?'overview':location.hash==='#leader'?'work-chat':undefined;menu(false);choose(picker.value,picker.value?target:undefined);}
let projectSetupEnabled=false;
const label=p=>p.label||p.projectKey||'未命名项目'
function renderProjectPickerIcon(){
 const selected=projects.find(p=>p.projectKey===picker.value);
 const root=$('#projectPickerIcon');
 root.replaceChildren(...(selected?[projectIcon({linked:selected.chatProjectLinked===true})]:[]));
}
function renderProjectWorkspace(b){
 const panel=$('#projectWorkspaceBox'),root=$('#projectWorkspaceGit');
 const current=projects.find(p=>p.projectKey===picker.value),git=formatProjectGit(b.projectGit);
 const isDevelopment=current?.projectKind==='development';
 panel.hidden=!git&&!isDevelopment;root.replaceChildren();
 if(git){
  root.append(node('code',git.directory),node('p','Git 分支：'+git.branch+' · 远端：'+git.remote+(git.commit?' · HEAD '+git.commit:'')));
 }
 if(isDevelopment){
  const selected=current.projectKey,binding=b.projectChatBinding;
  if(b.projectShortCode)root.append(node('p','项目短标识：'+b.projectShortCode));
  if(!git)root.append(node('p','Git 工作目录：尚未配置'));
  root.append(node('p','ChatGPT Project：'+(binding?.providerProjectId?(binding.providerProjectName??binding.providerProjectId):'未关联，当前为本地准备状态')));
  if(binding?.providerProjectId)root.append(node('small','已关联不等于已验证专属记忆，也不会自动继承员工或旧聊天。','muted'));
  if(projectSetupEnabled&&!binding?.providerProjectId){
   const link=node('button','关联现有 ChatGPT Project');link.type='button';
   link.onclick=()=>openStandaloneChatBinding({
    api,onLinked:()=>run(refresh),stillSelected:()=>boardProject===selected&&picker.value===selected,
   });
   root.append(link);
   if(b.automaticChatProject){
    const p=b.chatProvision;if(p)root.append(node('p',p.state==='blocked'?'自动创建未完成：同名或页面状态待核对。':
     '自动创建状态未确认。不会按同名猜测绑定。'));
    const auto=node('button',p?'核对或继续创建':'自动补建并关联');auto.type='button';
    auto.onclick=()=>run(async()=>{
     if(boardProject!==selected||picker.value!==selected)throw Error('项目已改变，请刷新');
     if(!await confirmTeamAction('确认通过 ChatDock 创建独立的 AL '+label(current)+'，仅限项目记忆？'))return;
     await api('provisionStandaloneChatProject');await refresh();
    });
    root.append(auto);
   }
  }
 }

}
function renderProjects(){
 const list=$('#dashboardProjects')
 list.replaceChildren()
 const query=$('#search').value.trim().toLowerCase()
 for(const p of projects.filter(p=>label(p).toLowerCase().includes(query))){
  const tasks=(p.tasks??[]).filter(t=>t.state!=='cancelled')
  const done=tasks.filter(t=>t.state==='completed').length
  const active=tasks.find(t=>['running','working','in_progress','assigned','review','testing'].includes(t.state))
  const staff=p.members??[],count=staff.filter(m=>m.state==='working').length
  const card=node('button',undefined,'project-card')
  const head=node('div',undefined,'card-title')
  const name=node('strong');name.append(projectIdentity(label(p),{linked:p.chatProjectLinked===true}));
  head.append(name,node('span','↗','arrow'))
  const unavailable=p.teamState==='not_connected'?'未连接团队服务':'状态不可用'
  const state=p.unavailable?unavailable:p.projectWorkState?.state==='stopped'?'已停工':p.projectWorkState?.state==='draining'?'收尾中':!staff.length?'未组建团队':count?'工作中':p.scheduler?.automatic?'调度中':'待命'
  const line=node('div',undefined,'line')
  line.append(node('span',state,'pill'+(count?' live':'')),node('small',p.unavailable?'—':staff.length+' 名员工 · '+count+' 人工作中'))
  card.append(head,line)
  const source=formatProjectGit(p.projectGit);
  if(source){card.append(node('code',source.directory),node('small','Git · '+source.branch+' · '+source.remote));}
  else if(p.repository)card.append(node('small',p.repository))
  card.append(node('div',p.unavailable?'暂时无法获取任务':active?.title??(tasks.length>done?'待处理 · '+tasks.find(t=>t.state!=='completed').title:'暂无进行中的任务'),'current'))
  const progress=node('div',undefined,'line')
  progress.append(node('small','任务进度'),node('small',p.unavailable?'—':tasks.length?done+' / '+tasks.length+' 已完成':'暂无任务'))
  const bar=node('progress')
  bar.max=tasks.length||1;bar.value=done
  bar.setAttribute('aria-label',label(p)+' 任务进度')
  card.append(progress,bar)
  card.onclick=()=>choose(p.projectKey,'overview')
  list.append(card)
 }
 if(!list.childElementCount)list.append(node('p',query?'没有匹配的项目':'暂无已注册项目'))
}
$('#search').oninput=renderProjects
const standaloneSetup=bindProjectSetup({api,onCreated:async(p,choice)=>{await refreshDashboard();setupTeams=choice==='template'?{project:p,choice}:null;choose(p,choice==='lead'||choice==='template'?'people':'overview');}});
async function refreshDashboard(){
 const d=await api('dashboard')
 projectSetupEnabled=d.projectSetupEnabled===true;
 standaloneSetup.setEnabled(projectSetupEnabled);
 projects=d.projects??[]
 const requested=new URL(location.href).searchParams.get('project');
 const old=ready?picker.value:projects.some(p=>p.projectKey===requested)?requested:localStorage.teamProject
 picker.replaceChildren(new Option('选择项目',''),...projects.map(p=>new Option(label(p),p.projectKey)))
 if(projects.some(p=>p.projectKey===old))picker.value=old
 else clearProject()
 executionSettings.global(projects,choose);
 const available=projects.filter(p=>!p.unavailable), staff=available.flatMap(p=>p.members||[])
 const alerts=$('#dashboardAttention')
 alerts.replaceChildren()
 let issues=0
 for(const p of projects){
  const items=[[p.attention?.proposals,'待审批方案','approvals'],[p.attention?.acceptance,'待验收报告','approvals'],[p.attention?.reportWork,'待 Leader 汇报','leader'],[p.attention?.productBlocked,'需求执行异常','leader'],[p.attention?.enrollment,'待处理入职异常','leader'],[p.attention?.recovery,'待核对异常','settings'],[p.attention?.staffing,'待审批招聘','approvals'],[p.unavailable?1:0,'状态不可用','settings']]
  for(const [count,text,key] of items)if(count){
   issues+=count
   const b=node('button');b.append(projectIdentity(label(p),{linked:p.chatProjectLinked===true}),document.createTextNode(' · '+text+' '+count+' →'))
   b.onclick=()=>choose(p.projectKey,key)
   alerts.append(b)
  }
 }
 const metrics=$('#dashboardMetrics')
 metrics.replaceChildren()
 const value=n=>projects.length&&!available.length?'—':n
 for(const [key,title,n] of [['projects','项目总数',projects.length],['people','员工总数',value(staff.length)],['active','工作中人数',value(staff.filter(m=>m.state==='working').length)],['alert','需要关注',issues]]){
  const box=node('div',undefined,'metric')
  box.append(navIcon(key),node('small',title),node('b',n))
  metrics.append(box)
 }
 $('#dashboardUpdated').textContent=(available.length!==projects.length?'仅统计可用团队 · ':'')+new Date(d.observedAt??Date.now()).toLocaleTimeString()+' 更新'
 renderProjects()
 ready=true
}
const ceoWorkbench=bindCeoWorkbench({request:teamSession,visible:()=>view()==='secretary'});
const secretaryInbox=bindSecretaryInbox({request:teamSession,confirm:confirmTeamAction});
function refreshProjectSecretary(){const p=projects.find(p=>p.projectKey===picker.value);return secretaryInbox.refreshProject(p?.assistantAvailable===true?p:null);}
$('#refreshDashboard').onclick=()=>run(refreshDashboard).then(navigate)
showView()
run(refreshDashboard).then(navigate)
setInterval(()=>{
 if(!document.hidden&&view()==='dashboard'&&!busy&&!document.activeElement.closest('#dashboardProjects,#dashboardAttention,#project'))run(refreshDashboard,true).then(navigate)
},15000)
setInterval(()=>{
 if(document.hidden||!['overview','office'].includes(view())||busy)return;
 if(officeMode.isActive()&&boardProject===picker.value){
  if(!document.querySelector('dialog[open]')&&!document.activeElement?.closest('#officeChatDrawer textarea,#officeChatDrawer input,#project'))void run(refresh,true);
  return;
 }
 if(view()!=='overview'||!['planned','observing','ready'].includes(board?.autonomousDelivery?.state))return;
 if(document.activeElement?.closest('#overviewDelivery,#project'))return;
 const delivery=board.autonomousDelivery;
 if(delivery.state==='ready'&&delivery.expiresAt>Date.now())return;
 void run(refresh,true);
},12000)

function renderLeadEnrollmentInbox(b){
 const root=$('#leadEnrollmentInbox'),refreshButton=$('#refreshEnrollmentIncidents');
 if(!root||!refreshButton)return;
 refreshButton.disabled=busy||!b.enrollmentIncidentTracking;
 refreshButton.onclick=async()=>{
  const status=$('#enrollmentIncidentSyncStatus');refreshButton.disabled=true;
  try{const result=await api('refreshEnrollmentIncidents');status.textContent='已核对：'+result.changed+' 条变动。未发送聊天或派单。';await refresh();}
  catch{status.textContent='核对失败，未重试会话创建。';}
  finally{refreshButton.disabled=busy||!board?.enrollmentIncidentTracking;}
 };
 root.replaceChildren();
 for(const item of b.leaderEnrollmentInbox??[]){
  const card=node('article',undefined,'lobby-row'),m=b.members.find(m=>m.id===item.memberId);
  card.append(node('strong',(m?.name??'员工')+' · '+item.status.label),node('p',item.status.reason),
   node('small','跟进：'+(b.members.find(m=>m.id===item.leadOwnerId)?.name??'Lead')+' · 下一步：'+item.status.nextAction),
   node('small','事件 '+item.incidentId+' · 版本 '+item.revision));
  const c=item.coordination,delegate=c?.assignee&&b.members.find(m=>m.id===c.assignee);
  card.append(node('small',c?'Lead 已确认':'待 Lead 确认'));
  if(delegate)card.append(node('small',delegate.generation===c.assigneeGeneration?'执行跟进：'+delegate.name+'；责任仍归 Lead':'跟进人会话已更换，需 Lead 重新确认'));
  if(c?.note)card.append(node('p',c.note));
  if(item.status.operationId)card.append(node('code','原操作 '+item.status.operationId));
  root.append(card);
 }
 if(!root.childElementCount)root.append(node('p','暂无已入箱的入职异常。','lobby-hint'));
}


let formalReadPending=false;
setInterval(async()=>{
 if(formalReadPending||busy||document.hidden||!workChatVisible()||!formalChatAvailable()||planRoomUI.selected()||$('#approvalDetails').open||$('#employeeDetail').open)return;
 const project=boardProject;formalReadPending=true;
 try{
  const next=await api('board');
  if(!busy&&boardProject===project&&picker.value===project&&workChatVisible()&&!planRoomUI.selected()&&!$('#approvalDetails').open&&!$('#employeeDetail').open){
   board=next;refreshFormalChat(false);populateApprovals(next);showView();void syncOwnerChat();
  }
 }catch{}finally{formalReadPending=false;}
},8500);




installTeamDialogs();
