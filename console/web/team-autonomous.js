import {bindProjectSetup,formatProjectGit,projectHiringView,openStandaloneChatBinding} from './team-project-setup-ui.js';
import {bindTeamSession} from './team-session.js';
import {renderLeadDraftAction} from './team-lead-draft-ui.js';
import {createPlanRoomView} from './team-plan-room-ui.js';
import {renderProjectPhaseDigest} from './team-plan-execution-ui.js';
import {renderTaskPlanReviews} from './team-plan-review-ui.js';
import {renderEnrollmentStatus,renderOpenEnrollmentIssues} from './team-enrollment-status-ui.js';
import {createBehaviorView} from './team-behavior-ui.js';
import {renderWorkChatMessageBody} from './team-work-chat-files.js';
import {displayRequestTitle,listOwnerActions,listLeadPlanningNext,renderOwnerInbox} from './team-owner-inbox.js';
import {renderAutonomousDelivery} from './team-delivery-ui.js';
const $=s=>document.querySelector(s);
const teamSession=bindTeamSession();
let busy=false,board=null,boardProject=null;
const lines=s=>s.split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
function fillRoles(id,roles){const el=$(id),old=el.value;el.replaceChildren();for(const r of roles){const o=document.createElement('option');o.value=r.role;o.textContent=r.label;el.append(o);}if(roles.some(r=>r.role===old))el.value=old;}
function loadProfile(){const p=board?.roleProfiles?.find(p=>p.role===$('#role').value);$('#responsibilities').value=p?.responsibilities??'';$('#skills').value=(p?.skills??[]).join('\n');$('#capabilities').value=(p?.requestedCapabilities??[]).join('\n');}
async function api(action,fields={}){
 const projectKey=$('#project').value.trim();
 const global=['projectSetupOptions','createStandaloneProject','dashboard','talentCatalog','saveTalent','teamTemplates','saveTeamTemplate'].includes(action);
 if(!global&&!projectKey)throw Error('请选择项目');
 if(!global&&action!=='board'&&boardProject!==projectKey)throw Error('请先加载当前项目');
 return teamSession(global?{action,...fields}:{projectKey,action,...fields});
}
function render(id,rows,format){
 const parent=$(id);parent.replaceChildren();
 for(const row of rows??[]){const card=document.createElement('article');card.textContent=format(row);parent.append(card);}
 if(!parent.childNodes.length)parent.textContent='暂无记录';
}
async function refresh(){
 const p=$('#project').value.trim();const b=await api('board');if(p!==$('#project').value.trim())throw Error('项目已改变，请刷新');board=b;boardProject=p;
 $('#currentName').textContent=$('#project').selectedOptions[0].textContent;
 $('#summary').textContent=(b.members.length?b.members.length+' 名员工':'未组建团队')+' · '+b.tasks.length+' 项任务';
 $('#projectType').textContent=b.projectType??'development';fillRoles('#role',b.roles??[]);loadProfile();render('#roles',b.roles,r=>r.role+' · '+r.label);
 render('#grantInventory',b.capabilityGrants,g=>[g.kind,g.subject,'r'+g.revision,g.capabilities.join(', ')||'已撤销'].join(' · '));fillGrantSubjects();
 render('#skillInventory',b.skills,s=>[s.id,s.version,s.active?'已启用':'未启用'].join(' · '));
 fillRoles('#bindMemberId',(b.members??[]).filter(m=>['unbound','idle'].includes(m.state)&&!m.task_id).map(m=>({role:m.id,label:m.name+' / g'+m.generation})));
 renderMembers(b);renderHire(b);
 renderOpenEnrollmentIssues({container:$('#enrollmentIssues'),members:b.members??[],node});
 const memberName=id=>b.members?.find(m=>m.id===id)?.name??id;
 render('#readiness',b.readiness?.checks,c=>c.id+' · '+(c.configured?'已配置':'未配置'));
 $('#schedulerState').textContent='自动调度：'+(b.scheduler?.automatic?'运行中':'已停止')+' · 当前：'+(b.scheduler?.state??'未知');
 $('#responseMode').textContent='响应保护：'+(b.responseProtectionEnabled?'启用':'未启用')+' · 自动消息：'+(b.messageDeliveryEnabled?'启用':'未启用');
 render('#onboarding',b.onboarding,o=>[memberName(o.memberId),'g'+o.generation,o.ready?'入职已确认':'待入职确认'].join(' · '));
 render('#responseLanes',b.responseLanes,l=>[memberName(l.member),l.kind,l.state].join(' · '));
 renderOrganization(b);renderKnowledge(b);
 render('#staffingRequests',b.staffingRequests,r=>[memberName(r.requester),r.role,'×'+r.count,r.state,r.reason].join(' · '));
 fillRoles('#staffingId',(b.staffingRequests??[]).filter(r=>r.state==='pending').map(r=>({role:r.id,label:r.role+' ×'+r.count})));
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
 finally{busy=false;$('#project').disabled=false;buttons.forEach((b,i)=>b.disabled=previous[i]);if(board)renderHire(board);$('#newTalent').disabled=!talentAvailable;showView();if(view()==='work-chat')planRoomUI.tick();}
}
$('#refresh').onclick=()=>run(async()=>{await refreshTalent();await refresh();});
for(const action of ['start','stop','tick'])$('#'+action).onclick=()=>run(async()=>{await api(action);await refresh();});

$('#role').onchange=loadProfile;
$('#registerType').onclick=()=>run(async()=>{await api('registerProjectType',{type:$('#type').value.trim()});await refresh();});
$('#registerRole').onclick=()=>run(async()=>{await api('registerRole',{role:$('#roleKey').value.trim(),label:$('#roleLabel').value.trim()});await refresh();});
$('#saveProfile').onclick=()=>run(async()=>{if(boardProject!==$('#project').value.trim())throw Error('请先刷新项目');const role=$('#role').value;const old=board?.roleProfiles?.find(p=>p.role===role);await api('saveRoleProfile',{role,profile:{expectedRevision:old?.revision??0,responsibilities:$('#responsibilities').value,skills:lines($('#skills').value),requestedCapabilities:lines($('#capabilities').value)}});await refresh();});

