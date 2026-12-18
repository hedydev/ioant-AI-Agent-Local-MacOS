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
 $('#currentName').textContent=$('#project').selectedOptions[0].textContent;
 $('#summary').textContent=(b.members.length?b.members.length+' 名员工':'未组建团队')+' · '+b.tasks.length+' 项任务';
 $('#projectType').textContent=b.projectType??'development';fillRoles('#role',b.roles??[]);fillRoles('#taskRole',b.roles??[]);loadProfile();render('#roles',b.roles,r=>r.role+' · '+r.label);
 render('#grantInventory',b.capabilityGrants,g=>[g.kind,g.subject,'r'+g.revision,g.capabilities.join(', ')||'已撤销'].join(' · '));fillGrantSubjects();
 render('#skillInventory',b.skills,s=>[s.id,s.version,s.active?'已启用':'未启用'].join(' · '));
 fillRoles('#bindMemberId',(b.members??[]).filter(m=>['unbound','idle'].includes(m.state)&&!m.task_id).map(m=>({role:m.id,label:m.name+' / g'+m.generation})));
 renderMembers(b);renderHire(b);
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
async function run(fn,quiet=false){
 if(busy)return;busy=true;$('#project').disabled=true;
 const buttons=[...document.querySelectorAll('button')];const previous=buttons.map(b=>b.disabled);buttons.forEach(b=>b.disabled=true);
 if(!quiet){$('#status').dataset.state='loading';$('#status').textContent='正在加载…'}
 try{await fn();$('#status').dataset.state='ready';$('#status').textContent='';}
 catch(e){$('#status').dataset.state='error';$('#status').textContent=({team_service_not_connected:'团队服务尚未连接',team_operator_unavailable:'团队管理服务未启动',operator_access_denied:'当前环境未授权此操作'}[e.message]??e.message)+'；请核对状态后再操作。';}
 finally{busy=false;$('#project').disabled=false;buttons.forEach((b,i)=>b.disabled=previous[i]);showView();}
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

const iconPaths={
 talent:'M5 3h14v18H5z M9 8h6 M9 12h6 M9 16h4',projects:'M3 6h7l2 2h9v12H3z M3 10h18',
 knowledge:'M12 6 Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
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
const talent=[['lead','技术负责人','架构设计、需求分析、团队协调','organization'],['developer','开发工程师','代码开发、重构、问题修复','tasks'],['qa','测试工程师','功能测试、回归测试、质量验收','permissions'],['devops','运维工程师','构建、部署、服务维护','runtime'],['designer','UI/UX 设计师','界面设计、交互体验','skills'],['writer','文档专员','技术文档、知识整理','knowledge'],['reviewer','代码审查员','独立审查、风险检查','roles']];
function talentCard(r){const card=node('article',undefined,'talent-card');card.append(navIcon(r[3]),node('strong',r[1]),node('small',r[0]),node('p',r[2]));return card;}
function renderTalent(){const root=$('#talentCards');root.replaceChildren(...talent.map(talentCard));}
function renderMembers(b){const root=$('#members');root.className='talent-grid';root.replaceChildren();for(const m of b.members??[]){const r=talent.find(t=>t[0]===m.role);const card=node('article',undefined,'talent-card');card.append(navIcon(r?.[3]??'people'),node('strong',m.name),node('small',r?.[1]??m.role),node('span',({unbound:'待绑定',idle:'空闲',working:'工作中'}[m.state]??m.state),'pill'));const detail=node('button','员工详情');detail.onclick=()=>{if(busy)return;$('#employeeDetailTitle').textContent=m.name;const body=$('#employeeDetailBody'),profile=b.roleProfiles?.find(p=>p.role===m.role);body.replaceChildren(node('p','职业：'+(r?.[1]??m.role)),node('p','状态：'+m.state),node('p','职责：'+(profile?.responsibilities??r?.[2]??'未配置')),node('p','Skills：'+(profile?.skills??[]).join('、')),node('p','当前任务：'+(b.tasks?.find(t=>t.id===m.task_id)?.title??'暂无')));$('#employeeDetail').showModal();};card.append(detail);root.append(card);}if(!root.childElementCount)root.append(node('p','暂无员工，请招聘。'));}
let hireCounts=new Map();
function renderHire(b){const root=$('#hireCards');root.replaceChildren();for(const r of talent.filter(t=>b.roles?.some(x=>x.role===t[0]))){const card=talentCard(r),button=node('button','选择此职业');button.type='button';button.disabled=r[0]==='lead'&&b.members.some(m=>m.role==='lead');button.onclick=()=>{if(busy)return;$('#role').value=r[0];$('#name').value=$('#project').selectedOptions[0].textContent+' '+r[0];$('#name').focus();loadProfile();};const controls=node('div',undefined,'hire-controls'),minus=node('button','−'),plus=node('button','＋'),count=node('span',String(hireCounts.get(r[0])??0));minus.type=plus.type='button';const max=r[0]==='lead'?(b.members.some(m=>m.role==='lead')?0:1):10;const change=delta=>{if(busy)return;hireCounts.set(r[0],Math.max(0,Math.min(max,(hireCounts.get(r[0])??0)+delta)));renderHire(b);};minus.disabled=!(hireCounts.get(r[0])??0);plus.disabled=(hireCounts.get(r[0])??0)>=max;minus.onclick=()=>change(-1);plus.onclick=()=>change(1);controls.append(minus,count,plus);card.append(button,controls);root.append(card);}$('#hireTotal').textContent='计划招聘 '+[...hireCounts.values()].reduce((a,b)=>a+b,0)+' 人';}
$('#openHire').onclick=()=>{hireCounts.clear();renderHire(board);$('#hireDetails').showModal();};
$('#closeHire').onclick=()=>$('#hireDetails').close();
$('#closeEmployeeDetail').onclick=()=>$('#employeeDetail').close();
$('#hireBatch').onclick=()=>run(async()=>{
 const plan=[...hireCounts].filter(([,n])=>n>0);if(!plan.length)throw Error('请选择招聘数量');
 const prefix=$('#project').selectedOptions[0].textContent;
 let created=0;try{for(const [role,n] of plan){for(let i=0;i<n;i++){const names=new Set(board.members.map(m=>m.name));let seq=1;while(names.has(prefix+' '+role+' '+seq))seq++;await api('createMember',{role,name:prefix+' '+role+' '+seq});created++;hireCounts.set(role,hireCounts.get(role)-1);await refresh();}}}catch(e){await refresh();throw Error('已创建 '+created+' 人，剩余未完成：'+e.message);}
 $('#hireDetails').close();
});
renderTalent();
const picker=$('#project'), links=[...document.querySelectorAll('[data-view]')]
const panels=[...document.querySelectorAll('[data-panel]')]
let projects=[],ready=false
const view=()=>links.find(a=>a.hash===location.hash)?.dataset.view||'dashboard'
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
function showView(){
 const key=view(), home=key==='dashboard'
 for(const a of links){
  if(a.dataset.view===key)a.setAttribute('aria-current','page')
  else a.removeAttribute('aria-current')
 }
 $('#viewTitle').textContent=links.find(a=>a.dataset.view===key).textContent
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
 board=null;boardProject=null;hireCounts.clear();$('#hireDetails').close();$('#employeeDetail').close();
 for(const panel of panels.filter(p=>!['dashboard','talent'].includes(p.dataset.panel))){
  for(const el of panel.querySelectorAll('input,textarea'))el.value=el.id==='type'?'development':''
  for(const el of panel.querySelectorAll('select'))if(el.id!=='grantKind')el.replaceChildren()
  for(const el of panel.querySelectorAll('div[id],p[id],h2[id]'))el.replaceChildren()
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
 if(!ready||busy)return
 if(globalView())renderProjects()
 else if(picker.value&&boardProject!==picker.value)run(refresh)
}
window.addEventListener('hashchange',navigate)
picker.onchange=()=>choose(picker.value)
const label=p=>p.label&&p.label!==p.projectKey?p.label:'未命名项目'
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
async function refreshDashboard(){
 const d=await api('dashboard')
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
  const items=[[p.attention?.recovery,'待核对异常','settings'],[p.attention?.staffing,'待审批招聘','organization'],[p.unavailable?1:0,'状态不可用','settings']]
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
