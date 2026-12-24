const known={
 verified:['正常','success'],
 not_ready:['未就绪','warning'],
 unreachable:['未连接','danger'],
 incompatible:['接口不兼容','danger'],
 account_unverified:['账号待核验','warning'],
 configuration_error:['配置错误','danger'],
 unconfigured:['未配置','neutral'],
 unknown:['未检查','neutral']
};
const reasons={authorization_failed:['授权失败','danger'],connection_failed:['连接失败','danger'],account_check_unknown:['账号未核对','warning'],browser_session_error:['浏览器不可用','danger'],cdp_disconnected:['浏览器 CDP 断开','danger'],profile_mismatch:['账号不匹配','danger'],profile_not_ready:['账号未就绪','warning'],connection_timeout:['连接超时','danger'],login_required:['需要重新登录','danger'],bridge_connected_unverified:['已连接 · 账号待核验','warning'],bridge_disconnected:['Bridge 未连接','danger'],bridge_not_observed:['尚无精确连接证据','neutral']};
export function providerHealthReason(reason){return Object.hasOwn(reasons,reason)?reasons[reason]:null;}

export function providerHealthRows(data,{stale=false}={}){
 const checkedAt=Number.isSafeInteger(data?.checkedAt)?data.checkedAt:null;
 const ordinary=Array.isArray(data?.ordinaryProfiles)?data.ordinaryProfiles.filter(n=>n?.transport==='chrome_bridge'):[];
 const raw=Array.isArray(data?.nodes)&&data.nodes.length?data.nodes:[{id:'providers',label:'AI Providers',state:data?.state}];
 const legacy=ordinary.length?raw.map(n=>({...n,label:(n.label??'Provider')+' · Provider API'})):raw;
 return [{id:'black-relay',label:'Black Relay',state:data&&!stale?'verified':'unknown'},{id:'default-provider',label:ordinary.length?'默认 Provider API':'默认连接',...(data?.primary??{state:'unknown'})},...legacy,...ordinary.map(n=>({...n,label:n.label+' · Chrome Bridge'}))].map(n=>{
  const write=n.writeState==='reconciliation_required'?['写入待核对','danger']:n.writeState==='busy'?['正在执行','warning']:null;
  const connection=providerHealthReason(n.reason)??(Object.hasOwn(known,n.state)?known[n.state]:known.unknown);
  const [status,tone]=stale?known.unknown:n.state==='verified'&&write?write:n.writeState==='reconciliation_required'?[connection[0]+' · 写入待核对','danger']:connection;
  return {id:n.id??n.label,name:typeof n.label==='string'?n.label:'AI Providers',status,tone,checkedAt};
 });
}
export function bindServiceHealth({root,request,icon,onHostMetrics,now=Date.now,intervalMs=30000}){
 const strip=root.querySelector('#serviceHealthStrip'),notice=root.querySelector('#serviceHealthNotice');if(!strip)return;
 let last=null,checked=Number.NEGATIVE_INFINITY,running=false,lastSignature='',noticeTimer=null,currentRows=[];
 const observers=new Set();
 const observedTone=new Map();
 function notifyTransition(rows){
  const messages=[];
  for(const row of rows){
   const old=observedTone.get(row.id);
   if(['success','danger'].includes(row.tone))observedTone.set(row.id,row.tone);
   if(old==='success'&&row.tone==='danger')messages.push(row.name+' · '+row.status);
   if(old==='danger'&&row.tone==='success')messages.push(row.name+' 已恢复');
  }
  if(!notice||!messages.length)return;
  const doc=strip.ownerDocument,label=doc.createElement('span');
  label.textContent=messages.join('；')+'，查看服务状态';
  notice.replaceChildren(...[icon?.('roles'),label].filter(Boolean));notice.hidden=false;
  clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{notice.hidden=true;},12000);
 }
 function render(data,stale=false){
  onHostMetrics?.(data?.hostMetrics,{stale});
  const rows=providerHealthRows(data,{stale});
  const signature=JSON.stringify(rows);
  if(signature===lastSignature)return;
  lastSignature=signature;currentRows=rows;for(const observer of observers)observer(rows);
  if(!stale)notifyTransition(rows);
  const doc=strip.ownerDocument;
  const chips=rows.map(row=>{
   const link=doc.createElement('a'),name=doc.createElement('strong'),status=doc.createElement('span');
   link.href='#providers';link.className='service-health-chip';link.dataset.tone=row.tone;
   name.textContent=row.name;status.className='service-health-state';status.textContent=row.status;
   const timestamp=row.checkedAt?new Date(row.checkedAt).toLocaleTimeString():null;
   link.title=row.name+' · '+row.status+(timestamp?' · 最近核对 '+timestamp:'')+' · 打开 AI Providers 查看详情';
   link.setAttribute('aria-label',link.title);const symbol=icon?.('providers');if(symbol)link.append(symbol);
   link.append(name,status);return link;
  });
  if(rows[0]?.checkedAt){
   const checked=new Date(rows[0].checkedAt),time=doc.createElement('time');
   time.className='service-health-checked';time.dateTime=checked.toISOString();
   time.textContent=(stale?'上次 ':'')+checked.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});chips.push(time);
  }
  strip.replaceChildren(...chips);
 }
 function accept(data,directBase=undefined){
  if(!Array.isArray(data?.nodes))throw Error('invalid_status');
  // A fresh, sole polling request can establish a new clock baseline after
  // rollback. Delayed detail requests cannot overwrite a newer observation.
  if(last&&Number(data.checkedAt)<Number(last.checkedAt)&&directBase!==last)return;
  last=data;render(last);
 }
 async function refresh(scheduled=false){
  const age=now()-checked;
  if(root.hidden||running||(!scheduled&&age>=0&&age<intervalMs))return;
  running=true;checked=now();const directBase=last;
  try{accept(await request({action:'providerNodeSignals'}),directBase);}
  catch{render(last,true);}
  finally{running=false;}
 }
 render(null);void refresh();
 const timer=setInterval(()=>void refresh(true),intervalMs);
 const onShow=()=>{if(!root.hidden)void refresh();};
 root.addEventListener('visibilitychange',onShow);
 return {subscribe(observer){observers.add(observer);observer(currentRows);return ()=>observers.delete(observer);},acceptDetails(data){if(Array.isArray(data?.providerNodes?.nodes))accept({...data.providerNodes,primary:data.primary,checkedAt:data.checkedAt??data.providerNodes.checkedAt});},
  stop(){clearInterval(timer);clearTimeout(noticeTimer);root.removeEventListener('visibilitychange',onShow);}};
}


export function bindServiceHealthDialog({dialog,list,stamp,service,icon}){
 if(!dialog)return {open(){},close(){}};
 service?.subscribe(rows=>{
  list.replaceChildren(...rows.map(row=>{
   const item=list.ownerDocument.createElement('li'),name=list.ownerDocument.createElement('strong'),state=list.ownerDocument.createElement('span');
   item.dataset.tone=row.tone;name.textContent=row.name;state.textContent=row.status;
   const symbol=icon?.('providers');if(symbol)item.append(symbol);
   item.append(name,state);return item;
  }));
  const at=rows[0]?.checkedAt;stamp.hidden=!at;
  if(at){const t=new Date(at);stamp.dateTime=t.toISOString();stamp.textContent='最近核对 '+t.toLocaleTimeString();}
 });
 return {open(){if(!dialog.open)dialog.showModal();},close(){if(dialog.open)dialog.close();}};
}
