import {displayRequestTitle} from './team-owner-inbox.js';
import {formatPlanTotals,planExecutionLabels} from './team-plan-execution-ui.js';
const decisionLabels={accept:'已接受',split:'建议拆分',blocked:'有阻塞',unavailable:'暂无档期'};
const element=(type,text)=>{
 const e=document.createElement(type);
 if(text!==undefined)e.textContent=text;
 return e;
};

export function renderTaskPlanReviews(root,board,{activate}={}){
 const plans=board.taskPlanReviews??[];
 root.replaceChildren();
 if(!plans.length){root.append(element('p','暂无已登记的分工方案。'));return;}
 const members=new Map((board.members??[]).map(m=>[m.id,m]));
 const requests=new Map((board.productRequests??[]).map(r=>[r.id,r]));
 for(const plan of plans){
  const card=element('details');card.className='team-task-card';
  const finalized=plan.state==='finalized';card.open=false;
  const heading=displayRequestTitle(requests.get(plan.requestId)?.body??'已确认需求');
  const tasks=(board.tasks??[]).filter(t=>t.productRequestId===plan.requestId&&t.approvedRevision===plan.requestRevision&&t.hierarchicalPlan?.version===plan.version);
  const staged=tasks.length>0,held=tasks.some(t=>t.executionHold===true);
  const view=(board.planExecution??[]).find(p=>p.requestId===plan.requestId&&p.requestRevision===plan.requestRevision&&p.version===plan.version);
  const actual=new Map(view?.items.map(n=>[n.nodeId,n]));
  const groupTotals=new Map(view?.groups.map(g=>[g.nodeId,g.totals]));
  const state=finalized?(staged?(held?'已生成任务 · 等待开工':(planExecutionLabels[view?.state]??'已开放调度')):'已定稿 · 未生成任务'):'讨论中 · 未派发';
  const header=element('summary'),title=element('strong',heading),label=element('span','第 '+plan.version+' 版 · '+state);label.className='pill';header.append(title,label);card.append(header);
  if(view&&staged)card.append(element('p',formatPlanTotals(view.totals)));
  const nodes=new Map(plan.nodes.map(n=>[n.id,n]));
  const children=new Map();
  const feedback=new Map(plan.feedback.map(f=>[f.nodeId,f]));
  for(const n of plan.nodes){
   if(!children.has(n.parentId))children.set(n.parentId,[]);
   children.get(n.parentId).push(n);
  }
  function branch(parent){
   const list=element('ul');
   for(const n of children.get(parent)??[]){
    const item=element('li');
    if(n.kind==='task'){
     const member=members.get(n.memberId);
     const answer=feedback.get(n.id)?.decision;
     const itemStatus=actual.get(n.id);
     const status=staged&&itemStatus?planExecutionLabels[itemStatus.status]:
      member?.generation!==n.generation?'人员绑定已变更':decisionLabels[answer]??'待反馈';
     const head=element('details');
     head.append(element('summary',n.title+' · '+(member?.name??n.memberId)+' · '+status),
      element('p',n.requirements),element('p','验收：'+n.acceptance.join('；')));
     if(staged&&itemStatus?.evidenceId)head.append(element('p','登记凭证：'+itemStatus.evidenceId));
     if(staged&&itemStatus?.dependencies.length)head.append(element('p','尚未验收的依赖：'+itemStatus.dependencies.map(d=>d.title).join('、')));
     if(n.dependsOn.length)head.append(element('p','依赖：'+n.dependsOn.map(id=>nodes.get(id)?.title??id).join('、')));
     item.append(head);
    }else{
     item.append(element('strong',(n.kind==='phase'?'阶段：':'子任务组：')+n.title));
     const totals=groupTotals.get(n.id);
     if(staged&&totals)item.append(element('small',' · '+formatPlanTotals(totals)));
     item.append(branch(n.id));
    }
    list.append(item);
   }
   return list;
  }
  card.append(branch(null));
  if(finalized&&activate&&(!staged||held&&board.hierarchicalExecutionEnabled)){
   const button=element('button',staged?'允许调度这批任务':'生成看板任务（暂不派发）');
   button.type='button';button.onclick=()=>activate(plan,staged);card.append(button);
  }
  if(held&&!board.hierarchicalExecutionEnabled)card.append(element('p','项目尚未允许分层计划执行。这批任务不会派发。'));
  root.append(card);
 }
}

