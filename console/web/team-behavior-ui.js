const behaviorLabels={
 'identity.lookup':'核对自己的身份','team.lookup':'查看员工名单','relationships.lookup':'查看汇报关系',
 'onboarding.read':'读取入职资料','onboarding.confirm':'确认入职资料','onboarding.start':'发起入职','onboarding.reconcile':'核对入职回执',
 'session.create':'创建员工会话','session.bind':'绑定会话','session.replace':'准备换绑','employee.retire':'移除员工',
 'leader.request.read':'查看项目需求','leader.request.submit':'提交需求','leader.proposal':'提交方案','leader.review':'核对方案或交付','leader.clarify':'追问需求','leader.staffing':'评估人手','leader.report':'提交交付汇报',
 'staffing.request':'提交增员申请','staffing.decision':'处理招聘审批','message.send':'提交员工消息','message.reply':'回复员工消息',
 'message.inbox':'查看收件箱','message.ack':'确认收到消息','workchat.submit':'提交工作聊天消息','workchat.reply':'返回工作聊天回复','tool.invoke':'调用工具'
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
  line.append(node('strong',who(r.actorId)+' · '+(behaviorLabels[r.action]??r.action)),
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
