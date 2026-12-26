const feedbackStates={
 checking:{tone:'pending',icon:'↻',title:'正在核对会话回执',detail:'正在查询同一个请求，不会重复创建或发送。',locked:true},
 starting:{tone:'pending',icon:'↻',title:'正在提交入职请求',detail:'等待 Provider 确认；请勿重新提交。',locked:true},
 onboarding_running:{tone:'pending',icon:'↻',title:'正在初始化／等待原回执',detail:'会话已登记，等待员工确认。系统不会重发。',locked:true},
 pending:{tone:'pending',icon:'↻',title:'等待会话回执',detail:'会自动核对原请求，不会重复发送。',locked:true},
 retrying:{tone:'warning',icon:'!',title:'暂时无法读取回执',detail:'稍后自动重查。不会创建新的会话。',locked:true},
 paused:{tone:'warning',icon:'!',title:'自动核对已暂停',detail:'可以点「核对原回执」，只检查现有请求。',locked:false},
 receipt_missing:{tone:'warning',icon:'!',title:'原创建回执暂未找到',detail:'Provider 未返回该请求；并不代表没有提交。可核对原回执，系统不会重复创建。',locked:false},
 not_submitted:{tone:'error',icon:'!',title:'未提交：Instant 未核验',detail:'打开员工详情，选择可用节点后重新创建。之前没有创建会话。',locked:false},
 creation_continuing:{tone:'pending',icon:'↻',title:'会话已创建 · 正在办理入职',detail:'系统正在登记原会话，不会再创建。',locked:true},
 creation_verified:{tone:'success',icon:'✓',title:'会话已创建并核验',detail:'现在可以继续入职，等待员工确认。',locked:false},
 replacement_prepared:{tone:'success',icon:'✓',title:'旧绑定已解除',detail:'员工和历史已保留。下一步单独确认新会话。',locked:false},
 onboarded:{tone:'success',icon:'✓',title:'已入职 · 回执已确认',detail:'原始入职回执已核验。当前能否沟通，请看实时连接状态。',locked:false},
 error:{tone:'error',icon:'!',title:'操作未能确认',detail:'请先核对原回执，不要另外创建会话。',locked:false},
};
export const enrollmentFeedbackLocked=state=>feedbackStates[state]?.locked===true;
export function paintAsyncFeedback(root,{state,title,detail,checkedAt}={}){
 const view=feedbackStates[state];root.hidden=!view;
 if(root.dataset.feedbackState===state&&root.dataset.feedbackText===JSON.stringify([title,detail,checkedAt]))return;
 root.dataset.feedbackState=state??'';root.dataset.feedbackText=JSON.stringify([title,detail,checkedAt]);
 root.replaceChildren();if(!view)return;
 root.dataset.tone=view.tone;
 const d=root.ownerDocument,icon=d.createElement('span'),body=d.createElement('div'),heading=d.createElement('strong'),extra=d.createElement('small');
 icon.className='team-async-feedback-icon';icon.textContent=view.icon;icon.setAttribute('aria-hidden','true');
 heading.textContent=title||view.title;extra.textContent=detail||view.detail;
 body.append(heading,extra);
 if(Number.isFinite(checkedAt)&&checkedAt>0){const time=d.createElement('time'),date=new Date(checkedAt);time.dateTime=date.toISOString();time.textContent='最近核对 '+date.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'});body.append(time);}
 root.append(icon,body);
}
export function createAsyncFeedback(doc){
 const el=doc.createElement('div');el.className='team-async-feedback';el.hidden=true;el.setAttribute('role','status');el.setAttribute('aria-live','polite');el.setAttribute('aria-atomic','true');return el;
}
export function enrollmentInitialFeedback(board,member){
 const row=nextCreation(board,member);
 if(row&&board.onboarding?.some(r=>r.memberId===member.id&&r.generation===member.generation&&r.ready===true))return {state:'onboarded'};
 if(member.enrollmentStatus?.state==='onboarding_running')return {state:'onboarding_running'};
 if(row?.state==='not_submitted')return {state:'not_submitted',checkedAt:row.updatedAt};
 if(row?.reconciliationReason==='receipt_not_observed')return {state:'receipt_missing',checkedAt:row.reconciliationCheckedAt};
 if(row?.state==='complete'&&member.state!=='idle')return {state:row.continuation==='pending'?'creation_continuing':'creation_verified',checkedAt:row.continuationCheckedAt??row.updatedAt};
 if(row&&['reserved','submitting','uncertain','acknowledged'].includes(row.state)||member.enrollmentStatus?.state==='onboarding_unknown')return {state:'pending'};
 if(member.state==='replacement_pending')return {state:'replacement_prepared'};
 return null;
}
const actors={assistant:'CEO 助理负责跟进；需要授权时再提交给CEO。',assistant_system:'系统核对原回执，CEO 助理负责异常。',lead:'Lead 负责跟进；需要授权时再提交给产品负责人。',system:'系统等待回执；Lead 负责异常跟进。',none:'无需处理'};
const prerequisites={verified:'已核验',member:'员工已登记',reserved:'原操作已登记',provider_receipt:'已收到会话创建回执',
 candidate:'已有候选会话',scope_verified:'项目归属已核验',bound:'已验证绑定'};
export function renderEnrollmentStatus({m,container,node,leadName,expanded=false}){
 const state=m.enrollmentStatus;
 if(!state?.open)return;
 const owner=state.leadOwnerId==='ceo-assistant'?'CEO 助理':leadName(state.leadOwnerId)||'项目负责人（尚无 Lead）';
 const block=node('div',undefined,'employee-enrollment-status');
 block.append(node('strong',state.label,'pill'),node('small','跟进负责人：'+owner),node('p',state.reason));
 if(expanded){
  block.append(node('small','上一已确认步骤：'+(prerequisites[state.lastVerified]??'待核查')),
   node('p','下一步：'+state.nextAction),node('small',actors[state.nextActor]??actors.lead));
  if(state.operationId)block.append(node('code','操作 ID：'+state.operationId));
 }
 container.append(block);
}
export function renderOpenEnrollmentIssues({container,members,node}){
 if(!container)return;
 container.replaceChildren();
 const active=members.filter(x=>x.enrollmentStatus?.open);
 const leadName=id=>members.find(m=>m.id===id)?.name;
 for(const m of active.slice(0,8)){
  const row=node('article',undefined,'lobby-row');
  row.append(node('strong',m.name));
  renderEnrollmentStatus({m,container:row,node,leadName,expanded:true});
  container.append(row);
 }
 if(!active.length)container.append(node('p','暂无待处理入职事项。','lobby-hint'));
}

const nextCreation=(board,member)=>(board.chatCreations??[]).find(row=>row.memberId===member.id&&
 row.generation===(['unbound','replacement_pending'].includes(member.state)?member.generation+1:member.generation));

const G={female:'女性',male:'男性',nonbinary:'非二元',unspecified:'不设定'};
const P={curious:'好奇',calm:'沉稳',outgoing:'外向',focused:'专注',playful:'俏皮',thoughtful:'爱思考'};
const H={coffee:'咖啡',reading:'阅读',music:'音乐',plants:'植物',snacks:'零食',walking:'散步'};
export function showEmployeePersona({body,member,board,node}){
 const profile=board.onboarding?.find(x=>x.memberId===member.id&&x.generation===member.generation)?.persona;
 if(!profile)return;
 const panel=node('section',undefined,'team-persona-profile'),list=node('dl');
 panel.append(node('h3','机器人人设'),list);
 for(const [label,value] of [['名字',profile.name],['性别设定',G[profile.gender]],['性格',P[profile.personality]],['爱好',profile.hobbies.map(x=>H[x]).filter(Boolean).join('、')]]){
  if(typeof value!=='string'||!value)continue;
  list.append(node('dt',label),node('dd',value));
 }
 body.append(panel);
}

export function employeeEnrollmentAction(board,member){
 const creation=nextCreation(board,member);
 const ready=board.onboarding?.some(x=>x.memberId===member.id&&x.generation===member.generation&&x.ready);
 if(member.enrollmentStatus?.state==='onboarding_running'||ready||(!board.employeeEnrollmentAvailable&&!board.managedStaffingEnabled))return null;
 if(!board.projectChatBinding?.providerProjectId)return member.state==='unbound'?{blocked:'请先在项目设置关联 ChatGPT Project'}:null;
 if(!board.employeeEnrollmentAvailable)return member.state==='unbound'?{blocked:'当前项目的 ChatDock 入职尚不可用'}:null;
 if(creation?.state==='not_submitted'&&['unbound','replacement_pending'].includes(member.state))return {label:'重新创建并入职',requestId:creation.requestId,retry:true,...(creation.transport==='ordinary_chrome'?{ordinaryRetry:true,profileId:creation.profileId}:{})};
 if(creation&&['unbound','replacement_pending','idle'].includes(member.state))return {label:creation.reconciliationReason==='receipt_not_observed'?'核对原回执':'继续入职',requestId:creation.requestId};
 return member.state==='replacement_pending'?{label:'创建新会话并重新入职'}:member.state==='unbound'?{label:'创建会话并入职'}:null;
}
export async function checkEmployeeEnrollmentReceipt({api,member,action}){
 if(['onboarding_running','onboarding_unknown'].includes(member.enrollmentStatus?.state)){
  const r=await api('reconcileEmployeeInitialization',{memberId:member.id,generation:member.generation});
  return {state:r?.ready===true?'onboarded':'paused'};
 }
 if(!action.requestId)throw Error('employee_enrollment_receipt_missing');
 const r=await api('reconcileEmployeeChatCreation',{requestId:action.requestId});
 return {state:r?.state==='complete'?'creation_verified':r?.state==='not_submitted'?'not_submitted':r?.reconciliationReason==='receipt_not_observed'?'receipt_missing':'paused'};
}
export async function advanceProjectEmployeeEnrollment({api,member,action,stillCurrent,replacementNodeId,profileId}){
 if(!action?.label||!stillCurrent())throw Error('employee_enrollment_scope_changed');
 let requestId=action.requestId;
 if(action.retry){
  const r=await api('retryUnsubmittedEmployeeChat',{requestId,confirm:true,continueEnrollment:true,...(replacementNodeId?{replacementNodeId}:{})});
  if(r.state!=='complete')return {ready:false,phase:r.state==='not_submitted'?'creation_not_submitted':'creation_pending',...(r.reconciliationReason?{reconciliationReason:r.reconciliationReason}:{} )};
  requestId=r.requestId;
 }
 if(!requestId){
  const result=await api('createEmployeeChat',{memberId:member.id,expectedGeneration:member.generation,continueEnrollment:true,...(profileId?{profileId}:{})});
  if(result.state!=='complete')return {ready:false,phase:result.state==='not_submitted'?'creation_not_submitted':'creation_pending',...(result.reconciliationReason?{reconciliationReason:result.reconciliationReason}:{} )};
  requestId=result.requestId;
 }
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(requestId??'')||!stillCurrent())throw Error('employee_enrollment_scope_changed');
 return api('advanceEmployeeChatEnrollment',{requestId});
}

