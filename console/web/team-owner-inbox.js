const titleLine=value=>String(value??'').split(/\r?\n/u).map(x=>x.trim()).find(Boolean)??'';
export const displayRequestTitle=value=>{
 const first=titleLine(value);
 const question=first.match(/(?:^|[。；;]\s*)需求\s*[：:]\s*([^。；;]+)/u)?.[1]??first;
 return question.length>42?question.slice(0,42)+'…':question||'未命名需求';
};

export function listOwnerActions(board,roleLabel){
 const requests=board?.productRequests??[];
 const rows=[];
 for(const r of requests){
  if(r.state==='proposed')rows.push({kind:'proposal',row:r,title:displayRequestTitle(r.body),badge:'方案待审批',action:'审阅方案'});
  if(r.state==='clarification_requested'&&board.manualLeadReview)
   rows.push({kind:'proposal',row:r,title:displayRequestTitle(r.body),badge:'等你补充',action:'答复 Lead'});
 }
 for(const r of board?.staffingRequests??[]){
  if(r.state==='pending')rows.push({kind:'hire',row:r,title:roleLabel(r.role)+' × '+r.count,badge:'招聘待审批',action:'审阅申请'});
 }
 for(const report of board?.productReports??[]){
  if(report.state!=='submitted')continue;
  const r=requests.find(q=>q.id===report.request_id&&q.revision===report.approved_revision&&q.state==='approved');
  if(r)rows.push({kind:'proposal',row:r,title:displayRequestTitle(r.body),badge:'交付待验收',action:'审阅交付'});
 }
 return rows;
}

export function listLeadPlanningNext(board){
 const rooms=new Set((board?.taskPlanReviews??[]).map(r=>r.requestId+':'+r.requestRevision));
 const jobs=new Map((board?.leadPlanDrafts??[]).map(r=>[r.id+':'+r.revision,r]));
 return (board?.productRequests??[]).filter(r=>r.state==='approved'&&!r.task_plan&&!rooms.has(r.id+':'+r.revision)).map(row=>{
  const job=jobs.get(row.id+':'+row.revision);
  const badge=job?.state==='running'?'等待 Lead 回复':job?.state==='uncertain'?'送达未确认，只核对不重发':
   job?.state==='roster_followup_ready'?'可用名单已变化 · 重新分工':job?.state==='not_submitted'?'原请求未提交 · 可重试':job?.state==='retry_limit'?'未提交重试已达上限':job?.state==='settled'?'Lead 已回复，待核对结果':board.leadPlanDraftEnabled?'已批准 · 可请 Lead 分工':'已批准 · 此控制台未接通分工投递';
  return {kind:'proposal',row,title:displayRequestTitle(row.body),badge,action:'查看方案与下一步'};
 });
}

export function renderOwnerInbox(root,items,{node,open,showAll,limit=3,title='待我处理',icon}){
 root.replaceChildren();
 const header=node('div',undefined,'owner-inbox-header');
 const heading=node('h2',title,icon?'team-module-title':undefined);
 if(icon)heading.prepend(icon);
 header.append(heading,node('span',String(items.length),'owner-inbox-count'));
 root.append(header);
 if(!items.length){
  root.append(node('p','没有需要你处理的事项。员工的分工确认在工作聊天查看。','owner-inbox-empty'));
  return;
 }
 for(const item of items.slice(0,limit)){
  const row=node('div',undefined,'owner-inbox-row'),summary=node('div',undefined,'owner-inbox-summary');
  summary.append(node('small',item.badge),node('strong',item.title));
  const button=node('button',item.action,'owner-inbox-action');
  button.type='button';button.onclick=()=>open(item);
  row.append(summary,button);root.append(row);
 }
 if(items.length>limit){
  const all=node('button','查看全部 '+items.length+' 项','owner-inbox-all');
  all.type='button';all.onclick=showAll;root.append(all);
 }
}


export function orderWorkContacts(members){
 return [...(members??[])].sort((a,b)=>Number(b.role==='lead')-Number(a.role==='lead'));
}

// The formal server supplies roster and workflow records, not the lab-only inbox.
export function formalChatRoster(board){
 return orderWorkContacts((board?.members??[]).filter(m=>m&&typeof m.id==='string'&&typeof m.name==='string'&&m.state!=='retired'));
}

