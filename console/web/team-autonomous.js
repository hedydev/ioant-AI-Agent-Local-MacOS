const $=s=>document.querySelector(s);
let busy=false,board=null,boardProject=null;
const lines=s=>s.split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
function fillRoles(id,roles){const el=$(id),old=el.value;el.replaceChildren();for(const r of roles){const o=document.createElement('option');o.value=r.role;o.textContent=r.label;el.append(o);}if(roles.some(r=>r.role===old))el.value=old;}
function loadProfile(){const p=board?.roleProfiles?.find(p=>p.role===$('#role').value);$('#responsibilities').value=p?.responsibilities??'';$('#skills').value=(p?.skills??[]).join('\n');$('#capabilities').value=(p?.requestedCapabilities??[]).join('\n');}
async function api(action,fields={}){
 const projectKey=$('#project').value.trim();
 const global=['dashboard','talentCatalog','saveTalent'].includes(action);
 if(!global&&!projectKey)throw Error('请选择项目');
 if(!global&&action!=='board'&&boardProject!==projectKey)throw Error('请先加载当前项目');
 const r=await fetch('/api/team/operator',{method:'POST',headers:{'content-type':'application/json','x-console-token':$('meta[name=console-token]').content},body:JSON.stringify(global?{action,...fields}:{projectKey,action,...fields})});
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
 $('#projectType').textContent=b.projectType??'development';fillRoles('#role',b.roles??[]);loadProfile();render('#roles',b.roles,r=>r.role+' · '+r.label);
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
 renderOrganization(b);
 render('#staffingRequests',b.staffingRequests,r=>[memberName(r.requester),r.role,'×'+r.count,r.state,r.reason].join(' · '));
 fillRoles('#staffingId',(b.staffingRequests??[]).filter(r=>r.state==='pending').map(r=>({role:r.id,label:r.role+' ×'+r.count})));
 renderTaskBoard(b);renderLeader(b);renderOverview(b);
 render('#recovery',b.recoveryRequired,d=>[d.taskId,d.memberId,d.state,d.dispatchId].join(' · '));
 render('#workspaces',b.workspaces,w=>[w.branch,w.state,w.task_id].join(' · '));
}
async function run(fn,quiet=false){
 if(busy)return;busy=true;$('#project').disabled=true;
 const buttons=[...document.querySelectorAll('button')];const previous=buttons.map(b=>b.disabled);buttons.forEach(b=>b.disabled=true);
 if(!quiet){$('#status').dataset.state='loading';$('#status').textContent='正在加载…'}
 try{await fn();$('#status').dataset.state='ready';$('#status').textContent='';}
 catch(e){$('#status').dataset.state='error';$('#status').textContent=({team_service_not_connected:'团队服务尚未连接',team_operator_unavailable:'团队管理服务未启动',operator_access_denied:'当前环境未授权此操作'}[e.message]??e.message)+'；请核对状态后再操作。';}
 finally{busy=false;$('#project').disabled=false;buttons.forEach((b,i)=>b.disabled=previous[i]);if(board)renderHire(board);$('#newTalent').disabled=!talentAvailable;showView();}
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
let talent=[],talentAvailable=false,editingTalent=null,hireCounts=new Map(),pendingHire=[];
function talentCard(r){
 const card=node('article',undefined,'talent-card');
 card.append(navIcon(r.icon),node('strong',r.label),node('small',r.english),node('p',r.responsibilities));return card;
}
function showTalent(t){
 if(busy)return;
 editingTalent=t;
 $('#talentDetailTitle').textContent=t?.label??'新建职业';
 const body=$('#talentDetailBody');body.replaceChildren();
 $('#talentEditStatus').textContent='';
 $('#talentEditor').hidden=!!t?.builtin;
 if(t?.builtin){
  body.append(node('p',t.english),node('p','标识：'+t.role),node('p',t.responsibilities),node('p','标准职业 · 项目可独立配置 Skills 与权限。'));
 }else{
  for(const [id,v] of Object.entries({talentRole:t?.role??'',talentLabel:t?.label??'',talentEnglish:t?.english??'',talentResponsibilities:t?.responsibilities??'',talentSkills:(t?.skills??[]).join('\n'),talentCapabilities:(t?.requestedCapabilities??[]).join('\n')}))$('#'+id).value=v;
  $('#talentRole').readOnly=!!t;
 }
 $('#talentDetail').showModal();
}
function renderTalent(){
 const root=$('#talentCards');root.replaceChildren();
 for(const t of talent){const card=talentCard(t),detail=node('button',t.builtin?'职业详情':'查看 / 编辑');detail.onclick=()=>showTalent(t);card.append(detail);root.append(card);}
 $('#newTalent').disabled=!talentAvailable;
}
async function refreshTalent(){
 try{const d=await api('talentCatalog');talent=d.templates;talentAvailable=true;$('#talentStatus').textContent='';}
 catch(e){talent=[];talentAvailable=false;$('#talentStatus').textContent='职业库不可用：'+e.message;}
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
 body.append(section);
 const current=()=>boardProject===projectKey&&$('#project').value===projectKey&&section.isConnected;
 async function load(){
  try{
   const [{mapping:configured},rows]=await Promise.all([api('getChatProject'),api('listEmployeeChats')]);if(!current())return;
   if(configured){projectUrl.value='https://chatgpt.com/g/'+configured.providerProjectId;prefix.value=configured.projectName;projectUrl.disabled=prefix.disabled=configure.disabled=true;summary.textContent='项目 ChatGPT 已关联';mappingStatus.textContent='当前关联已锁定，避免员工会话跨项目。';}
   else{mapping.open=true;mappingStatus.textContent='请先关联项目，再登记员工会话。';}
   const row=rows.find(c=>c.memberId===m.id&&c.generation===(m.state==='unbound'?m.generation+1:m.generation));
   status.textContent=row?row.desiredTitle+' · '+(row.state==='pending_verification'?'待身份验证':row.state):'尚未登记会话';
   save.disabled=!configured||!!row||m.state!=='unbound';url.disabled=!configured||!!row;
  }catch(e){if(current())status.textContent='查询失败：'+e.message;}
 }
 save.onclick=async()=>{
  if(!current()||busy||save.disabled)return;
  save.disabled=true;
  try{const result=await api('prepareEmployeeChat',{memberId:m.id,url:url.value.trim(),expectedGeneration:m.generation});if(current()){status.textContent=result.desiredTitle+' · 待身份验证';url.disabled=true;}}
  catch(e){if(current()){status.textContent='登记失败：'+e.message;save.disabled=false;}}
 };
 void load();
}
const taskLabels={ready:'待处理',assigned:'已分配',running:'进行中',review:'待验收',completed:'已完成',blocked:'阻塞',cancelled:'已取消'};
$('#taskSearch').oninput=$('#taskState').onchange=()=>{if(board)renderTaskBoard(board);};
function renderTaskBoard(b){
 const metrics=$('#taskMetrics'),root=$('#tasks');metrics.replaceChildren();root.replaceChildren();
 for(const [label,states] of [['待处理',['ready','assigned']],['进行中',['running']],['待验收',['review']],['已完成',['completed']]]){
  const card=node('article',undefined,'team-metric');card.append(node('small',label),node('strong',String(b.tasks.filter(t=>states.includes(t.state)).length)));metrics.append(card);
 }
 const query=$('#taskSearch').value.trim().toLowerCase(),state=$('#taskState').value;
 const filtered=b.tasks.filter(t=>(!state||t.state===state)&&(!query||t.title.toLowerCase().includes(query))).sort((a,b)=>b.priority-a.priority||b.createdAt-a.createdAt);
 for(const t of filtered){
  const card=node('details',undefined,'team-task-card'),head=node('summary'),owner=b.members.find(m=>m.id===t.memberId||m.task_id===t.id);
  head.append(node('strong',t.title),node('span',taskLabels[t.state]??t.state,'pill'));card.append(head);
  const line=node('div',undefined,'team-task-owner');if(owner)line.append(employeeAvatar(owner.role),node('span',owner.name));else line.append(node('small','暂无当前负责人'));
  card.append(line,node('p','需求：'+(t.requirements??'暂无')),node('p','验收标准：'+(Array.isArray(t.acceptance)?t.acceptance.join('；'):'暂无')),node('p','依赖任务：'+((t.dependencies??[]).map(id=>{const d=b.tasks.find(x=>x.id===id);return d?d.title+'（'+(taskLabels[d.state]??d.state)+'）':id;}).join('；')||'无')),node('small','优先级 '+(t.priority??0)+' · 版本 '+t.revision+' · '+new Date(t.updatedAt??t.createdAt).toLocaleString()));if(t.evidenceId)card.append(node('p','验收凭证：'+t.evidenceId));root.append(card);
 }
 if(!root.childElementCount)root.append(node('p',b.tasks.length?'没有符合筛选条件的任务':'暂无任务。请先与 Leader 沟通项目目标。'));
}
function renderOrganization(b){
 const root=$('#organization');root.replaceChildren();
 const members=b.members??[],edges=b.organization??[],lead=members.find(m=>m.role==='lead');
 const owner=node('div',undefined,'org-owner');owner.append(node('strong','Product Owner'),node('small','项目目标与决策'));root.append(owner);
 const grid=node('div',undefined,'org-grid');
 for(const m of [...members].sort((a,b)=>Number(b.role==='lead')-Number(a.role==='lead'))){
  const card=node('article',undefined,'org-card'),head=node('div',undefined,'org-head');
  head.append(employeeAvatar(m.role),node('strong',m.name));card.append(head,node('small',m.role));
  for(const [label,related] of [['上级',edges.filter(e=>e.subordinate===m.id).map(e=>e.superior)],['下级',edges.filter(e=>e.superior===m.id).map(e=>e.subordinate)]]){
   const line=node('div',undefined,'org-relation');line.append(node('small',label),node('span',related.map(id=>members.find(x=>x.id===id)?.name??id).join('、')||'未配置'));card.append(line);
  }
  grid.append(card);
 }
 root.append(grid);
 if(!lead)root.append(node('p','尚未招聘 Leader'));
 if(!edges.length)root.append(node('p','尚未配置员工汇报关系。'));
 else{const list=node('div',undefined,'org-edges');for(const e of edges){const name=id=>members.find(m=>m.id===id)?.name??id;list.append(node('p',name(e.superior)+' → '+name(e.subordinate)+' · '+e.kind+' · '+e.scope));}root.append(list);}
}
function renderOverview(b){
 const root=$('#overviewMetrics');root.replaceChildren();
 for(const [label,n] of [['项目员工',b.members.length],['工作中',b.members.filter(m=>m.state==='working').length],['待验收',b.tasks.filter(t=>t.state==='review').length],['已完成',b.tasks.filter(t=>t.state==='completed').length]]){
  const card=node('article',undefined,'team-metric');card.append(node('small',label),node('strong',String(n)));root.append(card);
 }
 render('#overviewActive',b.tasks.filter(t=>['assigned','running','review'].includes(t.state)),t=>t.title+' · '+(taskLabels[t.state]??t.state));
 const attention=[...b.tasks.filter(t=>t.state==='blocked').map(t=>'任务阻塞：'+t.title),...(b.recoveryRequired??[]).map(d=>'执行待核对：'+d.taskId),...(b.staffingRequests??[]).filter(r=>r.state==='pending').map(r=>'待审批招聘：'+r.role+' ×'+r.count)];
 render('#overviewAttention',attention,s=>s);
}
function renderLeader(b){
 const root=$('#leaderIdentity'),lead=b.members.find(m=>m.role==='lead');root.replaceChildren(employeeAvatar('lead'),node('strong',lead?.name??'尚未招聘 Leader'),node('small',lead?(memberState[lead.state]??lead.state):'请先组建项目团队'));
}
$('#teamMessages').onclick=()=>{$('#teamMessagePanel').hidden=false;$('#teamHistoryPanel').hidden=true;};
$('#teamHistory').onclick=()=>{$('#teamMessagePanel').hidden=true;$('#teamHistoryPanel').hidden=false;};
let selectedTeamMember=null;
function renderTeamActivity(b){
 const selected=b.members.find(m=>m.id===selectedTeamMember);
 $('#teamSelection').textContent=selected?'当前员工：'+selected.name:'全部员工';
 const name=id=>b.members.find(m=>m.id===id)?.name??id;
 const messages=$('#teamMessageRows');messages.replaceChildren();
 for(const m of (b.recentMessages??[]).filter(m=>!selected||m.sender===selected.id||m.recipient===selected.id)){
  const row=node('article',undefined,'team-message-row'),info=node('div');info.append(node('strong',name(m.sender)+' → '+name(m.recipient)),node('small',m.type+' · '+new Date(m.created_at).toLocaleString()));row.append(employeeAvatar(b.members.find(e=>e.id===m.sender)?.role),info,node('span',m.ack_at?'已确认':'待确认','pill'));messages.append(row);
 }
 if(!messages.childElementCount)messages.append(node('p','暂无通信记录'));
 render('#messageWaits',(b.messageWaits??[]).filter(w=>!selected||w.waiter===selected.id||w.recipient===selected.id),w=>[name(w.waiter),'→',name(w.recipient),w.state,new Date(w.deadline).toLocaleString()].join(' · '));
 render('#teamHistoryRows',(b.tasks??[]).filter(t=>['completed','review','running'].includes(t.state)&&(!selected||t.id===selected.task_id)),t=>t.title+' · '+(taskLabels[t.state]??t.state));
}
$('#teamAll').onclick=()=>{selectedTeamMember=null;if(board)renderMembers(board);};
function renderMembers(b){
 const root=$('#members');root.className='talent-grid';root.replaceChildren();renderTeamActivity(b);
 for(const m of b.members??[]){
  const r=talent.find(t=>t.role===m.role),roleLabel=r?.label??b.roles?.find(t=>t.role===m.role)?.label??m.role;
  const card=node('article',undefined,'talent-card');
  card.append(employeeAvatar(m.role),node('strong',m.name),node('small',roleLabel),node('span',memberState[m.state]??m.state,'pill'),node('p',b.tasks?.find(t=>t.id===m.task_id)?.title??'暂无当前任务','employee-current-task'));
  const detail=node('button','员工详情');detail.onclick=()=>{
   if(busy)return;$('#employeeDetailTitle').textContent=m.name;
   const body=$('#employeeDetailBody'),profile=b.roleProfiles?.find(p=>p.role===m.role);
   body.replaceChildren(employeeAvatar(m.role),node('p','职业：'+roleLabel),node('p','状态：'+(memberState[m.state]??m.state)),node('p','职责：'+(profile?.responsibilities??'未配置')),node('p','Skills：'+((profile?.skills??[]).join('、')||'未配置')),node('p','当前任务：'+(b.tasks?.find(t=>t.id===m.task_id)?.title??'暂无')));
   renderEmployeeChat(body,m);
   $('#employeeDetail').showModal();
  };const select=node('button',selectedTeamMember===m.id?'已选中':'查看活动');select.setAttribute('aria-pressed',String(selectedTeamMember===m.id));select.onclick=()=>{selectedTeamMember=m.id;renderMembers(b);};card.classList.toggle('team-selected',selectedTeamMember===m.id);const actions=node('div',undefined,'employee-actions');actions.append(select,detail);card.append(actions);root.append(card);
 }
 if(!root.childElementCount)root.append(node('p','暂无员工，请招聘。'));
}
function capacity(b){return Math.max(0,(b.staffingCapacity?.max??12)-(b.staffingCapacity?.reserved??0)-b.members.length);}
function hireTotal(){return [...hireCounts.values()].reduce((a,b)=>a+b,0);}
function renderHire(b){
 const root=$('#hireCards');root.replaceChildren();
 $('#openHire').disabled=!talentAvailable;
 const total=hireTotal(),available=capacity(b);
 for(const r of talent){
  const card=talentCard(r),controls=node('div',undefined,'hire-controls'),minus=node('button','−'),plus=node('button','＋'),count=node('span',String(hireCounts.get(r.role)??0));
  minus.type=plus.type='button';minus.setAttribute('aria-label','减少'+r.label);plus.setAttribute('aria-label','增加'+r.label);
  const max=r.role==='lead'?(b.members.some(m=>m.role==='lead')?0:1):10;
  const change=delta=>{if(busy||pendingHire.length)return;hireCounts.set(r.role,Math.max(0,Math.min(max,(hireCounts.get(r.role)??0)+delta)));renderHire(b);};
  minus.disabled=busy||!!pendingHire.length||!(hireCounts.get(r.role)??0);
  plus.disabled=busy||!!pendingHire.length||total>=available||(hireCounts.get(r.role)??0)>=max;minus.onclick=()=>change(-1);plus.onclick=()=>change(1);controls.append(minus,count,plus);card.append(controls);root.append(card);
 }
 $('#hireTotal').textContent='计划招聘 '+total+' 人 · 剩余名额 '+available;
 $('#discardHire').hidden=!pendingHire.length;$('#hireBatch').disabled=busy||!talentAvailable||total===0;$('#hireBatch').textContent=pendingHire.length?'继续未完成招聘':'确认招聘';
}
$('#openHire').onclick=()=>{if(!board||!talentAvailable)return;if(!pendingHire.length){$('#hireStatus').textContent='';hireCounts.clear();}renderHire(board);$('#hireDetails').showModal();};
$('#closeHire').onclick=()=>{if(!busy)$('#hireDetails').close();};
$('#discardHire').onclick=()=>{if(busy||!confirm('放弃尚未确认的招聘计划？已创建的员工不会删除。'))return;pendingHire=[];hireCounts.clear();$('#hireStatus').textContent='';renderHire(board);};
$('#closeEmployeeDetail').onclick=()=>$('#employeeDetail').close();
for(const id of ['hireDetails','talentDetail'])$('#'+id).addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('#hireBatch').onclick=()=>run(async()=>{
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
const view=()=>['#messages','#history','#roles'].includes(location.hash)?'people':links.find(a=>a.hash===location.hash)?.dataset.view||'dashboard'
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
 board=null;boardProject=null;selectedTeamMember=null;hireCounts.clear();pendingHire=[];$('#hireDetails').close();$('#employeeDetail').close();
 for(const panel of panels.filter(p=>!['dashboard','talent'].includes(p.dataset.panel))){
  for(const el of panel.querySelectorAll('input,textarea'))el.value=el.id==='type'?'development':''
  for(const el of panel.querySelectorAll('select'))if(!['grantKind','taskState'].includes(el.id))el.replaceChildren();else if(el.id==='taskState')el.value=''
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
 if(view()==='talent')run(refreshTalent,true)
 else if(globalView())renderProjects()
 else if(picker.value&&boardProject!==picker.value)run(async()=>{await refreshTalent();await refresh();})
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

));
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
 body.append(section);
 const current=()=>boardProject===projectKey&&$('#project').value===projectKey&&section.isConnected;
 async function load(){
  try{
   const [{mapping:configured},rows]=await Promise.all([api('getChatProject'),api('listEmployeeChats')]);if(!current())return;
   if(configured){projectUrl.value='https://chatgpt.com/g/'+configured.providerProjectId;prefix.value=configured.projectName;projectUrl.disabled=prefix.disabled=configure.disabled=true;summary.textContent='项目 ChatGPT 已关联';mappingStatus.textContent='当前关联已锁定，避免员工会话跨项目。';}
   else{mapping.open=true;mappingStatus.textContent='请先关联项目，再登记员工会话。';}
   const row=rows.find(c=>c.memberId===m.id&&c.generation===(m.state==='unbound'?m.generation+1:m.generation));
   status.textContent=row?row.desiredTitle+' · '+(row.state==='pending_verification'?'待身份验证':row.state):'尚未登记会话';
   save.disabled=!configured||!!row||m.state!=='unbound';url.disabled=!configured||!!row;
  }catch(e){if(current())status.textContent='查询失败：'+e.message;}
 }
 save.onclick=async()=>{
  if(!current()||busy||save.disabled)return;
  save.disabled=true;
  try{const result=await api('prepareEmployeeChat',{memberId:m.id,url:url.value.trim(),expectedGeneration:m.generation});if(current()){status.textContent=result.desiredTitle+' · 待身份验证';url.disabled=true;}}
  catch(e){if(current()){status.textContent='登记失败：'+e.message;save.disabled=false;}}
 };
 void load();
}
const taskLabels={ready:'待处理',assigned:'已分配',running:'进行中',review:'待验收',completed:'已完成',blocked:'阻塞',cancelled:'已取消'};
function renderTaskBoard(b){
 const metrics=$('#taskMetrics'),root=$('#tasks');metrics.replaceChildren();root.replaceChildren();
 for(const [label,states] of [['待处理',['ready','assigned']],['进行中',['running']],['待验收',['review']],['已完成',['completed']]]){
  const card=node('article',undefined,'team-metric');card.append(node('small',label),node('strong',String(b.tasks.filter(t=>states.includes(t.state)).length)));metrics.append(card);
 }
 for(const t of b.tasks){
  const card=node('details',undefined,'team-task-card'),head=node('summary'),owner=b.members.find(m=>m.task_id===t.id);
  head.append(node('strong',t.title),node('span',taskLabels[t.state]??t.state,'pill'));card.append(head);
  const line=node('div',undefined,'team-task-owner');if(owner)line.append(employeeAvatar(owner.role),node('span',owner.name));else line.append(node('small','暂无当前负责人'));
  card.append(line,node('p','需求：'+(t.requirements??'暂无')),node('p','验收标准：'+(Array.isArray(t.acceptance)?t.acceptance.join('；'):'暂无')),node('small','版本 '+t.revision));root.append(card);
 }
 if(!root.childElementCount)root.append(node('p','暂无任务。请先与 Leader 沟通项目目标。'));
}
function renderOrganization(b){
 const root=$('#organization');root.replaceChildren();
 const members=b.members??[],edges=b.organization??[],lead=members.find(m=>m.role==='lead');
 const owner=node('div',undefined,'org-owner');owner.append(node('strong','Product Owner'),node('small','项目目标与决策'));root.append(owner);
 const grid=node('div',undefined,'org-grid');
 for(const m of [...members].sort((a,b)=>Number(b.role==='lead')-Number(a.role==='lead'))){
  const card=node('article',undefined,'org-card'),head=node('div',undefined,'org-head');
  head.append(employeeAvatar(m.role),node('strong',m.name));card.append(head,node('small',m.role));
  for(const [label,related] of [['上级',edges.filter(e=>e.subordinate===m.id).map(e=>e.superior)],['下级',edges.filter(e=>e.superior===m.id).map(e=>e.subordinate)]]){
   const line=node('div',undefined,'org-relation');line.append(node('small',label),node('span',related.map(id=>members.find(x=>x.id===id)?.name??id).join('、')||'未配置'));card.append(line);
  }
  grid.append(card);
 }
 root.append(grid);
 if(!lead)root.append(node('p','尚未招聘 Leader'));
 if(!edges.length)root.append(node('p','尚未配置员工汇报关系。'));
 else{const list=node('div',undefined,'org-edges');for(const e of edges){const name=id=>members.find(m=>m.id===id)?.name??id;list.append(node('p',name(e.superior)+' → '+name(e.subordinate)+' · '+e.kind+' · '+e.scope));}root.append(list);}
}
function renderOverview(b){
 const root=$('#overviewMetrics');root.replaceChildren();
 for(const [label,n] of [['项目员工',b.members.length],['工作中',b.members.filter(m=>m.state==='working').length],['待验收',b.tasks.filter(t=>t.state==='review').length],['已完成',b.tasks.filter(t=>t.state==='completed').length]]){
  const card=node('article',undefined,'team-metric');card.append(node('small',label),node('strong',String(n)));root.append(card);
 }
 render('#overviewActive',b.tasks.filter(t=>['assigned','running','review'].includes(t.state)),t=>t.title+' · '+(taskLabels[t.state]??t.state));
 const attention=[...b.tasks.filter(t=>t.state==='blocked').map(t=>'任务阻塞：'+t.title),...(b.recoveryRequired??[]).map(d=>'执行待核对：'+d.taskId),...(b.staffingRequests??[]).filter(r=>r.state==='pending').map(r=>'待审批招聘：'+r.role+' ×'+r.count)];
 render('#overviewAttention',attention,s=>s);
}
function renderLeader(b){
 const root=$('#leaderIdentity'),lead=b.members.find(m=>m.role==='lead');root.replaceChildren(employeeAvatar('lead'),node('strong',lead?.name??'尚未招聘 Leader'),node('small',lead?(memberState[lead.state]??lead.state):'请先组建项目团队'));
}
$('#teamMessages').onclick=()=>{$('#teamMessagePanel').hidden=false;$('#teamHistoryPanel').hidden=true;};
$('#teamHistory').onclick=()=>{$('#teamMessagePanel').hidden=true;$('#teamHistoryPanel').hidden=false;};
let selectedTeamMember=null;
function renderTeamActivity(b){
 const selected=b.members.find(m=>m.id===selectedTeamMember);
 $('#teamSelection').textContent=selected?'当前员工：'+selected.name:'全部员工';
 const name=id=>b.members.find(m=>m.id===id)?.name??id;
 const messages=$('#teamMessageRows');messages.replaceChildren();
 for(const m of (b.recentMessages??[]).filter(m=>!selected||m.sender===selected.id||m.recipient===selected.id)){
  const row=node('article',undefined,'team-message-row'),info=node('div');info.append(node('strong',name(m.sender)+' → '+name(m.recipient)),node('small',m.type+' · '+new Date(m.created_at).toLocaleString()));row.append(employeeAvatar(b.members.find(e=>e.id===m.sender)?.role),info,node('span',m.ack_at?'已确认':'待确认','pill'));messages.append(row);
 }
 if(!messages.childElementCount)messages.append(node('p','暂无通信记录'));
 render('#messageWaits',(b.messageWaits??[]).filter(w=>!selected||w.waiter===selected.id||w.recipient===selected.id),w=>[name(w.waiter),'→',name(w.recipient),w.state,new Date(w.deadline).toLocaleString()].join(' · '));
 render('#teamHistoryRows',(b.tasks??[]).filter(t=>['completed','review','running'].includes(t.state)&&(!selected||t.id===selected.task_id)),t=>t.title+' · '+(taskLabels[t.state]??t.state));
}
$('#teamAll').onclick=()=>{selectedTeamMember=null;if(board)renderMembers(board);};
function renderMembers(b){
 const root=$('#members');root.className='talent-grid';root.replaceChildren();renderTeamActivity(b);
 for(const m of b.members??[]){
  const r=talent.find(t=>t.role===m.role),roleLabel=r?.label??b.roles?.find(t=>t.role===m.role)?.label??m.role;
  const card=node('article',undefined,'talent-card');
  card.append(employeeAvatar(m.role),node('strong',m.name),node('small',roleLabel),node('span',memberState[m.state]??m.state,'pill'),node('p',b.tasks?.find(t=>t.id===m.task_id)?.title??'暂无当前任务','employee-current-task'));
  const detail=node('button','员工详情');detail.onclick=()=>{
   if(busy)return;$('#employeeDetailTitle').textContent=m.name;
   const body=$('#employeeDetailBody'),profile=b.roleProfiles?.find(p=>p.role===m.role);
   body.replaceChildren(employeeAvatar(m.role),node('p','职业：'+roleLabel),node('p','状态：'+(memberState[m.state]??m.state)),node('p','职责：'+(profile?.responsibilities??'未配置')),node('p','Skills：'+((profile?.skills??[]).join('、')||'未配置')),node('p','当前任务：'+(b.tasks?.find(t=>t.id===m.task_id)?.title??'暂无')));
   renderEmployeeChat(body,m);
   $('#employeeDetail').showModal();
  };const select=node('button',selectedTeamMember===m.id?'已选中':'查看活动');select.setAttribute('aria-pressed',String(selectedTeamMember===m.id));select.onclick=()=>{selectedTeamMember=m.id;renderMembers(b);};card.classList.toggle('team-selected',selectedTeamMember===m.id);const actions=node('div',undefined,'employee-actions');actions.append(select,detail);card.append(actions);root.append(card);
 }
 if(!root.childElementCount)root.append(node('p','暂无员工，请招聘。'));
}
function capacity(b){return Math.max(0,(b.staffingCapacity?.max??12)-(b.staffingCapacity?.reserved??0)-b.members.length);}
function hireTotal(){return [...hireCounts.values()].reduce((a,b)=>a+b,0);}
function renderHire(b){
 const root=$('#hireCards');root.replaceChildren();
 $('#openHire').disabled=!talentAvailable;
 const total=hireTotal(),available=capacity(b);
 for(const r of talent){
  const card=talentCard(r),controls=node('div',undefined,'hire-controls'),minus=node('button','−'),plus=node('button','＋'),count=node('span',String(hireCounts.get(r.role)??0));
  minus.type=plus.type='button';minus.setAttribute('aria-label','减少'+r.label);plus.setAttribute('aria-label','增加'+r.label);
  const max=r.role==='lead'?(b.members.some(m=>m.role==='lead')?0:1):10;
  const change=delta=>{if(busy||pendingHire.length)return;hireCounts.set(r.role,Math.max(0,Math.min(max,(hireCounts.get(r.role)??0)+delta)));renderHire(b);};
  minus.disabled=busy||!!pendingHire.length||!(hireCounts.get(r.role)??0);
  plus.disabled=busy||!!pendingHire.length||total>=available||(hireCounts.get(r.role)??0)>=max;minus.onclick=()=>change(-1);plus.onclick=()=>change(1);controls.append(minus,count,plus);card.append(controls);root.append(card);
 }
 $('#hireTotal').textContent='计划招聘 '+total+' 人 · 剩余名额 '+available;
 $('#discardHire').hidden=!pendingHire.length;$('#hireBatch').disabled=busy||!talentAvailable||total===0;$('#hireBatch').textContent=pendingHire.length?'继续未完成招聘':'确认招聘';
}
$('#openHire').onclick=()=>{if(!board||!talentAvailable)return;if(!pendingHire.length){$('#hireStatus').textContent='';hireCounts.clear();}renderHire(board);$('#hireDetails').showModal();};
$('#closeHire').onclick=()=>{if(!busy)$('#hireDetails').close();};
$('#discardHire').onclick=()=>{if(busy||!confirm('放弃尚未确认的招聘计划？已创建的员工不会删除。'))return;pendingHire=[];hireCounts.clear();$('#hireStatus').textContent='';renderHire(board);};
$('#closeEmployeeDetail').onclick=()=>$('#employeeDetail').close();
for(const id of ['hireDetails','talentDetail'])$('#'+id).addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('#hireBatch').onclick=()=>run(async()=>{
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
const view=()=>['#messages','#history','#roles'].includes(location.hash)?'people':links.find(a=>a.hash===location.hash)?.dataset.view||'dashboard'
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
 board=null;boardProject=null;selectedTeamMember=null;hireCounts.clear();pendingHire=[];$('#hireDetails').close();$('#employeeDetail').close();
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
 if(view()==='talent')run(refreshTalent,true)
 else if(globalView())renderProjects()
 else if(picker.value&&boardProject!==picker.value)run(async()=>{await refreshTalent();await refresh();})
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