// Polling may verify existing evidence, but may not create a Chat, send or repair by guessing.
export function enrollmentReceiptProbes(b){
 const probes=[];
 for(const m of b?.members??[]){
  if(['unbound','replacement_pending'].includes(m.state)){
   const r=(b.chatCreations??[]).find(c=>c.memberId===m.id&&c.generation===m.generation+1);
   if(r?.continuation==='pending'&&r.state==='complete')probes.push({kind:'continuation',memberId:m.id,generation:m.generation});
   else if(r&&r.reconciliationReason!=='receipt_not_observed'&&['submitting','uncertain','acknowledged'].includes(r.state))
    probes.push({action:'reconcileEmployeeChatCreation',input:{requestId:r.requestId},kind:'creation',state:r.state,memberId:m.id,generation:m.generation});
  }else if(['onboarding_running','onboarding_unknown'].includes(m.enrollmentStatus?.state)){
   probes.push({action:'reconcileEmployeeInitialization',input:{memberId:m.id,generation:m.generation},kind:'onboarding',memberId:m.id,generation:m.generation});
  }
 }
 return probes;
}
export function createEnrollmentReceiptPolling({api,getBoard,getProject,isActive,refresh,onPending,clock=Date.now,schedule=setTimeout,cancel=clearTimeout}){
 let p=null,start=0,timer=null,running=false,cycle=0,delay=2500;
 async function step(){
  timer=null;
  const project=p,stamp=cycle;
  if(!project)return;
  if(running){timer=schedule(step,500);return;}
  running=true;
  try{
   if(!isActive()||project!==getProject())return;
   const pending=enrollmentReceiptProbes(getBoard());
   if(!pending.length)return;
   if(clock()-start>=120000){for(const item of pending)onPending?.('paused',item);return;}
   let changed=false;
   // One in-flight read per page; poll multiple pending employees in rotation.
   const current=pending[Math.floor((clock()-start)/2500)%pending.length];
   const visibleState=current.kind==='continuation'?'creation_continuing':current.kind==='onboarding'&&getBoard()?.members?.find(m=>m.id===current.memberId)?.enrollmentStatus?.state==='onboarding_running'?'onboarding_running':null;
   onPending?.(visibleState??'checking',current);
   try{
    if(current.kind==='continuation'){await refresh();delay=Math.min(10000,delay+850);return;}
    const r=await api(current.action,current.input);
    if(project!==getProject()||stamp!==cycle)return;
    changed=current.kind==='creation'?(r?.state!==current.state&&typeof r?.state==='string')||r?.reconciliationReason==='receipt_not_observed':r?.ready===true;
    if(changed){
     await refresh();
     if(stamp!==cycle)return;
     onPending?.(current.kind==='creation'&&r.state==='complete'?(r.continuation==='pending'?'creation_continuing':'creation_verified'):r?.state==='not_submitted'?'not_submitted':r?.ready?'onboarded':r?.reconciliationReason==='receipt_not_observed'?'receipt_missing':'pending',current,clock());
     delay=2500;
    }else{delay=Math.min(10000,delay+850);onPending?.(visibleState??'pending',current,clock());}
   }catch{delay=Math.min(14000,delay+1800);if(project===getProject()&&stamp===cycle)onPending?.('retrying',current);}
  }finally{
   running=false;
   if(stamp===cycle&&p===getProject()&&isActive()){
    const remaining=enrollmentReceiptProbes(getBoard());
    if(remaining.length&&clock()-start<120000)timer=schedule(step,Math.min(delay,120000-(clock()-start)));
    else if(remaining.length)for(const item of remaining)onPending?.('paused',item);
   }
  }
 }
 return {sync(){
  const next=getProject();
  if(!next||!isActive()||!enrollmentReceiptProbes(getBoard()).length){
   if(p!==null){cycle++;cancel(timer);timer=null;p=null;}
   return;
  }
  if(next!==p){cycle++;cancel(timer);p=next;start=clock();delay=2500;timer=schedule(step,delay);}
  else if(!running&&!timer&&clock()-start<=120000)timer=schedule(step,delay);
 },stop(){cycle++;cancel(timer);timer=null;p=null;}};
}
