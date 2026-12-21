export function createHandoffSignoffPanel({doc,api,project,isCurrent,card,pkg,refresh}){
 const node=(tag,text)=>{const e=doc.createElement(tag);if(text)e.textContent=text;return e;};
 const detail=node('details'),title=node('summary','让新 Chat 签收'),label=node('label','同一 Project 下新 Chat 的完整链接');
 const input=node('input'),prepare=node('button','生成签收文字'),status=node('p'),output=node('div');
 input.type='url';input.maxLength=2048;input.placeholder='https://chatgpt.com/g/…/c/…';label.append(input);
 status.setAttribute('role','status');prepare.type='button';
 detail.append(title,node('p','先在对应 Project 打开一个新 Chat。下面仅生成你手动粘贴的签收文字，不发送、不换绑、不派工。'),label,prepare,status,output);
 let sequence=0;
 const valid=(r,pin)=>r?.projectKey===project&&r.memberId===card.memberId&&r.generation===card.generation&&
  r.targetGeneration===card.generation+2&&r.packageDigest===pin.packageDigest&&r.bindingChanged===false&&r.dispatched===false;
 const explain={
  scope:'交接证据或会话绑定已变化',signoff:'尚无目标 Chat 的有效签收',
  localWork:'旧任务、派工或工作区尚未结清',oldChat:'未确认旧 Chat 空闲',
  newChat:'未确认新 Chat 空闲',oldAccess:'没有确认旧 Chat 的执行权限已撤销',
  policy:'当前项目尚未启用换绑和新会话初始化',
 };
 function addReadiness(pin,result,current){
  const inspect=node('button','检查能否换绑');inspect.type='button';output.append(inspect);
  inspect.onclick=async()=>{
   if(!current())return;
   inspect.disabled=true;status.textContent='正在检查换绑条件…';
   try{
    const r=await api('inspectChatHandoffSwitch',{...pin,signoffId:result.id});
    if(!current())return;
    if(!valid(r,pin)||r.taskTransferred!==false||!Array.isArray(r.blockers)||
     !['blocked','ready_for_operator_review'].includes(r.state))throw Error('unverified');
    const summary=node('ul');
    for(const code of r.blockers){
     const suffix=code==='oldAccess'&&r.checks?.oldAccess==='verifier_missing'?'（当前没有撤销校验服务）':'';
     summary.append(node('li',(explain[code]??'存在未核对条件')+suffix));
    }
    output.querySelector('ul')?.remove();output.querySelector('.stage-signed-switch')?.remove();output.querySelector('.chat-fence-reference')?.remove();
    if(r.blockers.includes('oldAccess')&&r.fenceScope?.operationId===result.id){
     const details=node('details'),head=node('summary','管理员停发校验范围'),json=node('pre',JSON.stringify(r.fenceScope,null,2));
     details.className='chat-fence-reference';details.append(head,node('p','这是校验范围，不是停发凭证。只供本机管理员核对；此处不会替你撤权。'),json);output.append(details);
    }
    if(r.blockers.length)output.append(summary);
    if(r.state==='ready_for_operator_review'&&!r.blockers.length){
     const confirm=node('details'),trigger=node('summary','准备换绑…'),stage=node('button','确认停用旧 Chat');
     confirm.className='stage-signed-switch';stage.type='button';
     confirm.append(trigger,node('p','停用后，新 Chat 仍需单独初始化。不会转移旧任务、重发旧消息或立即派工。'),stage);output.append(confirm);
     stage.onclick=async()=>{
      if(!current())return;
      stage.disabled=true;status.textContent='正在按这份签收准备换绑…';
      try{
       const done=await api('stageSignedChatHandoff',{...pin,signoffId:result.id,confirm:true});
       if(!current())return;
       if(done?.projectKey!==project||done.memberId!==card.memberId||done.sourceGeneration!==card.generation||
        done.targetGeneration!==card.generation+2||done.signoffId!==result.id||done.oldChatDetached!==true||
        done.taskTransferred!==false||done.dispatched!==false||
        !['awaiting_initialization','new_chat_bound'].includes(done.state))throw Error('not_verified');
       status.textContent=done.state==='awaiting_initialization'?'旧 Chat 已停用。到项目工作台初始化新 Chat。':'已核对新 Chat 绑定。未派工。';
       confirm.remove();
       if(typeof refresh==='function')void Promise.resolve().then(refresh).catch(()=>{});
      }catch{if(current())status.textContent='没有确认到切换结果。请刷新工作台核对，别重复操作。';}
     };
    }
    status.textContent=r.state==='ready_for_operator_review'?'当前证据齐备，可由负责人另行审批。未修改绑定。':'先解决下面的问题。未修改绑定或转移任务。';
   }catch{if(current())status.textContent='状态已变化或无法核对。请刷新后重试，未切换。';}
   finally{inspect.disabled=false;}
  };
 }
 prepare.onclick=async()=>{
  if(!isCurrent(project)||!input.value.trim())return;
  const revision=++sequence,pin={memberId:card.memberId,expectedGeneration:card.generation,expectedDigest:card.digest,packageDigest:pkg.digest,targetUrl:input.value.trim()};
  const current=()=>detail.isConnected&&isCurrent(project)&&sequence===revision&&input.value.trim()===pin.targetUrl;
  prepare.disabled=true;status.textContent='正在核实接收 Chat…';output.replaceChildren();
  try{
   const result=await api('prepareChatHandoffSignoff',pin);
   if(!current())return;
   if(!valid(result,pin))throw Error('unverified');
   if(result.state==='receipt_verified'){status.textContent='已核对签收。未换绑，未派工。';addReadiness(pin,result,current);return;}
   if(result.state!=='awaiting_chat_receipt'||typeof result.text!=='string'||typeof result.id!=='string')throw Error('unverified');
   const text=node('textarea');text.readOnly=true;text.value=result.text;text.rows=5;
   text.setAttribute('aria-label','手动粘贴到目标 Chat 的签收文字');
   const verify=node('button','核对签收回复');verify.type='button';
   output.append(node('p','请将下面的文字原样发到该 Chat。只回签收标记。'),text,verify);
   status.textContent='等待目标 Chat 签收。';
   verify.onclick=async()=>{
    if(!current())return;
    verify.disabled=true;status.textContent='正在核对目标 Chat 的回复…';
    try{
     const r=await api('verifyChatHandoffSignoff',{...pin,signoffId:result.id});
     if(!current())return;
     if(!valid(r,pin)||r.id!==result.id)throw Error('unverified');
     status.textContent=r.state==='receipt_verified'?'已核对签收。未换绑，未派工。':'尚未核对到目标 Chat 的有效签收。不要重复发送。';
     if(r.state==='receipt_verified'){verify.remove();addReadiness(pin,r,current);}
    }catch{if(current())status.textContent='签收未确认，请核对当前项目、Chat 链接和签收文字。';}
    finally{verify.disabled=false;}
   };
  }catch{if(current())status.textContent='无法生成签收。请确认是同项目的新 Chat，且旧会话及交接单状态未变化。';}
  finally{prepare.disabled=false;}
 };
 input.oninput=()=>{sequence++;output.replaceChildren();status.textContent='';prepare.disabled=false;};
 return detail;
}
