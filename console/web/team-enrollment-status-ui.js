const actors={lead:'Lead 负责跟进；需要授权时再提交给产品负责人。',system:'系统等待回执；Lead 负责异常跟进。',none:'无需处理'};
const prerequisites={verified:'已核验',member:'员工已登记',reserved:'原操作已登记',provider_receipt:'已收到会话创建回执',
 candidate:'已有候选会话',scope_verified:'项目归属已核验',bound:'已验证绑定'};
export function renderEnrollmentStatus({m,container,node,leadName,expanded=false}){
 const state=m.enrollmentStatus;
 if(!state?.open)return;
 const owner=leadName(state.leadOwnerId)||'项目负责人（尚无 Lead）';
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
 if(ready||(!board.employeeEnrollmentAvailable&&!board.managedStaffingEnabled))return null;
 if(!board.projectChatBinding?.providerProjectId)return member.state==='unbound'?{blocked:'请先在项目设置关联 ChatGPT Project'}:null;
 if(!board.employeeEnrollmentAvailable)return member.state==='unbound'?{blocked:'当前项目的 ChatDock 入职尚不可用'}:null;
 if(creation?.state==='not_submitted'&&['unbound','replacement_pending'].includes(member.state))return {label:'重新创建并入职',requestId:creation.requestId,retry:true};
 if(creation&&['unbound','replacement_pending','idle'].includes(member.state))return {label:'继续入职',requestId:creation.requestId};
 return member.state==='replacement_pending'?{label:'创建新会话并重新入职'}:member.state==='unbound'?{label:'创建会话并入职'}:null;
}
export async function advanceProjectEmployeeEnrollment({api,member,action,stillCurrent,replacementNodeId}){
 if(!action?.label||!stillCurrent())throw Error('employee_enrollment_scope_changed');
 let requestId=action.requestId;
 if(action.retry){
  const r=await api('retryUnsubmittedEmployeeChat',{requestId,confirm:true,...(replacementNodeId?{replacementNodeId}:{})});
  if(r.state!=='complete')return {ready:false,phase:r.state==='not_submitted'?'creation_not_submitted':'creation_pending'};
  requestId=r.requestId;
 }
 if(!requestId){
  const result=await api('createEmployeeChat',{memberId:member.id,expectedGeneration:member.generation});
  if(result.state!=='complete')return {ready:false,phase:result.state==='not_submitted'?'creation_not_submitted':'creation_pending'};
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
   if(r&&['submitting','uncertain','acknowledged'].includes(r.state))
    probes.push({action:'reconcileEmployeeChatCreation',input:{requestId:r.requestId},kind:'creation',state:r.state});
  }else if(m.enrollmentStatus?.state==='onboarding_unknown'){
   probes.push({action:'reconcileEmployeeInitialization',input:{memberId:m.id,generation:m.generation,recoverUnsubmitted:false},kind:'onboarding'});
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
   if(clock()-start>120000){onPending?.('paused');return;}
   let changed=false;
   // One in-flight read per page; poll multiple pending employees in rotation.
   const current=pending[Math.floor((clock()-start)/2500)%pending.length];
   try{
    const r=await api(current.action,current.input);
    if(project!==getProject()||stamp!==cycle)return;
    changed=current.kind==='creation'?r?.state!==current.state&&typeof r?.state==='string':r?.ready===true;
    if(changed){
     await refresh();
     if(stamp!==cycle)return;
     onPending?.(current.kind==='creation'&&r.state==='complete'?'creation_verified':r?.ready?'onboarded':'pending');
     delay=2500;
    }else{delay=Math.min(10000,delay+850);onPending?.('pending');}
   }catch{delay=Math.min(14000,delay+1800);if(project===getProject()&&stamp===cycle)onPending?.('retrying');}
  }finally{
   running=false;
   if(stamp===cycle&&p===getProject()&&isActive()&&enrollmentReceiptProbes(getBoard()).length&&clock()-start<=120000)
    timer=schedule(step,delay);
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
