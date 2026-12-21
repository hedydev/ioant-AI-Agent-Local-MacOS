const receiptLabels=Object.freeze({
 reserved:'已登记',submitting:'正在提交',pending:'等待送达',uncertain:'发送未确认，请核对原请求',
 not_observed:'尚无回执',not_submitted:'未发送',blocked:'会话范围已变化',unverified:'尚未确认附件送达',
 delivered:'已送达 · 未确认阅读',read_reported:'接收方报告已读',synthetic_read_verified:'测试图片已验证读到'
});
export function renderEmployeeScreenshotReceipts(root,board,selected,node){
 if(!selected?.id||!Array.isArray(board?.employeeScreenshotReceipts))return 0;
 const members=new Map((board.members??[]).map(x=>[x.id,x.name]));
 const cards=board.employeeScreenshotReceipts.filter(r=>r&&(r.sender===selected.id||r.recipient===selected.id)&&
  Object.hasOwn(receiptLabels,r.state)&&typeof r.name==='string'&&r.name.length<=96&&/^[a-f0-9]{40}$/.test(r.commit??'')&&
  members.has(r.sender)&&members.has(r.recipient)).slice(0,8);
 if(!cards.length)return 0;
 const section=node('details',undefined,'im-system-card'),summary=node('summary','员工截图交接 · '+cards.length);
 const list=node('ul');
 for(const r of cards){
  const item=node('li');
  item.append(node('strong',r.name),node('span',' '+members.get(r.sender)+' → '+members.get(r.recipient)),
   node('p',receiptLabels[r.state],'muted'),node('small','提交 '+r.commit.slice(0,8),'muted'));
  if(Number.isSafeInteger(r.updatedAt)&&r.updatedAt>0){const time=node('time',new Date(r.updatedAt).toLocaleString());time.dateTime=new Date(r.updatedAt).toISOString();item.append(time);}
  list.append(item);
 }
 section.append(summary,list);root.append(section);return cards.length;
}
