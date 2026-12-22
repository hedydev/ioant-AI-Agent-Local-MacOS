const labels={checking:'正在核验',verified:'会话可用',initializing:'已登记 · 初始化中',missing:'会话失联',unverified:'暂无法核验',onboarded_unverified:'已入职 · 当前连接暂无法核验'};
const notes={checking:'正在向 ChatDock 核对原会话。',verified:'已在当前 ChatGPT 项目找到这个会话。',initializing:'已登记此前核验过的会话；正在等待本次入职的原始确认，实时状态稍后核对。',missing:'当前 ChatGPT 项目内找不到原会话。保留员工、绑定记录和历史，不会自动重建。',unverified:'可能是 ChatDock 未连接、登录失效或核验超时。不会判定会话已删除。',onboarded_unverified:'历史入职回执和绑定仍保留。实时连接未通过核验，暂不能发送工作消息。'};
export function employeeBindingStatus(state){return {label:labels[state]??labels.checking,detail:notes[state]??notes.checking};}
export function employeeSessionTitleText(s){
 if(!s?.desired||s.state==='unverified')return s?.desired?'计划名称：'+s.desired+'（实际名称暂无法核验）':'实际会话名称暂无法核验。';
 if(s.state==='confirmed')return '会话名称：'+s.observed;
 if(s.state==='differs')return '实际名称：'+s.observed+'；计划名称：'+s.desired+'。如需统一，请打开已绑定会话手动改名。';
 return '实际会话名称暂无法核验。';
}
export function paintEmployeeBindingHealth(doc,memberId,generation,state,sessionTitle,checkedAt){
 for(const el of doc.querySelectorAll('[data-live-employee-title]')){
  if(el.dataset.memberId===memberId&&el.dataset.generation===String(generation))el.textContent=employeeSessionTitleText(sessionTitle);
 }
 for(const el of doc.querySelectorAll('[data-live-employee-checked]')){
  if(el.dataset.memberId!==memberId||el.dataset.generation!==String(generation))continue;
  el.hidden=!Number.isFinite(checkedAt)||checkedAt<=0;
  if(!el.hidden){const stamp=new Date(checkedAt);el.dateTime=stamp.toISOString();el.textContent='最近核对 '+stamp.toLocaleTimeString();}
 }
 const {label,detail}=employeeBindingStatus(state);
 for(const el of doc.querySelectorAll('[data-live-employee-binding]')){
  if(el.dataset.memberId!==memberId||el.dataset.generation!==String(generation))continue;
  el.dataset.bindingHealth=state;el.textContent=el.dataset.liveEmployeeBinding==='detail'?detail:label;
 }
 for(const a of doc.querySelectorAll('[data-live-employee-switch]'))if(a.dataset.memberId===memberId&&a.dataset.generation===String(generation)){
  a.dataset.chatMissing=String(state==='missing');a.disabled=state==='missing'||a.dataset.providerDisabled==='true';
  a.title=state==='missing'?'会话已失联，请先重新绑定。':'';
 }
 for(const a of doc.querySelectorAll('[data-live-employee-switch-reason]'))if(a.dataset.memberId===memberId&&a.dataset.generation===String(generation))a.hidden=state!=='missing';
 for(const a of doc.querySelectorAll('[data-live-employee-rebind]'))if(a.dataset.memberId===memberId&&a.dataset.generation===String(generation))a.hidden=state!=='missing';
 for(const a of doc.querySelectorAll('[data-live-employee-link]'))if(a.dataset.memberId===memberId&&a.dataset.generation===String(generation))a.hidden=state==='missing';
}
