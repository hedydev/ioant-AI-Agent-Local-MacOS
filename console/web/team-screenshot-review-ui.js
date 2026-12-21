const LABELS={pending:'待审批',approved:'已授权 · 未必已发送',rejected:'已拒绝',revoked:'已撤销'};
const transitions={approve:'approved',reject:'rejected',revoke:'revoked'};
const actions={approve:'授权转发',reject:'拒绝',revoke:'撤销授权'};

export function screenshotReviewCards(board,project,contact){
 if(!project||!contact?.id||!Array.isArray(board?.employeeScreenshotReviews))return [];
 const member=(id,g)=>board.members?.find(m=>m.id===id&&m.generation===g&&m.state!=='retired');
 return board.employeeScreenshotReviews.filter(r=>r?.projectKey===project&&Object.hasOwn(LABELS,r.state)&&
  ((r.memberId===contact.id&&r.generation===contact.generation)||(r.recipientId===contact.id&&r.recipientGeneration===contact.generation)))
  .flatMap(r=>{const from=member(r.memberId,r.generation),to=member(r.recipientId,r.recipientGeneration);
   return from&&to?[{...r,fromName:from.name,toName:to.name}]:[];});
}

export function renderScreenshotReviewCards(root,board,contact,{project,node,isCurrent,api,refresh}){
 if(!isCurrent())return;
 const rows=screenshotReviewCards(board,project,contact);
 if(!rows.length)return;
 const doc=root.ownerDocument;
 const button=(label,click)=>{const b=node('button',label);b.type='button';b.onclick=click;return b;};
 const container=node('section',undefined,'im-system-card');
 container.setAttribute('aria-label','截图转发审批');
 for(const r of rows){
  const card=node('div');
  card.append(node('strong','截图转发 · '+LABELS[r.state]),node('p',r.name+' · '+r.fromName+' → '+r.toName),
   button('查看截图审批',()=>{
    if(!isCurrent()||doc.querySelector('.screenshot-review-dialog[open]'))return;
    const dialog=node('dialog',undefined,'chat-recovery-dialog screenshot-review-dialog');
    dialog.setAttribute('aria-label','截图转发审批详情');
    const status=node('p',undefined,'muted');status.setAttribute('role','status');
    const close=button('关闭',()=>dialog.close());
    const top=node('div',undefined,'projects-head');top.append(node('h2','截图转发审批'),close);
    dialog.append(top,node('p',r.fromName+' → '+r.toName+' · '+LABELS[r.state]),
     node('p','文件：'+r.name+' · '+r.size+' 字节'),
     node('p','任务：'+r.taskId+' · 版本 '+r.taskRevision),
     node('p','Git 提交：'+r.branch+' · '+r.commit),
     node('p','SHA-256：'+r.sha256),
     node('p','请在对应提交中核对原图。授权只允许这张图发至指定会话，不会立即发送。'));
    const controls=[];
    let used=false;
    for(const d of r.state==='pending'?['approve','reject']:r.state==='approved'?['revoke']:[]){
     const b=button(actions[d],async()=>{
      if(!isCurrent()||!dialog.open||used)return;
      used=true;for(const x of controls)x.disabled=true;
      try{
       const receipt=await api('decideScreenshotReview',{artifactId:r.artifactId,reviewId:r.reviewId,expectedDigest:r.digest,decision:d});
       if(!isCurrent()||!dialog.open)return;
       if(receipt?.projectKey!==project||receipt.artifactId!==r.artifactId||receipt.reviewId!==r.reviewId||
         receipt.digest!==r.digest||receipt.state!==transitions[d])throw Error('unverified');
       status.textContent='已记录：'+LABELS[receipt.state]+'。审批未发送消息。';
       await refresh();
      }catch{
       if(isCurrent()&&dialog.open&&!status.textContent)
        status.textContent='未能确认审批结果。请关闭并刷新查看，不要重复操作。';
      }
     });controls.push(b);dialog.append(b);
    }
    dialog.append(status);dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    doc.body.append(dialog);dialog.showModal();
   }));
  container.append(card);
 }
 root.append(container);
}
