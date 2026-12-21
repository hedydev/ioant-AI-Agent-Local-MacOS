const current=new Set(['idle','working','waiting']);
function laneMember(l){return l?.member??l?.memberId;}
const officeCodes={idle:'空闲',waiting:'等待中',unbound:'未绑定',working:'工作中',uncertain:'待核对',replacement_pending:'待替换',handoff_pending:'待交接',unknown:'状态未知'};
export function officeState(board,projectKey){
 const people=(board?.members??[]).filter(m=>m&&typeof m.id==='string'&&m.state!=='retired');
 const ids=new Map(people.map(m=>[m.id,m])), lanes=(board?.responseLanes??[]).filter(l=>ids.get(laneMember(l))?.generation===l.generation&&(!l.project||l.project===projectKey));
 const tasks=new Map((board?.tasks??[]).filter(t=>t?.id).map(t=>[t.id,t]));
 const messages=new Map((board?.recentMessages??[]).filter(m=>m?.id&&(!m.project||m.project===projectKey)).map(m=>[m.id,m]));
 const staff=people.map(m=>{
  const task=tasks.get(m.task_id);
  const lane=lanes.find(l=>laneMember(l)===m.id);
  const ownedTask=task&&(task.memberId??task.member_id??m.id)===m.id?task:null;
  const actualWorking=current.has(m.state)&&(m.state==='working'||ownedTask?.state==='running');
  const state=lane?.state==='uncertain'?'uncertain':actualWorking?'working':officeCodes[m.state]?m.state:'unknown';
  const title=actualWorking&&ownedTask?.state==='running'&&typeof ownedTask.title==='string'?ownedTask.title:'';
  return {id:m.id,name:m.name||'员工',role:m.role||'employee',state,label:officeCodes[state],title,busy:actualWorking||lane?.state==='running'||lane?.state==='uncertain'};
 });
 const byId=new Map(staff.map(s=>[s.id,s])),active=new Set(),pairs=[];
 for(const l of lanes){
  if(l.kind!=='message'||l.state!=='running'||typeof l.work_key!=='string'||!l.work_key.startsWith('msg:'))continue;
  const row=messages.get(l.work_key.slice(4));
  if(!row||row.ack_at||row.recipient!==laneMember(l)||row.sender===row.recipient||
     !current.has(ids.get(row.sender)?.state)||!current.has(ids.get(row.recipient)?.state)||
     active.has(row.sender)||active.has(row.recipient))continue;
  // A queued or recent message alone never moves a character.
  pairs.push({from:byId.get(row.sender),to:byId.get(row.recipient)});
  active.add(row.sender);active.add(row.recipient);
 }
 return {staff:staff.map(s=>({...s,inConversation:active.has(s.id)})),pairs,hasMessageTransport:board?.messageDeliveryEnabled===true};
}
