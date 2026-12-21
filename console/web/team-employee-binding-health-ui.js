const labels={checking:'正在核验',verified:'会话可用',missing:'会话失联',unverified:'暂无法核验'};
const notes={checking:'正在向 ChatDock 核对原会话。',verified:'已在当前 ChatGPT 项目找到这个会话。',missing:'当前 ChatGPT 项目内找不到原会话。保留员工、绑定记录和历史，不会自动重建。',unverified:'可能是 ChatDock 未连接、登录失效或核验超时。不会判定会话已删除。'};
export function employeeBindingStatus(state){return {label:labels[state]??labels.checking,detail:notes[state]??notes.checking};}
export function paintEmployeeBindingHealth(doc,memberId,generation,state){
 const {label,detail}=employeeBindingStatus(state);
 for(const el of doc.querySelectorAll('[data-live-employee-binding]')){
  if(el.dataset.memberId!==memberId||el.dataset.generation!==String(generation))continue;
  el.dataset.bindingHealth=state;el.textContent=el.dataset.liveEmployeeBinding==='detail'?detail:label;
 }
 for(const a of doc.querySelectorAll('[data-live-employee-link]'))if(a.dataset.memberId===memberId&&a.dataset.generation===String(generation))a.hidden=state==='missing';
}
