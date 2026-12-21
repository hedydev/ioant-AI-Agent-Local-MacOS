const states=new Set(['assigned','running','review','blocked']);
export function choicesForScreenshotEvidence(board,contact){
 if(board?.screenshotEvidenceRegistrationEnabled!==true||!contact?.id)return [];
 const members=new Map((board.members??[]).filter(m=>m.state!=='retired').map(m=>[m.id,m.name]));
 const pairs=[];
 for(const m of (board.recentMessages??[]).slice(0,50)){
  if(!m?.id||!members.has(m.sender)||!members.has(m.recipient)||m.sender===m.recipient||
     m.sender!==contact.id&&m.recipient!==contact.id)continue;
  for(const t of (board.tasks??[]).filter(t=>t.memberId===m.sender&&states.has(t.state)&&Number.isSafeInteger(t.revision)&&t.revision>0)){
   pairs.push({messageId:m.id,taskId:t.id,taskRevision:t.revision,label:(t.title??t.id)+' · '+members.get(m.sender)+' → '+members.get(m.recipient)+' · '+m.id.slice(0,8)});
   if(pairs.length>=50)return pairs;
  }
 }
 return pairs;
}
export function renderScreenshotEvidenceRegistration(root,board,contact,{project,node,isCurrent,api,refresh}){
 const rows=choicesForScreenshotEvidence(board,contact);
 if(!rows.length||!isCurrent())return;
 const doc=root.ownerDocument;
 const show=node('button','登记截图证据');show.type='button';root.append(show);
 show.onclick=()=>{
  if(!isCurrent()||doc.querySelector('.screenshot-registration-dialog[open]'))return;
  const dlg=node('dialog',undefined,'chat-recovery-dialog screenshot-registration-dialog');
  dlg.setAttribute('aria-label','登记截图证据');
  const form=node('form'),title=node('h2','登记截图证据'),select=node('select'),name=node('input'),
   task=node('label','任务与消息'),file=node('label','Git 中的截图文件名'),status=node('p','');
  task.append(select);file.append(name);
  select.required=true;
  const empty=node('option','请选择任务与消息');empty.value='';select.append(empty);
  rows.forEach((r,i)=>{const option=node('option',r.label);option.value=String(i);select.append(option);});
  name.required=true;name.maxLength=96;name.placeholder='例如 bug.png';
  status.setAttribute('role','status');
  const cancel=node('button','关闭'),submit=node('button','登记待审批');
  cancel.type='button';cancel.onclick=()=>dlg.close();submit.type='submit';let sent=false;
  form.onsubmit=async event=>{
   event.preventDefault();
   if(sent||!dlg.open||!isCurrent()||select.value==='')return;
   const r=rows[Number(select.value)],fileName=name.value.trim();
   if(!r||!/^[-A-Za-z0-9][A-Za-z0-9._-]{0,90}\.(?:png|jpe?g)$/i.test(fileName)){status.textContent='请输入 PNG 或 JPG 文件名，不要填写路径。';return;}
   sent=true;submit.disabled=true;
   try{
    const out=await api('registerScreenshotEvidence',{taskId:r.taskId,taskRevision:r.taskRevision,messageId:r.messageId,fileName});
    if(!isCurrent()||!dlg.open)return;
    if(out?.projectKey!==project||out.taskId!==r.taskId||out.messageId!==r.messageId||!out.reviewId)throw Error('screenshot_registration_unverified');
    status.textContent=out.state==='pending'?'已登记，等待审批。没有发送消息。':'该原图已经登记，没有重复创建。';
    await refresh();
   }catch{if(isCurrent()&&dlg.open&&!status.textContent)status.textContent='登记未确认。请刷新后检查任务版本、会话绑定和已提交的截图。';}
  };
  form.append(title,node('p','先把 PNG/JPG 提交到当前任务的 artifacts/screenshots/。这里只登记，不发送。'),task,file,cancel,submit,status);
  dlg.append(form);dlg.addEventListener('close',()=>dlg.remove(),{once:true});doc.body.append(dlg);dlg.showModal();
 };
}