const skillIdentity=()=>({id:$('#skillId').value.trim(),version:$('#skillVersion').value.trim()});
$('#registerSkill').onclick=()=>run(async()=>{await api('registerSkill',{...skillIdentity(),content:$('#skillContent').value});await refresh();});
$('#approveSkill').onclick=()=>run(async()=>{if(boardProject!==$('#project').value.trim())throw Error('请先刷新项目');if(!confirm('确认启用 '+boardProject+' 的 '+skillIdentity().id+' / '+skillIdentity().version+'？'))return;await api('approveSkill',skillIdentity());await refresh();});

function selectedGrant(){return board?.capabilityGrants?.find(g=>g.kind===$('#grantKind').value&&g.subject===$('#grantSubject').value);}
function loadGrant(){ $('#grantCapabilities').value=(selectedGrant()?.capabilities??[]).join('\n'); }
function fillGrantSubjects(){
 const kind=$('#grantKind').value,el=$('#grantSubject'),old=el.value;
 const rows=kind==='project'? [{role:boardProject,label:boardProject}]:kind==='task'?(board?.tasks??[]).map(t=>({role:t.id,label:t.title})):(board?.members??[]).filter(m=>m.generation>0).map(m=>({role:m.id+':'+m.generation,label:m.name+' / g'+m.generation}));
 fillRoles('#grantSubject',rows);loadGrant();
}
$('#grantKind').onchange=fillGrantSubjects;
$('#grantSubject').onchange=loadGrant;
$('#saveGrant').onclick=()=>run(async()=>{
 if(!boardProject||boardProject!==$('#project').value.trim())throw Error('请先刷新项目');
 const kind=$('#grantKind').value,subject=$('#grantSubject').value,capabilities=lines($('#grantCapabilities').value);
 if(!subject)throw Error('请选择授权目标');
 if(!confirm('确认修改 '+boardProject+' / '+kind+' / '+subject+' 的权限：'+(capabilities.join(', ')||'全部撤销')+'？'))return;
 await api('saveCapabilityGrant',{grant:{kind,subject,expectedRevision:selectedGrant()?.revision??0,capabilities}});await refresh();
});

$('#bindMember').onclick=()=>run(async()=>{
 if(!boardProject||boardProject!==$('#project').value.trim())throw Error('请先刷新项目');
 const member=board.members.find(m=>m.id===$('#bindMemberId').value);
 const sessionKey=$('#bindSessionKey').value.trim();
 if(!member||!sessionKey)throw Error('请选择员工并输入已授权会话标识');
 if(!confirm('确认绑定 '+boardProject+' / '+member.name+'？'))return;
 try{await api('bindMember',{memberId:member.id,sessionKey,expectedGeneration:member.generation});}finally{$('#bindSessionKey').value='';}
 await refresh();
});

for(const [id,approve] of [['approveStaffing',true],['rejectStaffing',false]])$('#'+id).onclick=()=>run(async()=>{
 if(boardProject!==$('#project').value.trim())throw Error('请先刷新项目');
 const request=board?.staffingRequests?.find(r=>r.id===$('#staffingId').value&&r.state==='pending');
 if(!request)throw Error('请选择待审批申请');
 if(!confirm((approve?'批准':'拒绝')+' '+request.role+' ×'+request.count+'？'))return;
 await api('decideStaffing',{id:request.id,approve});await refresh();
});

const iconPaths={
 talent:'M5 3h14v18H5z M9 8h6 M9 12h6 M9 16h4',projects:'M3 6h7l2 2h9v12H3z M3 10h18',
 knowledge:'M12 6 Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 leader:'M4 4h16v12H9l-5 4zM8 9h8M8 12h5',
 history:'M3 10a9 9 0 1 1 1 7M3 4v6h6M12 7v6l4 2',
 skills:'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z',
 providers:'M5 5h14v14H5zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3M9 9h6v6H9z',
 roles:'M5 3h14v18H5zM9 8h6M9 12h6M9 16h4',
 active:'M2 12h5l3-8 4 16 3-8h5',alert:'M12 3L2 21h20ZM12 9v5m0 3v.2',
 refresh:'M20 10A8 8 0 1 0 19 17M20 4v6h-6',
 moon:'M21 13a9 9 0 0 1-10-10A9 9 0 1 0 21 13Z',
 sun:'M12 7a5 5 0 1 0 .01 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 dashboard:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',overview:'M3 10l9-7 9 7v11H3z M9 21v-8h6v8',tasks:'M9 6h12 M9 12h12 M9 18h12 M3 6h2 M3 12h2 M3 18h2',people:'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 4a4 4 0 0 1 0 7 M20 21v-2a4 4 0 0 0-3-4',organization:'M9 3h6v6H9z M3 15h6v6H3z M15 15h6v6h-6z M12 9v3H6v3 M12 12h6v3',messages:'M3 4h18v13H9l-6 4z',settings:'M4 7h16 M4 17h16 M8 4v6 M16 14v6',permissions:'M12 3l8 4v6c0 4-8 8-8 8s-8-4-8-8V7z M9 12l2 2 4-4',runtime:'M3 12h4l3-7 4 14 3-7h4'};
