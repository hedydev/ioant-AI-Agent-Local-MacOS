const behaviorLabels={
 'plan.tasks.release':'放行计划任务','plan.lock.reconcile':'核对方案定稿','plan.lock.request':'请求方案定稿',
 'plan.reconcile':'核对分工方案','plan.invite':'邀请参与分工讨论',
 'identity.lookup':'核对自己的身份','team.lookup':'查看员工名单','relationships.lookup':'查看汇报关系',
 'onboarding.read':'读取入职资料','onboarding.confirm':'确认入职资料','onboarding.start':'发起入职','onboarding.reconcile':'核对入职回执',
 'session.create':'创建员工会话','session.bind':'绑定会话','session.replace':'准备换绑','employee.retire':'移除员工',
 'leader.request.read':'查看项目需求','leader.request.submit':'提交需求','leader.proposal':'提交方案','leader.review':'核对方案或交付','leader.clarify':'追问需求','leader.staffing':'评估人手','leader.report':'提交交付汇报',
 'staffing.request':'提交增员申请','staffing.decision':'处理招聘审批','message.send':'提交员工消息','message.reply':'回复员工消息',
 'message.inbox':'查看收件箱','message.ack':'确认收到消息','workchat.submit':'提交工作聊天消息','workchat.reply':'返回工作聊天回复','tool.invoke':'调用工具','execution.watch_issue':'本地执行待核对'
};
const behaviorOutcomes={completed:'完成',pending:'待确认',blocked:'未执行',failed:'失败',uncertain:'结果待核对'};
const behaviorSources={console:'控制台',mcp:'MCP',local:'本地执行',provider:'Provider',system:'系统'};
export function createBehaviorView({api,getBoard,isActive}){
 const $=s=>document.querySelector(s);
 const node=(tag,value,className)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(className)e.className=className;return e;};
let behaviorCursor=null,behaviorGeneration=0;
function renderBehavior(root,rows,{details=false,append=false}={}){
 if(!append)root.replaceChildren();
 const who=id=>getBoard()?.members.find(m=>m.id===id)?.name??(id==='operator'?'项目负责人':id);
 for(const r of rows){
  const item=details?node('details',undefined,'behavior-record'):node('article',undefined,'behavior-record');
  const line=node(details?'summary':'div',undefined,'behavior-row');
  line.append(node('strong',who(r.actorId)+' · '+(behaviorLabels[r.action]??(details?r.action:'其他操作'))),
   node('span',behaviorOutcomes[r.outcome]??'待核对','pill'),node('small',new Date(r.at).toLocaleString()));
  item.append(line);
  if(details){const info=node('p');const parts=['来源：'+(behaviorSources[r.source]??'未知')];
   if(r.targetId)parts.push('对象：'+who(r.targetId));
   if(r.toolName)parts.push('工具：'+r.toolName);
   if(r.durationMs!==null&&r.durationMs!==undefined)parts.push('耗时：'+r.durationMs+' ms');
   if(r.exitCode!==null&&r.exitCode!==undefined)parts.push('退出码：'+r.exitCode);
   if(r.itemCount!==null&&r.itemCount!==undefined)parts.push('返回 '+r.itemCount+' 项');
   info.textContent=parts.join(' · ');item.append(info);
  }
  root.append(item);
 }
 if(!root.childElementCount)root.append(node('p','暂无已记录行为'));
}
async function loadBehavior(append=false){
 if(!isActive())return;
 const generation=++behaviorGeneration,category=$('#behaviorFilter').value;
 const root=$('#behaviorRows');
 try{
  const r=await api('listBehavior',{...(append&&behaviorCursor?{before:behaviorCursor}:{}),...(category?{category}:{})});
  if(generation!==behaviorGeneration||!isActive())return;
  behaviorCursor=r.next;
  renderBehavior(root,r.rows??[],{details:true,append});
  $('#behaviorMore').hidden=!r.next;
 }catch(e){if(generation===behaviorGeneration)root.textContent='行为日志暂不可用：'+e.message;}
}
$('#behaviorRefresh').onclick=()=>void loadBehavior();
$('#behaviorFilter').onchange=()=>void loadBehavior();
$('#behaviorMore').onclick=()=>void loadBehavior(true);
 return {load:loadBehavior,renderRecent:rows=>renderBehavior($('#recentBehavior'),rows??[])};
}

// Same project selector and existing authenticated operator endpoint.
export function bindExecutionWatchDisplay({controls,doc=document,read,selection,isActive}){
 const root=controls,summary=root.querySelector('[data-watch-summary]'),rows=root.querySelector('[data-watch-rows]');
 const labels={not_linked:'没有匹配到已登记的 OpenClaw 本地执行工作区。',idle:'当前没有运行或排队的任务。',observing:'正在核对 OpenClaw 运行回执。',unverified:'暂时不能确认任务状态，不要重复提交。',review_required:'有任务需要 Leader 核对。'};
 const jobLabels={queued:'排队',starting:'启动中',running:'运行中',overdue:'超过步骤时限，待核对',stopped:'执行进程已退出',timed_out:'执行超时',unverified:'回执待核对',passed:'执行通过',failed:'执行失败',blocked:'执行受阻',inconclusive:'执行结果不确定',review_required:'执行通过，但占用仍待核对'};
 const reason={runner_exited:'查看原回执和最后一步，再核对影响。',step_timeout:'先查超时步骤和是否留下改动。',beyond_step_deadline:'仅超过步骤时限，尚不能断定进程已退出。',retained_lease:'先检查原执行占用，不要提交同一个任务。'};
 const text=(tag,content)=>{const el=doc.createElement(tag);el.textContent=content;return el;};
 let cycle=0,timer=null,project=null;
 function display(report){
  summary.textContent=labels[report.state]??labels.unverified;
  rows.replaceChildren();
  for(const [type,items] of [['当前',report.jobs??[]],['近期回执',report.recent??[]]]){
   if(!items.length)continue;rows.append(text('h4',type));
   for(const j of items){
    const item=text('article','');
    const desc=[j.step?'步骤：'+j.step:null,j.queuePosition?'队列第 '+j.queuePosition+' 位':null,Number.isInteger(j.exitCode)?'退出码 '+j.exitCode:null,
     reason[j.reason]].filter(Boolean).join(' · ');
    item.append(text('strong',jobLabels[j.state]??jobLabels.unverified),doc.createTextNode(' '),text('code',j.operationId??''));if(desc)item.append(text('p',desc));
    rows.append(item);
   }
  }
 }
 function stop(){cycle++;project=null;clearTimeout(timer);timer=null;summary.textContent='';rows.replaceChildren();}
 async function update(){
  const p=selection();if(!p||!isActive())return stop();
  const n=++cycle;
  try{const report=await read();if(n===cycle&&p===selection()&&isActive())display(report);}
  catch{if(n===cycle&&p===selection()&&isActive())display({state:'unverified'});}
  finally{if(n===cycle&&p===selection()&&isActive())timer=setTimeout(update,5000);}
 }
 return {sync(){
  const p=selection();if(!p||!isActive())return stop();
  if(project===p)return;
  stop();project=p;void update();
 }};
}
