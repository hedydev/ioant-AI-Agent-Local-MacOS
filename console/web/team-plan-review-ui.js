const decisionLabels={accept:'已接受',split:'建议拆分',blocked:'有阻塞',unavailable:'暂无档期'};
const element=(type,text)=>{
 const e=document.createElement(type);
 if(text!==undefined)e.textContent=text;
 return e;
};

export function renderTaskPlanReviews(root,board){
 const plans=board.taskPlanReviews??[];
 root.replaceChildren();
 if(!plans.length)return;
 root.append(element('h3','分阶段工作计划'));
 const members=new Map((board.members??[]).map(m=>[m.id,m]));
 const requests=new Map((board.productRequests??[]).map(r=>[r.id,r]));
 for(const plan of plans){
  const card=element('details');card.className='team-task-card';
  card.open=plan.state==='finalized';
  const heading=requests.get(plan.requestId)?.body?.trim().slice(0,90)??'已确认需求';
  const state=card.open?'已定稿 · 未派发':'讨论中 · 未派发';
  card.append(element('summary',heading+' · 第 '+plan.version+' 版 · '+state));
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
     const status=member?.generation!==n.generation?'人员绑定已变更':decisionLabels[answer]??'待反馈';
     const head=element('details');
     head.append(element('summary',n.title+' · '+(member?.name??n.memberId)+' · '+status),
      element('p',n.requirements),element('p','验收：'+n.acceptance.join('；')));
     if(n.dependsOn.length)head.append(element('p','依赖：'+n.dependsOn.map(id=>nodes.get(id)?.title??id).join('、')));
     item.append(head);
    }else{
     item.append(element('strong',(n.kind==='phase'?'阶段：':'子任务组：')+n.title),branch(n.id));
    }
    list.append(item);
   }
   return list;
  }
  card.append(branch(null));root.append(card);
 }
}
