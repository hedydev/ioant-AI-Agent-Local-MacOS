const $=s=>document.querySelector(s);
let busy=false,board=null,boardProject=null;
const lines=s=>s.split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
function fillRoles(id,roles){const el=$(id),old=el.value;el.replaceChildren();for(const r of roles){const o=document.createElement('option');o.value=r.role;o.textContent=r.label;el.append(o);}if(roles.some(r=>r.role===old))el.value=old;}
function loadProfile(){const p=board?.roleProfiles?.find(p=>p.role===$('#role').value);$('#responsibilities').value=p?.responsibilities??'';$('#skills').value=(p?.skills??[]).join('\n');$('#capabilities').value=(p?.requestedCapabilities??[]).join('\n');}
async function api(action,fields={}){
 const projectKey=$('#project').value.trim();
 if(action!=='dashboard'&&!projectKey)throw Error('请选择项目');
 if(!['board','dashboard'].includes(action)&&boardProject!==projectKey)throw Error('请先加载当前项目');
 const r=await fetch('/api/team/operator',{method:'POST',headers:{'content-type':'application/json','x-console-token':$('meta[name=console-token]').content},body:JSON.stringify(action==='dashboard'?{action}:{projectKey,action,...fields})});
 const data=await r.json();
 if(!r.ok)throw Error(data.reason||'请求失败');
 return data;
}
function render(id,rows,format){
 const parent=$(id);parent.replaceChildren();
 for(const row of rows??[]){const card=document.createElement('article');card.textContent=format(row);parent.append(card);}
 if(!parent.childNodes.length)parent.textContent='暂无记录';
}
async function refresh(){
 const p=$('#project').value.trim();const b=await api('board');if(p!==$('#project').value.trim())throw Error('项目已改变，请刷新');board=b;boardProject=p;
 $('#projectType').textContent=b.projectType??'development';fillRoles('#role',b.roles??[]);fillRoles('#taskRole',b.roles??[]);loadProfile();render('#roles',b.roles,r=>r.role+' · '+r.label);
 render('#grantInventory',b.capabilityGrants,g=>[g.kind,g.subject,'r'+g.revision,g.capabilities.join(', ')||'已撤销'].join(' · '));fillGrantSubjects();
 render('#skillInventory',b.skills,s=>[s.id,s.version,s.active?'已启用':'未启用'].join(' · '));
 fillRoles('#bindMemberId',(b.members??[]).filter(m=>['unbound','idle'].includes(m.state)&&!m.task_id).map(m=>({role:m.id,label:m.name+' / g'+m.generation})));
 render('#members',b.members,m=>[m.name,m.role,m.state,'g'+m.generation,m.task_id].filter(Boolean).join(' · '));
 const memberName=id=>b.members?.find(m=>m.id===id)?.name??id;
 render('#readiness',b.readiness?.checks,c=>c.id+' · '+(c.configured?'已配置':'未配置'));
 $('#schedulerState').textContent='自动调度：'+(b.scheduler?.automatic?'运行中':'已停止')+' · 当前：'+(b.scheduler?.state??'未知');
 $('#responseMode').textContent='响应保护：'+(b.responseProtectionEnabled?'启用':'未启用')+' · 自动消息：'+(b.messageDeliveryEnabled?'启用':'未启用');
 render('#onboarding',b.onboarding,o=>[memberName(o.memberId),'g'+o.generation,o.ready?'入职已确认':'待入职确认'].join(' · '));
 render('#responseLanes',b.responseLanes,l=>[memberName(l.member),l.kind,l.state].join(' · '));
 render('#organization',b.organization,e=>[memberName(e.superior),'→',memberName(e.subordinate),e.kind,e.scope].join(' '));
 render('#staffingRequests',b.staffingRequests,r=>[memberName(r.requester),r.role,'×'+r.count,r.state,r.reason].join(' · '));
 fillRoles('#staffingId',(b.staffingRequests??[]).filter(r=>r.state==='pending').map(r=>({role:r.id,label:r.role+' ×'+r.count})));
 render('#messageWaits',b.messageWaits,w=>[memberName(w.waiter),'→',memberName(w.recipient),w.state,new Date(w.deadline).toLocaleString()].join(' · '));
 render('#tasks',b.tasks,t=>[t.title,t.state,'r'+t.revision].join(' · '));
 render('#recovery',b.recoveryRequired,d=>[d.taskId,d.memberId,d.state,d.dispatchId].join(' · '));
 render('#workspaces',b.workspaces,w=>[w.branch,w.state,w.task_id].join(' · '));
}
async function run(fn){
 if(busy)return;busy=true;$('#project').disabled=true;
 const buttons=[...document.querySelectorAll('button')];const previous=buttons.map(b=>b.disabled);buttons.forEach(b=>b.disabled=true);
 $('#status').dataset.state='loading';$('#status').textContent='正在加载…';
 try{await fn();$('#status').dataset.state='ready';$('#status').textContent='已更新 '+new Date().toLocaleTimeString();}
 catch(e){$('#status').dataset.state='error';$('#status').textContent=({team_service_not_connected:'团队服务尚未连接',team_operator_unavailable:'团队管理服务未启动',operator_access_denied:'当前环境未授权此操作'}[e.message]??e.message)+'；请核对状态后再操作。';}
 finally{busy=false;$('#project').disabled=false;buttons.forEach((b,i)=>b.disabled=previous[i]);}
}
$('#refresh').onclick=()=>run(refresh);
for(const action of ['start','stop','tick'])$('#'+action).onclick=()=>run(async()=>{await api(action);await refresh();});
$('#createMember').onclick=()=>run(async()=>{await api('createMember',{name:$('#name').value.trim(),role:$('#role').value});await refresh();});
$('#createTask').onclick=()=>run(async()=>{await api('createTask',{task:{title:$('#title').value.trim(),requirements:$('#requirements').value.trim(),acceptance:lines($('#acceptance').value),requiredRole:$('#taskRole').value}});await refresh();});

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

