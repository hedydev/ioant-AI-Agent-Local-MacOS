import {providerHealthReason} from './team-service-health-ui.js';
export const settingsTones=Object.freeze({ready:'success',pending:'warning',error:'danger',unknown:'neutral'});
export function providerSummary(s){
 if(!s)return {label:'状态未检查',tone:'neutral'};
 if(!s.configured)return {label:'未配置连接',tone:'warning'};
 if(!s.reachable)return {label:s.primary?.reason==='authorization_failed'?'默认连接授权失败':'默认连接失败',tone:'danger'};
 if(!s.compatible)return {label:'Provider 版本不兼容',tone:'danger'};
 if(s.accountsChecked===false)return {label:'服务已连接 · 账号状态未核对',tone:'warning'};
 if(!s.ready)return {label:'已连接 · 等待账号就绪',tone:'warning'};
 if(s.primary?.writeState==='reconciliation_required')return {label:'已连接 · 写入待核对（暂不可新发）',tone:'danger'};
 return {label:'已连接 · 账号就绪',tone:'success'};
}
const jobLabels={queued:'排队',submitting:'准备发送',sent:'已提交',streaming:'正在回复',complete:'完成',error:'失败',uncertain:'待核对',stopped:'已停止'};
const phaseLabels={queued:'排队',preparing:'准备会话',uploading:'附件上传',waiting_sync:'等待响应',thinking:'等待首段回复',replying:'接收回复',confirming:'核对回执',complete:'完成',failed:'失败'};
const readLabels={ok:'成功',authorization:'登录或授权异常',rate_limited:'上游限流',network_unverified:'网络未确认',upstream_error:'上游服务异常',read_failed:'读取失败'};
const localStates={ready:'已就绪',stopped:'已停止',expired:'会话过期',login_required:'需要登录',authenticating:'等待授权',login_pending:'登录未完成',error:'异常',logged_out:'未登录',unknown:'未知'};
const time=v=>typeof v==='number'&&v>=0?v>=1000?(v/1000).toFixed(1)+' 秒':v+' 毫秒':'未记录';
export function providerDiagnosticsText(d){
 if(d?.schema!==1||!d.session)return {summary:'当前版本没有可读取的 ChatDock 诊断。',rows:[]};
 const s=d.session,counts=d.counters??{};
 const summary=[localStates[s.state]??'状态未知',s.presentation==='visible'?'可见窗口':s.presentation==='headless'?'后台模式':'未发现运行窗口',
  s.providerAuthorizationReady===true?'会话授权已确认':'会话授权未确认',
  Number.isInteger(counts.active)?counts.active+' 个在途任务':'任务状态尚未核对',
  Number.isInteger(counts.uncertain)?counts.uncertain+' 个待核对':'',d.truncated?'仅显示最近可用记录':''].filter(Boolean).join(' · ');
 return {summary,rows:(Array.isArray(d.operations)?d.operations:[]).slice(0,12).flatMap(row=>{
  const at=typeof row.at==='number'&&row.at>0?new Date(row.at).toLocaleTimeString():'时间未记录';
  if(row.operation==='conversation_read'&&readLabels[row.result])return [at+' · 读取会话 · '+time(row.durationMs)+' · '+readLabels[row.result]];
  if(row.operation==='provider_job'&&jobLabels[row.state]){
   const pieces=(row.phases??[]).filter(p=>phaseLabels[p.phase]&&typeof p.durationMs==='number').map(p=>phaseLabels[p.phase]+' '+time(p.durationMs)).slice(0,5);
   return [[at,'消息任务',jobLabels[row.state],phaseLabels[row.phase],'已观察 '+time(row.observedMs),...pieces].filter(Boolean).join(' · ')];
  }
  return [];
 })};
}
const nodeLabels={verified:['账号已核对','success'],incompatible:['版本不兼容','danger'],not_ready:['服务未就绪','warning'],account_unverified:['账号或会话配置未核对','warning'],unreachable:['无法连接','danger'],unknown:['状态未知','neutral']};
function renderNodeDirectory(summary,list,data,rename,{ordinary=false}={}){
 if(!summary||!list)return;
 const rows=Array.isArray(data?.nodes)?data.nodes:[];
 summary.textContent=data?.state==='configuration_error'?'节点配置无效，未启用多节点检查。':
  !data?'暂时无法核对节点。':rows.length?'已配置 '+rows.length+(ordinary?' 个普通 Chrome Profile。':' 个节点。'):ordinary?'当前授权项目没有普通 Chrome Profile 记录。':'尚未配置额外的 Provider 节点。';
 list.replaceChildren(...rows.map(row=>{
  const li=document.createElement('li'),connection=providerHealthReason(row.reason)??(Object.hasOwn(nodeLabels,row.state)?nodeLabels[row.state]:nodeLabels.unknown),
    label=row.writeState==='reconciliation_required'?[connection[0]+' · 写入待核对','danger']:row.state==='verified'&&row.writeState==='busy'?['账号已核对 · 正在执行','warning']:connection;
  li.dataset.tone=label[1];const line=document.createElement('span');line.textContent=row.label+' · '+label[0];li.append(line);
  if(data.editable&&rename){
   const edit=document.createElement('button'),field=document.createElement('input'),save=document.createElement('button'),feedback=document.createElement('small');
   edit.type=save.type='button';edit.textContent='编辑名称';save.textContent='保存名称';field.type='text';field.maxLength=80;field.value=row.label;
   field.setAttribute('aria-label','节点显示名称');feedback.setAttribute('role','status');save.hidden=field.hidden=true;
   edit.onclick=()=>{field.hidden=save.hidden=false;edit.hidden=true;field.focus();};
   save.onclick=async()=>{if(save.disabled)return;save.disabled=true;
    try{const r=await rename(row.id,field.value);line.textContent=r.label+' · '+label[0];field.hidden=save.hidden=true;edit.hidden=false;feedback.textContent='已保存';}
    catch{feedback.textContent='未保存，请核对节点名称和权限。';}
    finally{save.disabled=false;}
   };
   li.append(' ',edit,field,save,feedback);
  }
  return li;
 }));
}
export function bindProviderSettings({root,load,rename,onSignal}){
 const nodeSummary=root.querySelector('#providerNodesSummary'),nodeList=root.querySelector('#providerNodesList');
 const ordinarySummary=root.querySelector('#ordinaryProviderProfilesSummary'),ordinaryList=root.querySelector('#ordinaryProviderProfilesList');
 const status=root.querySelector('#chatDockStatus'), button=root.querySelector('#checkChatDock');
 const checked=root.querySelector('#chatDockChecked'), config=root.querySelector('#chatDockConfiguration');
 const diag=root.querySelector('#chatDockRunSummary'),runs=root.querySelector('#chatDockRunOperations');
 function renderDiagnostic(data){
  if(!diag||!runs)return;
  const view=providerDiagnosticsText(data);
  diag.textContent=view.summary;
  runs.replaceChildren(...(view.rows.length?view.rows:['近 15 分钟没有可显示的操作记录。']).map(line=>{
   const row=document.createElement('p');row.className='lobby-hint';row.textContent=line;return row;
  }));
 }
 let pending=false;
 async function refresh(){
  if(pending)return;pending=true;button.disabled=true;status.textContent='检查中…';status.dataset.tone='neutral';
  try{
   const value=await load();
   onSignal?.(value);
   const state=providerSummary(value);
   renderDiagnostic(value.diagnostics);
   renderNodeDirectory(nodeSummary,nodeList,value.providerNodes??{state:'unconfigured'},rename);
   renderNodeDirectory(ordinarySummary,ordinaryList,{nodes:value.providerNodes?.ordinaryProfiles??[]},null,{ordinary:true});
   status.textContent=state.label;status.dataset.tone=state.tone;
   const fields=[
    ['连接凭据',value.configured?'已配置 · 由服务器保管':'未配置',value.configured?'success':'warning'],
    ['接口版本',value.compatible?'Provider API v1.1':'未确认',value.compatible?'neutral':'warning'],
    ['Instant 选择',value.instantSelectionSupported?'已声明支持 · 不代表实际模型':'未确认',value.instantSelectionSupported?'neutral':'warning'],
    ['任务请求去重',value.persistentRequestIds?'已声明支持':'未确认',value.persistentRequestIds?'neutral':'warning'],
    ['完成回执验证',value.verifiedCompletion?'已声明支持':'未确认',value.verifiedCompletion?'neutral':'warning'],
   ];
   config.replaceChildren(...fields.flatMap(([name,description,tone])=>{
    const dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=name;dd.textContent=description;dd.dataset.tone=tone;return [dt,dd];
   }));
  }catch(error){
   status.textContent=error.message==='operator_access_denied'?'无权查看连接状态':'无法读取连接状态';
   status.dataset.tone='danger';config.replaceChildren();renderDiagnostic(null);renderNodeDirectory(nodeSummary,nodeList,null);renderNodeDirectory(ordinarySummary,ordinaryList,null,null,{ordinary:true});
  }finally{checked.textContent='最近检查：'+new Date().toLocaleString();pending=false;button.disabled=false;}
 }
 button.onclick=refresh;
 return refresh;
}
