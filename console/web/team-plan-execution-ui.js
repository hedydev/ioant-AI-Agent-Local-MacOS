export const planExecutionLabels={
 accepted:'已验收',working:'进行中',assigned:'已分配，等待启动',dispatching:'正在派发',awaiting_acceptance:'待验收',
 blocked:'已阻塞',cancelled:'已取消',dependency_blocked:'上游卡住',waiting_dependencies:'等待依赖',
 binding_changed:'员工绑定已变化',delivery_uncertain:'派发待核对',completion_unverified:'缺验收凭证',
 integrity_warning:'任务数据待核对',awaiting_release:'等待允许开工',project_paused:'项目已暂停',
 member_unavailable:'负责人暂不可用',member_busy:'负责人忙碌',awaiting_dispatch:'等待调度',not_generated:'未生成任务',waiting:'尚未开工',attention:'需要关注'
};

export function formatPlanTotals(totals){
 const parts=['已验收 '+totals.accepted+'/'+totals.total];
 if(totals.active)parts.push('进行中 '+totals.active);
 if(totals.review)parts.push('待验收 '+totals.review);
 if(totals.blocked)parts.push('需处理 '+totals.blocked);
 if(totals.waiting)parts.push('等待 '+totals.waiting);
 return parts.join(' · ');
}

const element=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node;};

export function renderProjectPhaseDigest(root,board){
 if(!root)return;
 root.replaceChildren();
 const rows=(board.planExecution??[]).filter(p=>p.state!=='not_generated');
 if(!rows.length){root.append(element('p','还没有生成执行任务的分工计划。'));return;}
 const requests=new Map((board.productRequests??[]).map(r=>[r.id,r]));
 const plans=new Map((board.taskPlanReviews??[]).map(r=>[JSON.stringify([r.requestId,r.requestRevision,r.version]),r]));
 const m=new Map((board.members??[]).map(r=>[r.id,r.name]));
 rows.sort((a,b)=>Number(!!b.totals.blocked)-Number(!!a.totals.blocked)||b.updatedAt-a.updatedAt);
 for(const view of rows.slice(0,4)){
  const title=requests.get(view.requestId)?.body?.trim().slice(0,75)??'已确认需求';
  const card=element('article','');card.className='team-phase-digest';
  card.append(element('strong',title),element('small',formatPlanTotals(view.totals)));
  const plan=plans.get(JSON.stringify([view.requestId,view.requestRevision,view.version]));
  const names=new Map(plan?.nodes.map(n=>[n.id,n.title]));
  const blocking=view.items.filter(i=>['blocked','dependency_blocked','binding_changed','delivery_uncertain','completion_unverified','integrity_warning','cancelled','member_unavailable'].includes(i.status));
  for(const i of blocking.slice(0,2)){
   const label=names.get(i.nodeId)??i.nodeId;
   card.append(element('p',label+' · '+(m.get(i.memberId)??'原负责人')+' · '+planExecutionLabels[i.status]));
  }
  root.append(card);
 }
}