function navIcon(name){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','nav-icon');svg.setAttribute('aria-hidden','true');p.setAttribute('d',iconPaths[name]??iconPaths.dashboard);p.setAttribute('fill','none');p.setAttribute('stroke','currentColor');p.setAttribute('stroke-width','1.6');p.setAttribute('stroke-linecap','round');p.setAttribute('stroke-linejoin','round');svg.append(p);return svg;}
for(const a of document.querySelectorAll('[data-view]'))a.prepend(navIcon(a.dataset.view));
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
  body.append(node('p',t.english),node('p','标识：'+t.role),node('p',t.responsibilities),node('p',t.readinessNote??'标准职业 · 项目可独立配置 Skills 与权限。'));
  for(const s of t.specialties??[]){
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
 for(const t of talent){const card=talentCard(t),detail=node('button',t.builtin?'职业详情':'查看 / 编辑');detail.onclick=()=>showTalent(t);const edit=node('button',t.builtin?'复制为自定义模板':'编辑模板');edit.disabled=!talentAvailable;edit.onclick=()=>editTeamTemplate(t);card.append(detail);if(t.recruitment!=='consultation_only')card.append(edit);root.append(card);}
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
function renderEmployeeChat(body,m){
 const projectKey=boardProject,section=node('section'),status=node('p','正在查询会话…'),url=node('input'),save=node('button','登记已有会话');
 section.append(node('h3','AI 会话'),status);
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
   if(configured){projectUrl.value='https://chatgpt.com/g/'+configured.providerProjectId;prefix.value=configured.projectName;projectUrl.disabled=prefix.disabled=configure.disabled=true;summary.textContent='项目 ChatGPT 已关联';mappingStatus.textContent='当前关联已锁定，避免员工会话跨项目。';}
   else{mapping.open=true;mappingStatus.textContent='请先关联项目，再登记员工会话。';}
   const row=rows.find(c=>c.memberId===m.id&&c.generation===(m.state==='unbound'?m.generation+1:m.generation));
   status.textContent=row?row.desiredTitle+' · '+(row.state==='pending_verification'?(row.verifiedAt?'曾通过会话核查 · 尚未入职':'待身份验证'):row.state):'尚未登记会话';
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
const taskLabels={ready:'待处理',assigned:'已分配',running:'进行中',review:'待验收',completed:'已完成',blocked:'阻塞',cancelled:'已取消'};
$('#taskSearch').oninput=$('#taskState').onchange=()=>{if(board)renderTaskBoard(board);};
function renderTaskBoard(b){
 renderTaskPlanReviews($('#taskPlanReviews'),b,{activate:(plan,release)=>{
  if(release&&!confirm('允许调度这批定稿任务？如果调度器正在运行，符合依赖和人员条件的任务可以开始。'))return;
  void run(async()=>{await api(release?'releaseFinalizedTaskPlan':'stageFinalizedTaskPlan',{
   id:plan.requestId,requestRevision:plan.requestRevision,version:plan.version,...(release?{confirm:true}:{})
  });await refresh();});
 }});
 const pending=(b.productRequests??[]).filter(r=>['submitted','proposed','revision_requested','clarification_requested'].includes(r.state)).length;
 $('#taskIntakeStatus').textContent=pending?pending+' 条需求仍在 Leader 办公室等待方案或批准。需求确认后，Lead 才能发起分工讨论。':'工作计划与已创建的执行任务分开显示。';

 const metrics=$('#taskMetrics'),root=$('#tasks');metrics.replaceChildren();root.replaceChildren();
 for(const [label,states] of [['待处理',['ready','assigned']],['进行中',['running']],['待验收',['review']],['已完成',['completed']]]){
  const card=node('article',undefined,'team-metric');card.append(node('small',label),node('strong',String(b.tasks.filter(t=>states.includes(t.state)).length)));metrics.append(card);
 }
 const query=$('#taskSearch').value.trim().toLowerCase(),state=$('#taskState').value;
 const filtered=b.tasks.filter(t=>(!state||t.state===state)&&(!query||t.title.toLowerCase().includes(query))).sort((a,b)=>b.priority-a.priority||b.createdAt-a.createdAt);
 for(const t of filtered){
  const card=node('details',undefined,'team-task-card'),head=node('summary'),owner=b.members.find(m=>m.id===(t.memberId??t.hierarchicalPlan?.memberId)||m.task_id===t.id);
  head.append(node('strong',t.title),node('span',t.executionHold===true?'等待开工':(taskLabels[t.state]??t.state),'pill'));card.append(head);
  const line=node('div',undefined,'team-task-owner');if(owner)line.append(employeeAvatar(owner.role),node('span',owner.name));else line.append(node('small','暂无当前负责人'));
  if(t.hierarchicalPlan?.path?.length)card.append(node('small',t.hierarchicalPlan.path.map(p=>p.title).join(' / ')));
  card.append(line,node('p','需求：'+(t.requirements??'暂无')),node('p','验收标准：'+(Array.isArray(t.acceptance)?t.acceptance.join('；'):'暂无')),node('p','依赖任务：'+((t.dependencies??[]).map(id=>{const d=b.tasks.find(x=>x.id===id);return d?d.title+'（'+(taskLabels[d.state]??d.state)+'）':id;}).join('；')||'无')),node('small','优先级 '+(t.priority??0)+' · 版本 '+t.revision+' · '+new Date(t.updatedAt??t.createdAt).toLocaleString()));if(t.evidenceId)card.append(node('p','验收凭证：'+t.evidenceId));root.append(card);
 }
 if(!root.childElementCount)root.append(node('p',b.tasks.length?'没有符合筛选条件的任务':'暂无任务。请先与 Leader 沟通项目目标。'));
}
$('#checkChatDock').onclick=()=>run(async()=>{
 const result=await api('chatdockStatus');
 $('#chatDockStatus').textContent=!result.configured?'未配置 Provider Token':result.reachable?(result.compatible?(result.ready?(result.instantSelectionSupported?'已连接 · 支持 Instant 选择（待实际验证）':'已连接 · 未声明 Instant 选择能力'):'已连接 · 等待授权账号就绪'):'已连接 · Provider 版本不兼容'):'已配置 · 连接或授权检查失败';
});
function renderKnowledge(b){
 const root=$('#knowledgeCards');root.replaceChildren();
 for(const label of ['项目约定','技术决策','验证过的做法']){
  const group=node('article',undefined,'knowledge-group');
  group.append(node('h3',label),node('p','尚未接通项目知识沉淀'));root.append(group);
 }
}
function renderOrganization(b){
 const root=$('#organization');root.replaceChildren();
 const members=b.members??[],edges=b.organization??[],byId=new Map(members.map(m=>[m.id,m]));
 const owner=node('div',undefined,'org-owner');owner.append(node('strong','Product Owner'),node('small','项目目标与决策'));root.append(owner);
 const parent=new Map();
 for(const m of members){
  const e=edges.find(e=>e.subordinate===m.id&&e.kind==='reporting'&&e.scope==='project'&&byId.has(e.superior));
  if(e)parent.set(m.id,e.superior);
 }
 const rendered=new Set();
 function branch(m){
  rendered.add(m.id);
  const group=node('div',undefined,'org-branch'),card=node('article',undefined,'org-card'),head=node('div',undefined,'org-head');
  head.append(employeeAvatar(m.role),node('strong',m.name));card.append(head,node('small',m.role));
  const direct=parent.get(m.id);
  for(const [label,names] of [['直属上级',[direct?byId.get(direct).name:'Product Owner']],['直属下级',members.filter(x=>parent.get(x.id)===m.id).map(x=>x.name)],['其他汇报',edges.filter(e=>e.subordinate===m.id&&!(e.kind==='reporting'&&e.scope==='project')).map(e=>byId.get(e.superior)?.name??e.superior)]]){
   const line=node('div',undefined,'org-relation');line.append(node('small',label),node('span',names.join('、')||'—'));card.append(line);
  }
  const edit=node('button','调整直属上级');
  edit.onclick=()=>{
   const dialog=node('dialog'),select=node('select'),save=node('button','确认修改'),cancel=node('button','取消');
   const ownerOption=node('option','Product Owner');ownerOption.value='';select.append(ownerOption);
   for(const other of members.filter(x=>x.id!==m.id)){const option=node('option',other.name+' · '+other.role);option.value=other.id;select.append(option);}
   select.value=direct??'';
   const project=boardProject;
   save.onclick=()=>run(async()=>{if(boardProject!==project||$('#project').value.trim()!==project)throw Error('项目已改变');await api('setDirectSuperior',{subordinate:m.id,superior:select.value||null});dialog.close();await refresh();});
   cancel.onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});
   dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
   dialog.append(node('h2','调整 '+m.name+' 的直属上级'),select,save,cancel);document.body.append(dialog);dialog.showModal();
  };
  card.append(edit);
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
const behaviorUI=createBehaviorView({api,getBoard:()=>board,isActive:()=>view()==='behavior'&&!!boardProject&&boardProject===picker.value});
function renderOverview(b){
 const root=$('#overviewMetrics');root.replaceChildren();
 for(const [label,n] of [['项目员工',b.members.length],['工作中',b.members.filter(m=>m.state==='working').length],['待验收',b.tasks.filter(t=>t.state==='review').length],['已完成',b.tasks.filter(t=>t.state==='completed').length]]){
  const card=node('article',undefined,'team-metric');card.append(node('small',label),node('strong',String(n)));root.append(card);
 }
 const name=id=>b.members.find(m=>m.id===id)?.name??'未分配';
 const title=t=>t.title+' · '+name(t.memberId??b.members.find(m=>m.task_id===t.id)?.id)+' · '+(taskLabels[t.state]??t.state);
 render('#overviewPeople',b.members,m=>m.name+' · '+(memberState[m.state]??'未知')+' · '+(b.tasks.find(t=>t.id===m.task_id)?.title??'暂无当前任务'));
 render('#overviewActive',b.tasks.filter(t=>t.executionHold!==true&&['ready','assigned','running','review'].includes(t.state)),title);
 render('#overviewDone',[...b.tasks.filter(t=>t.state==='completed').sort((a,b)=>(b.updated_at??0)-(a.updated_at??0)).slice(0,8)],title);
 renderAutonomousDelivery($('#overviewDelivery'),b.autonomousDelivery,{approve:scope=>{
  void run(async()=>{await api('beginAutonomousDelivery',scope);await refresh();});
 }});
 renderProjectPhaseDigest($('#overviewPlanProgress'),b);
 renderTeamActivity(b);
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
  const card=node('article',undefined,'team-task-card');card.append(node('small',new Date(r.created_at).toLocaleString()+' · '+labels[r.state]),node('p',r.body));
  const pending=q?.pending.find(x=>x.id===r.id&&x.revision===r.revision);
  if(pending){const labels={pending:'待投递',reserved:'已预约响应通道',running:'正在处理，等待完成确认',uncertain:'投递结果不确定，禁止自动重发',settled:'响应已结束，尚未提交方案',cancelled:'发送前取消，待恢复'};card.append(node('small',labels[pending.deliveryState]??'未知状态'));if(pending.executionId)card.append(node('small','执行记录：'+pending.executionId));}
  if(b.ownerLeadProposalEnabled){
   const pending=b.ownerLeadPending?.find(x=>x.id===r.id&&x.revision===r.revision);
   const check=pending?.operationId&&pending.state!=='reserved';
   const button=pending?node('button',check?'核对 Lead 回执':'送给 Lead'):null;
   if(button){
    button.type='button';
    button.onclick=()=>run(async()=>{
     await api(check?'reconcileOwnerLeadProposal':'sendOwnerLeadProposal',{id:r.id,expectedRevision:r.revision,
      ...(check?{operationId:pending.operationId}:{})});await refresh();
    });
    card.append(button);
   }
   if(!b.manualLeadReview)for(const d of r.dialogue??[])card.append(node('strong',d.kind==='question'?'Lead 追问':'你的补充'),node('p',d.body));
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
   for(const d of r.dialogue??[])card.append(node('strong',d.kind==='question'?'Leader 追问':'你的补充'),node('p',d.body));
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
  if(r.proposal)card.append(node('strong','Leader 方案'),node('p',r.proposal));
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
  if(r.state==='proposed')for(const [label,approve] of [[b.manualLeadReview?'确认方案（暂不派单）':'批准方案',true],['要求修改',false]]){const btn=node('button',label,approve?'primary':undefined);btn.onclick=()=>run(async()=>{await api('decideProductRequest',{id:r.id,expectedRevision:r.revision,approve});closeDetails();await refresh();});card.append(btn);}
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
const workEnabled=()=>document.body.classList.contains('lab-work-chat');
const imEnabled=()=>document.body.classList.contains('lab-unified-im');
const approvalLabel=s=>({submitted:'待送给 Leader',revision_requested:'待修改',clarification_requested:'等你补充',proposed:'待审批',approved:'已确认',pending:'待审批',rejected:'已拒绝'})[s]??s;
function approvalCard(row,kind,source){
 const button=node('button',undefined,'im-approval-card');
 button.type='button';
 const title=kind==='hire'?'招聘审批 · '+memberRole(row.role):displayRequestTitle(row.body);
 button.append(node('strong',title),node('small',approvalLabel(row.state)),node('span','查看详情 →'));
 button.onclick=()=>{
  if(!boardProject||$('#project').value!==boardProject)return;
  $('#approvalTitle').textContent=title;
  const root=$('#approvalBody');root.replaceChildren();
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
 renderOwnerInbox($('#ownerInbox'),items,{node,open,showAll});
 renderOwnerInbox($('#approvalPending'),items,{node,open,showAll,limit:items.length});
 const planningRoot=$('#leadPlanningNext');
 planningRoot.hidden=!planning.length;
 if(planning.length)renderOwnerInbox(planningRoot,planning,{node,open,limit:planning.length,title:'Lead 分工下一步'});
 const pending=new Set(items.map(({kind,row})=>kind+':'+row.id));
 const history=[...(b.productRequests??[]).filter(r=>['approved','revision_requested','rejected'].includes(r.state)).map(r=>[r,'proposal']),
  ...(b.staffingRequests??[]).filter(r=>r.state!=='pending').map(r=>[r,'hire'])];
 const root=$('#approvalHistory');root.replaceChildren();
 for(const [r,kind] of history)if(!pending.has(kind+':'+r.id))root.append(approvalCard(r,kind,b));
 if(!root.childElementCount)root.append(node('p','暂无历史记录。','owner-inbox-empty'));
}
$('#closeApproval').onclick=()=>$('#approvalDetails').close();
const workMessages=$('#workChatMessages');
const planRoomUI=createPlanRoomView({api,active:()=>view()==='work-chat'&&!!boardProject&&boardProject===picker.value,
 getBoard:()=>board,directEnabled:workEnabled,roleLabel:memberRole});
function chooseWorkMember(id){planRoomUI.direct();chatMember=id;chatSignature='';$('#workChatDraft').value='';void refreshWorkChat();}
async function refreshWorkChat(){
 clearTimeout(chatTimer);
 if(planRoomUI.selected()||!workEnabled()||view()!=='work-chat'||!boardProject||boardProject!==picker.value)return;
 const cycle=++chatCycle;
 try{
  const state=await api('labWorkChatList',chatMember?{memberId:chatMember}:{});
  if(cycle!==chatCycle||view()!=='work-chat')return;
  if(!chatMember&&state.members.length){chatMember=state.members[0].id;return void refreshWorkChat();}
  const selected=state.members.find(m=>m.id===chatMember);
  $('#workChatTitle').textContent=selected?selected.name+' · '+(memberRole(selected.role)):'暂无已绑定员工';
  const rosterSignature=JSON.stringify([chatMember,state.members]);
  if(rosterSignature!==chatRosterSignature){
  chatRosterSignature=rosterSignature;
  const list=$('#workChatPeople');list.replaceChildren();
  for(const m of state.members){
   const button=node('button',undefined,'im-contact');
   const title=node('span');title.append(node('strong',m.name),node('small',memberRole(m.role)));button.append(employeeAvatar(m.role),title);
   button.type='button';button.setAttribute('aria-pressed',String(m.id===chatMember));
   button.onclick=()=>{if(m.id!==chatMember||planRoomUI.selected())chooseWorkMember(m.id);};list.append(button);
  }
  }
  const signature=JSON.stringify(state.messages);
  if(signature!==chatSignature){
   chatSignature=signature;workMessages.replaceChildren();
   for(const row of state.messages){
    const bubble=(who,body,cls)=>{const b=node('article',undefined,'work-chat-bubble '+cls);b.append(node('strong',who));renderWorkChatMessageBody(b,body,node);workMessages.append(b);};
    bubble(row.from+' · 项目负责人',row.body,'owner');
    if(row.reply)bubble(row.to+' · '+memberRole(row.role),row.reply,'employee');
    else workMessages.append(node('small',({queued:state.busy?'等待投递':'投递未确认，请查终端，不要重发',sending:state.busy?'已开始投递，等待回复':'投递结果待核对，不要重发',not_sent:'未发送，请先检查终端',uncertain:'投递结果待核对，不要重发'})[row.state]??'等待状态确认'));
   }
   workMessages.scrollTop=workMessages.scrollHeight;
  }
  const cards=$('#workChatCards');
  if(imEnabled()&&selected?.role==='lead'){
   const signature=JSON.stringify(state.approvals??{});
   if(cards.dataset.key!==signature){
    cards.dataset.key=signature;cards.replaceChildren();
    const sources={manualLeadReview:true,...(state.approvals??{})};
    for(const row of sources.productRequests??[])cards.append(approvalCard(row,'proposal',sources));
    for(const row of sources.staffingRequests??[])cards.append(approvalCard(row,'hire',sources));
   }
   const last=state.messages.filter(m=>m.state==='complete').at(-1);
   const old=cards.querySelector('[data-promotion]');if(old)old.remove();
   if(last&&!state.busy){
    const plan=node('button','请 Lead 将上条消息整理为方案');plan.dataset.promotion='true';
    plan.onclick=async()=>{plan.disabled=true;try{await api('labImPlan',{messageId:last.id});await refreshWorkChat();}
     catch(e){$('#workChatStatus').textContent=e.message;}};cards.prepend(plan);
   }
  }else{cards.replaceChildren();cards.dataset.key='';}
  $('#workChatSend').disabled=!selected||state.busy||chatSending;
  $('#workChatStatus').textContent=state.busy?'有一条消息正在处理…':'';
 }catch(e){if(cycle===chatCycle){$('#workChatSend').disabled=true;$('#workChatStatus').textContent='读取工作聊天失败：'+e.message;}}
 finally{if(cycle===chatCycle&&view()==='work-chat')chatTimer=setTimeout(refreshWorkChat,2200);}
}
function memberRole(role){return ({lead:'技术负责人',developer:'开发工程师',qa:'测试',devops:'运维'})[role]??role;}
$('#workChatForm').onsubmit=async e=>{
 e.preventDefault();if(chatSending||!chatMember||$('#workChatSend').disabled)return;
 const box=$('#workChatDraft'),body=box.value.trim();
 if(!body)return;
 chatSending=true;$('#workChatSend').disabled=true;
 if(pendingDraft?.memberId!==chatMember||pendingDraft?.body!==body)pendingDraft={memberId:chatMember,id:crypto.randomUUID(),body};
 try{await api('labWorkChatSend',pendingDraft);box.value='';pendingDraft=null;}
 catch(err){chatSending=false;$('#workChatSend').disabled=false;$('#workChatStatus').textContent='未确认发送：'+err.message;return;}
 chatSending=false;await refreshWorkChat();
};
function renderTeamActivity(b){
 const name=id=>b.members.find(m=>m.id===id)?.name??'历史员工';
 const types={question:'提问',answer:'回复',update:'更新',notice:'通知',handoff:'交接'};
 const messages=$('#teamMessageRows');messages.replaceChildren();
 for(const m of (b.recentMessages??[]).slice(0,12)){
  const row=node('article',undefined,'team-message-row'),info=node('div');
  info.append(node('strong',name(m.sender)+' → '+name(m.recipient)),
   node('small',(types[m.type]??'项目通信')+' · '+new Date(m.created_at).toLocaleString()));
  row.append(info,node('span',m.ack_at?'已确认':'未确认','pill'));messages.append(row);
 }
 if(!messages.childElementCount)messages.append(node('p',b.messageDeliveryEnabled?'暂无项目员工通信记录':'暂无正式员工通信；员工投递未接通。'));
 const waits=b.messageWaits??[];
 $('#messageWaits').replaceChildren();
 if(waits.length)render('#messageWaits',waits,w=>'等待回复：'+name(w.waiter)+' → '+name(w.recipient)+' · '+new Date(w.deadline).toLocaleString());
}
function renderMembers(b){
 const root=$('#members');root.className='talent-grid';root.replaceChildren();
 for(const m of b.members??[]){
  const r=talent.find(t=>t.role===m.role),roleLabel=r?.label??b.roles?.find(t=>t.role===m.role)?.label??m.role;
  const card=node('article',undefined,'talent-card');
  card.append(employeeAvatar(m.role),node('strong',m.name),node('small',roleLabel),node('span',memberState[m.state]??m.state,'pill'),node('p',b.tasks?.find(t=>t.id===m.task_id)?.title??'暂无当前任务','employee-current-task'));
  const binding=m.chatBinding, line=node('div',undefined,'employee-binding');
  const labels={bound:'已绑定',pending:'待验证',unbound:'未绑定',unknown:'绑定待核对'};
  line.append(node('span',labels[binding?.state]??'绑定待核对','pill'));
  let link=null;
  if(binding?.state==='bound'&&/^https:\/\/chatgpt\.com\/g\/g-p-[0-9a-f]{32}\/c\/[0-9a-f-]{36}$/.test(binding.url??'')){
   link=node('a',binding.title||'打开会话');link.href=binding.url;link.target='_blank';link.rel='noopener noreferrer';
  }else if(binding?.title)link=node('small',binding.title);
  if(link)line.append(link);
  card.append(line);
  const leadName=id=>b.members?.find(x=>x.id===id)?.name;
  renderEnrollmentStatus({m,container:card,node,leadName});
  const detail=node('button','员工详情');detail.onclick=()=>{
   if(busy)return;$('#employeeDetailTitle').textContent=m.name;
   const body=$('#employeeDetailBody'),profile=b.roleProfiles?.find(p=>p.role===m.role);
   body.replaceChildren(employeeAvatar(m.role),node('p','职业：'+roleLabel),node('p','状态：'+(memberState[m.state]??m.state)),node('p','职责：'+(profile?.responsibilities??'未配置')),node('p','Skills：'+((profile?.skills??[]).join('、')||'未配置')),node('p','当前任务：'+(b.tasks?.find(t=>t.id===m.task_id)?.title??'暂无')));
   renderEnrollmentStatus({m,container:body,node,leadName,expanded:true});
   renderEmployeeChat(body,m);
   $('#employeeDetail').showModal();
  };
  const actions=node('div',undefined,'employee-actions');actions.append(detail);
  if(workEnabled()&&binding?.state==='bound'){
   const chat=node('button','发消息');chat.onclick=()=>{chooseWorkMember(m.id);location.hash='work-chat';};actions.append(chat);
  }
card.append(actions);root.append(card);
 }
 if(!root.childElementCount)root.append(node('p',hiringView().emptyText));
}
function capacity(b){return Math.max(0,(b.staffingCapacity?.max??12)-(b.staffingCapacity?.reserved??0)-b.members.length);}
function hireTotal(){return [...hireCounts.values()].reduce((a,b)=>a+b,0);}
function hiringView(){return projectHiringView(projects.find(p=>p.projectKey===boardProject));}
function renderHire(b){
 const root=$('#hireCards');root.replaceChildren();
 const hiring=hiringView(),open=$('#openHire');
 const preview=document.body.classList.contains('lab-preview');
 open.hidden=groupHire.hidden=preview||!hiring.available;
 open.disabled=!hiring.available||!talentAvailable;
 groupHire.disabled=!hiring.available;
 const notice=$('#projectHiringNotice');
 notice.replaceChildren();notice.hidden=hiring.available;
 if(!hiring.available){
  if($('#hireDetails').open&&!busy)$('#hireDetails').close();
  notice.append(node('p',hiring.details));
  if(hiring.parentProjectKey){
   const parent=projects.find(p=>p.projectKey===hiring.parentProjectKey);
   if(parent){
    const go=node('button','前往 '+label(parent)+' · 员工管理');
    go.type='button';go.onclick=()=>choose(parent.projectKey,'people');notice.append(go);
   }
  }
  return;
 }
 const total=hireTotal(),available=capacity(b);
 for(const r of talent){
  const card=talentCard(r),controls=node('div',undefined,'hire-controls'),minus=node('button','−'),plus=node('button','＋'),count=node('span',String(hireCounts.get(r.role)??0));
  minus.type=plus.type='button';minus.setAttribute('aria-label','减少'+r.label);plus.setAttribute('aria-label','增加'+r.label);
  const max=r.recruitment==='consultation_only'?0:r.role==='lead'?(b.members.some(m=>m.role==='lead')?0:1):10;
  const change=delta=>{if(busy||pendingHire.length)return;hireCounts.set(r.role,Math.max(0,Math.min(max,(hireCounts.get(r.role)??0)+delta)));renderHire(b);};
  minus.disabled=busy||!!pendingHire.length||!(hireCounts.get(r.role)??0);
  plus.disabled=busy||!!pendingHire.length||total>=available||(hireCounts.get(r.role)??0)>=max;minus.onclick=()=>change(-1);plus.onclick=()=>change(1);controls.append(minus,count,plus);card.append(controls);root.append(card);
 }
 $('#hireTotal').textContent='计划招聘 '+total+' 人 · 剩余名额 '+available;
 $('#discardHire').hidden=!pendingHire.length;$('#hireBatch').disabled=busy||!talentAvailable||total===0;$('#hireBatch').textContent=pendingHire.length?'继续未完成招聘':'确认招聘';
}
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
$('#discardHire').onclick=()=>{if(busy||!confirm('放弃尚未确认的招聘计划？已创建的员工不会删除。'))return;pendingHire=[];hireCounts.clear();$('#hireStatus').textContent='';renderHire(board);};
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
const view=()=>imEnabled()&&location.hash==='#leader'?'work-chat':['#messages','#history'].includes(location.hash)?'overview':['#organization','#roles'].includes(location.hash)?'people':links.find(a=>a.hash===location.hash)?.dataset.view||'dashboard'
const globalView=()=>['dashboard','projects','talent'].includes(view())
function menu(open){
 document.body.classList.toggle('drawer',open)
 $('#menu').setAttribute('aria-expanded',String(open))
 $('#shade').hidden=!open
}
$('#menu').onclick=()=>menu(!document.body.classList.contains('drawer'))
$('#shade').onclick=()=>menu(false)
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
 for(const selector of ['#openHire','#start','#stop','#tick','#approveStaffing','#rejectStaffing','#saveProfile','#saveGrant','#newTalent','#registerSkill','#approveSkill','#bindMember','#registerType','#registerRole']){
  const button=$(selector);if(button)button.hidden=true;
 }
 $('#submitProductRequest').hidden=!document.body.classList.contains('lab-intake');

}
function showView(){
 const chatLink=$('[data-view="work-chat"]');if(chatLink)chatLink.hidden=false;
 const leaderLink=$('[data-view="leader"]');if(leaderLink)leaderLink.hidden=imEnabled();
 reflectPreview();
 const key=view(), home=key==='dashboard'
 const actionCount=board&&boardProject===picker.value?listOwnerActions(board,memberRole).length:0;
 const badge=$('#ownerInboxBadge'),notice=$('#projectActionNotice');
 badge.textContent=String(actionCount);badge.hidden=!actionCount;
 notice.hidden=!actionCount||globalView()||['approvals','overview'].includes(key);
 $('#projectActionText').textContent=actionCount+' 项需要你处理';
 for(const a of links){
  if(a.dataset.view===key)a.setAttribute('aria-current','page')
  else a.removeAttribute('aria-current')
 }
 const pageLink=links.find(a=>a.dataset.view===key)
 $('#viewTitle').textContent=pageLink.dataset.title??pageLink.textContent
 $('#dashboardUpdated').hidden=$('#refreshDashboard').hidden=!['dashboard','projects'].includes(key)
 $('#refresh').hidden=globalView()||!picker.value
 const visible=key==='projects'?'dashboard':key
 for(const section of panels)section.hidden=section.dataset.panel!==visible||(!globalView()&&(!board||boardProject!==picker.value))
 $('#dashboardMetrics').hidden=$('#dashboardAttention').hidden=!home
 if(home)$('#dashboardAttention').hidden=!$('#dashboardAttention').childElementCount
 let note=''
 if(!globalView()){
  if(!panels.some(p=>p.dataset.panel===key))note='此页面将在后续阶段开放。'
  else if(!picker.value)note='请在顶部选择项目。'
  else if(!board&&!busy)note='项目数据暂不可用，请刷新项目。'
 }
 $('#notice').hidden=!note
 $('#notice').textContent=note
}
function clearProject(){
 if($('#approvalDetails').open)$('#approvalDetails').close();
 planRoomUI.reset();
 board=null;boardProject=null;chatMember=null;chatSignature='';chatRosterSignature='';clearTimeout(chatTimer);chatCycle++;hireCounts.clear();pendingHire=[];$('#hireDetails').close();$('#employeeDetail').close();
 for(const panel of panels.filter(p=>!['dashboard','talent'].includes(p.dataset.panel))){
  for(const el of panel.querySelectorAll('input,textarea'))el.value=el.id==='type'?'development':''
  for(const el of panel.querySelectorAll('select'))if(!['grantKind','taskState'].includes(el.id))el.replaceChildren();else if(el.id==='taskState')el.value=''
  for(const el of panel.querySelectorAll('div[id],p[id],h2[id]'))if(!el.querySelector('[id]'))el.replaceChildren()
 }
}
function choose(key,target){
 if(busy)return
 picker.value=key
 localStorage.teamProject=key
 clearProject()
 if(target&&view()!==target)location.hash=target
 else navigate()
}
function navigate(){
 showView()
 if(imEnabled()&&location.hash==='#leader'){planRoomUI.direct();chatMember=board?.members.find(m=>m.role==='lead')?.id??'lab-lead';chatSignature='';}
 if(view()==='work-chat'){void refreshWorkChat();planRoomUI.tick();}
 if(view()==='behavior')void behaviorUI.load();
 if(!ready||busy)return
 if(view()==='talent')run(refreshTalent,true)
 else if(globalView())renderProjects()
 else if(picker.value&&boardProject!==picker.value)run(async()=>{await refreshTalent();await refresh();})
}
window.addEventListener('hashchange',navigate)
picker.onchange=()=>choose(picker.value)
let projectSetupEnabled=false;
const label=p=>p.label||p.projectKey||'未命名项目'
function renderProjectWorkspace(b){
 const panel=$('#projectWorkspaceBox'),root=$('#projectWorkspaceGit'),children=$('#projectWorkspaceChildren');
 const current=projects.find(p=>p.projectKey===picker.value),git=formatProjectGit(b.projectGit);
 const isWorkspace=current?.projectKind==='workspace',isDevelopment=current?.projectKind==='development';
 const subprojects=isWorkspace?projects.filter(p=>p.parentProjectKey===current.projectKey):[];
 panel.hidden=!git&&!isWorkspace&&!isDevelopment;root.replaceChildren();children.replaceChildren();
 $('#projectWorkspaceTitle').textContent=git?'项目工作目录 · Git':'工作区 · 开发项目';
 const create=$('#newWorkspaceDevelopment');
 create.hidden=!isWorkspace||!projectSetupEnabled;
 create.onclick=()=>standaloneSetup.openFor(current.projectKey);
 if(git){
  root.append(node('code',git.directory),node('p','Git 分支：'+git.branch+' · 远端：'+git.remote+(git.commit?' · HEAD '+git.commit:'')));
 }
 if(isDevelopment){
  const selected=current.projectKey,binding=b.projectChatBinding;
  root.append(node('p','ChatGPT Project：'+(binding?.providerProjectId?(binding.providerProjectName??binding.providerProjectId):'尚未关联独立 Project')));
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
     if(!confirm('确认通过 ChatDock 创建独立的 AL '+label(current)+'，仅限项目记忆？'))return;
     await api('provisionStandaloneChatProject');await refresh();
    });
    root.append(auto);
   }
  }
 }
 for(const row of subprojects){
  const code=formatProjectGit(row.projectGit),item=node('button',label(row),'project-card');
  if(code)item.append(node('small',code.branch+' · '+code.remote),node('code',code.directory));
  item.onclick=()=>choose(row.projectKey,'overview');children.append(item);
 }
 if(isWorkspace&&!subprojects.length)children.append(node('p','还没有关联开发项目。','muted'));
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
  head.append(node('span',label(p).replace(/^ioant-/i,'').slice(0,2).toUpperCase(),'avatar'),node('strong',label(p)),node('span','↗','arrow'))
  const unavailable=p.teamState==='not_connected'?'未连接团队服务':'状态不可用'
  const state=p.unavailable?unavailable:!staff.length?'未组建团队':count?'工作中':p.scheduler?.automatic?'调度中':'调度已停'
  const line=node('div',undefined,'line')
  line.append(node('span',state,'pill'+(count?' live':'')),node('small',p.unavailable?'—':staff.length+' 名员工 · '+count+' 人工作中'))
  card.append(head,line)
  const source=formatProjectGit(p.projectGit);
  if(p.parentProjectKey)card.append(node('small','工作区：'+label(projects.find(w=>w.projectKey===p.parentProjectKey)??{projectKey:p.parentProjectKey})));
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
const standaloneSetup=bindProjectSetup({api,onCreated:async p=>{await refreshDashboard();choose(p,'overview');}});
async function refreshDashboard(){
 const d=await api('dashboard')
 projectSetupEnabled=d.projectSetupEnabled===true;
 standaloneSetup.setEnabled(projectSetupEnabled);
 projects=d.projects??[]
 const old=ready?picker.value:localStorage.teamProject
 picker.replaceChildren(new Option('选择项目',''),...projects.map(p=>new Option(label(p),p.projectKey)))
 if(projects.some(p=>p.projectKey===old))picker.value=old
 else clearProject()
 const available=projects.filter(p=>!p.unavailable), staff=available.flatMap(p=>p.members||[])
 const alerts=$('#dashboardAttention')
 alerts.replaceChildren()
 let issues=0
 for(const p of projects){
  const items=[[p.attention?.proposals,'待审批方案','approvals'],[p.attention?.acceptance,'待验收报告','approvals'],[p.attention?.reportWork,'待 Leader 汇报','leader'],[p.attention?.productBlocked,'需求执行异常','leader'],[p.attention?.enrollment,'待处理入职异常','leader'],[p.attention?.recovery,'待核对异常','settings'],[p.attention?.staffing,'待审批招聘','approvals'],[p.unavailable?1:0,'状态不可用','settings']]
  for(const [count,text,key] of items)if(count){
   issues+=count
   const b=node('button',label(p)+' · '+text+' '+count+' →')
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
$('#refreshDashboard').onclick=()=>run(refreshDashboard).then(navigate)
showView()
run(refreshDashboard).then(navigate)
setInterval(()=>{
 if(!document.hidden&&view()==='dashboard'&&!busy&&!document.activeElement.closest('#dashboardProjects,#dashboardAttention,#project'))run(refreshDashboard,true).then(navigate)
},15000)
setInterval(()=>{
 if(document.hidden||view()!=='overview'||busy||!['planned','observing','ready'].includes(board?.autonomousDelivery?.state))return;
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
