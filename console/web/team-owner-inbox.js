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

export function renderOwnerInbox(root,items,{node,open,showAll,limit=3}){
 root.replaceChildren();
 const header=node('div',undefined,'owner-inbox-header');
 header.append(node('h2','待我处理'),node('span',String(items.length),'owner-inbox-count'));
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