const displayChatTime=new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function appendMessageTime(message,at,node,{recorded=false}={}){
 const date=typeof at==='number'&&Number.isFinite(at)&&at>0?new Date(at):
  typeof at==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(at)?new Date(at):null;
 if(!date||!Number.isFinite(date.getTime())){
  message.append(node('small','时间未记录','im-message-time'));return;
 }
 const time=node('time',displayChatTime.format(date),'im-message-time');
 time.dateTime=date.toISOString();time.title=recorded?'需求登记时间（不代表投递）':date.toLocaleString();
 message.append(time);
}

export function renderThreadMessage(root,{who,body,kind,at,recorded=false,role,replySource,sourceUrl},{node,renderBody,avatar}){
 if(typeof body!=='string'||!body.trim())return;
 const line=node('div',undefined,'im-message-row '+kind);
 if(kind==='employee'&&avatar&&role)line.append(avatar(role));
 const entry=node('article',undefined,'work-chat-bubble '+kind);
 entry.append(node('strong',who));
 if(replySource?.provider==='chatgpt'&&replySource.adapter==='chatdock-observed'){entry.append(node('small',replySource.historicalModelVerified===false?'ChatGPT · 原网页回复已核对（历史模型未核实；不可自动提案）':'ChatGPT · 原网页已核对（非原生回执）','work-chat-reply-source'));}
 if(replySource?.provider==='chatgpt'&&replySource.adapter==='chatdock'){
  entry.append(node('small','ChatGPT · ChatDock'+(replySource.model?' · '+replySource.model:''),'work-chat-reply-source'));
 }
 renderBody(entry,body,node,{format:kind==='employee'&&(!replySource||replySource.format==='markdown')?'markdown':'plain'});
 if(typeof sourceUrl==='string'&&/^https:\/\/chatgpt\.com\/g\/g-p-[a-f0-9]{32}\/c\/[a-f0-9-]{36}$/.test(sourceUrl)){
  const link=node('a','查看原会话','work-chat-reply-origin');link.href=sourceUrl;link.target='_blank';link.rel='noopener noreferrer';entry.append(link);
 }
 appendMessageTime(entry,at,node,{recorded});
 line.append(entry);root.append(line);
}

export function renderFormalConversation(root,board,lead,{node,renderBody,onApproval,avatar}){
 const scroll=root.scrollTop,follow=!root.childElementCount||root.scrollHeight-root.clientHeight-scroll<64;
 root.replaceChildren();
 const records=(board.productRequests??[]).slice().sort((a,b)=>(a.created_at??0)-(b.created_at??0));
 const bubble=(who,body,kind,at,recorded=false)=>renderThreadMessage(root,{who,body,kind,at,recorded,role:lead.role},{node,renderBody,avatar});
 for(const row of records){
  bubble('我 · 项目负责人',row.body,'owner',row.created_at,true);
  for(const msg of row.dialogue??[]){
   bubble(msg.kind==='question'?lead.name+' · 技术负责人':'我 · 项目负责人',msg.body,msg.kind==='question'?'employee':'owner',msg.at??msg.created_at);
  }
  bubble(lead.name+' · 技术负责人'+(row.proposal_source==='observed_owner_review'?' · 人工核对的原网页回复（模型未证实）':''),row.proposal,'employee',row.proposal_at);
  root.append(onApproval(row,'proposal'));
 }
 if(!records.length)root.append(node('p','暂无与 Leader 相关的正式需求记录。','muted'));
 for(const {kind,row} of listOwnerActions(board,role=>role))if(kind==='hire')root.append(onApproval(row,kind));
 root.scrollTop=follow?root.scrollHeight:scroll;
}

export function roomParticipantsForAvatar(room,board){
 const plan=(board?.taskPlanReviews??[]).find(p=>p.requestId===room.requestId&&p.requestRevision===room.requestRevision&&p.version===room.version);
 const ids=[...new Set((plan?.nodes??[]).map(n=>n.memberId).filter(Boolean))];
 const roster=new Map((board?.members??[]).map(m=>[m.id,m]));
 return ids.map(id=>roster.get(id)).filter(Boolean);
}