function showView(){const links=[...document.querySelectorAll('[data-view]')];const active=links.find(a=>a.dataset.view===location.hash.slice(1))??links[0];if(!active)return;for(const a of links){if(a===active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}$('#viewTitle').textContent=active.textContent;for(const panel of document.querySelectorAll('[data-panel]'))panel.hidden=!panel.dataset.panel.split(' ').includes(active.dataset.view);}
window.addEventListener('hashchange',showView);showView();

const iconPaths={dashboard:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',overview:'M3 10l9-7 9 7v11H3z M9 21v-8h6v8',tasks:'M9 6h12 M9 12h12 M9 18h12 M3 6h2 M3 12h2 M3 18h2',people:'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 4a4 4 0 0 1 0 7 M20 21v-2a4 4 0 0 0-3-4',organization:'M9 3h6v6H9z M3 15h6v6H3z M15 15h6v6h-6z M12 9v3H6v3 M12 12h6v3',messages:'M3 4h18v13H9l-6 4z',settings:'M4 7h16 M4 17h16 M8 4v6 M16 14v6',permissions:'M12 3l8 4v6c0 4-8 8-8 8s-8-4-8-8V7z M9 12l2 2 4-4',runtime:'M3 12h4l3-7 4 14 3-7h4'};
function navIcon(name){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','nav-icon');svg.setAttribute('aria-hidden','true');p.setAttribute('d',iconPaths[name]??iconPaths.dashboard);p.setAttribute('fill','none');p.setAttribute('stroke','currentColor');p.setAttribute('stroke-width','1.6');p.setAttribute('stroke-linecap','round');p.setAttribute('stroke-linejoin','round');svg.append(p);return svg;}
for(const a of document.querySelectorAll('[data-view]'))a.prepend(navIcon(a.dataset.view));
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
async function refreshDashboard(){
 const d=await api('dashboard'),projects=d.projects??[],picker=$('#project'),old=picker.value;
 picker.replaceChildren(new Option('请选择项目',''));for(const p of projects)picker.add(new Option(p.label??p.projectKey,p.projectKey));
 if(projects.some(p=>p.projectKey===old))picker.value=old;else clearProject();
 const available=projects.filter(p=>!p.unavailable),members=available.flatMap(p=>p.members??[]),metrics=$('#dashboardMetrics');
 metrics.replaceChildren();
 for(const [label,value,icon] of [['项目总数',projects.length,'dashboard'],['AI 员工',available.length?members.length:'—','people'],['正在工作',available.length?members.filter(m=>m.state==='working').length:'—','runtime'],['状态不可用',projects.length-available.length,'permissions']]){
 const card=node('div',undefined,'dash-metric'),head=node('div',label,'metric-label');head.append(navIcon(icon));card.append(head,node('strong',String(value)));metrics.append(card);}
 const list=$('#dashboardProjects');list.replaceChildren();
 for(const p of projects){const card=node('button',undefined,'dash-project');card.type='button';const title=node('strong',p.label??p.projectKey);card.append(title);
 if(p.unavailable)card.append(node('small',p.teamState==='not_connected'?'团队服务未连接':'状态不可用'));
 else {const tasks=(p.tasks??[]).filter(t=>t.state!=='cancelled'),staff=p.members??[],done=tasks.filter(t=>t.state==='completed').length;
 card.append(node('small',staff.length?(p.scheduler?.automatic?'调度运行中':'调度未运行'):'未组建团队'));
 const active=tasks.filter(t=>!['completed','ready'].includes(t.state));card.append(node('span',active[0]?.title??'暂无进行中的任务'));
 if(tasks.length){const progress=node('progress');progress.max=tasks.length;progress.value=done;progress.setAttribute('aria-label','任务完成进度');card.append(progress,node('small','已完成 '+done+' / '+tasks.length+' 项任务'));}else card.append(node('small','暂无任务'));
 card.append(node('small',staff.length+' 名员工 · '+staff.filter(m=>m.state==='working').length+' 人工作中'));}
 card.onclick=()=>{if(busy)return;picker.value=p.projectKey;clearProject();location.hash='overview';run(refresh);};list.append(card);}
 if(!projects.length)list.append(node('p','暂无已注册项目'));
 const attention=$('#dashboardAttention');attention.replaceChildren();for(const p of projects){for(const [count,label,view] of [[p.attention?.staffing,'招聘申请','organization'],[p.attention?.recovery,'待核对异常','runtime'],[p.unavailable?1:0,'团队状态不可用','runtime']]){if(!count)continue;const item=node('button',(p.label??p.projectKey)+' · '+label+' ('+count+')','dash-alert');item.onclick=()=>{if(busy)return;picker.value=p.projectKey;clearProject();location.hash=view;run(refresh);};attention.append(item);}}if(!attention.childNodes.length)attention.append(node('p','暂无已报告的待处理事项'));
 $('#dashboardUpdated').textContent='最近更新：'+new Date(d.observedAt??Date.now()).toLocaleTimeString();
}
function clearProject(){board=null;boardProject=null;for(const panel of document.querySelectorAll('[data-panel]:not([data-panel="dashboard"])')){for(const input of panel.querySelectorAll('input,textarea'))input.value=input.id==='type'?'development':'';for(const select of panel.querySelectorAll('select'))if(select.id!=='grantKind')select.replaceChildren();for(const div of panel.querySelectorAll('div[id]'))div.replaceChildren();}$('#schedulerState').textContent='';$('#responseMode').textContent='';$('#projectType').textContent='';}
$('#project').onchange=()=>{clearProject();if($('#project').value)run(refresh);};$('#refreshDashboard').onclick=()=>run(refreshDashboard);run(refreshDashboard);setInterval(()=>{if(!busy&&!document.hidden&&(!location.hash||location.hash==='#dashboard'))run(refreshDashboard);},15000);
