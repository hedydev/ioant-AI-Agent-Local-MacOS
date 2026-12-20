const states={planned:'已授权，等待执行',observing:'正在核对这一步的回执',ready:'可在本机打开',
 blocked:'测试修复后仍未通过，待 Lead 处理',expired:'本机预览已过期',paused:'交付已暂停',scope_changed:'授权范围已变更，交付不会自动续跑'};
const steps={implement:'开发',verify:'测试验证',repair:'修复',preview:'本机预览'};
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
export function renderAutonomousDelivery(root,delivery,{approve,now=Date.now()}={}){
 if(!root)return;root.replaceChildren();root.hidden=!delivery;if(!delivery)return;
 root.append(el('h3','自动交付'),el('p',delivery.title+' · '+delivery.phaseTitle+' · 方案第 '+delivery.version+' 版'));
 if(delivery.state==='approval'&&delivery.proposal&&typeof approve==='function'){
  const details=el('details'),summary=el('summary','查看本次开工授权'),confirm=el('button','确认并开始交付');
  confirm.type='button';confirm.onclick=()=>approve({...delivery.proposal,confirm:true});
  details.append(summary,el('p','仅执行上面的阶段。确认后由团队开发、验证并准备本机预览；不会推送、发布或放开后续阶段。'),confirm);root.append(details);
  return;
 }
 const expired=delivery.state==='ready'&&!(delivery.expiresAt>now);
 const label=states[expired?'expired':delivery.state]??'等待 Lead 核对';
 const line=el('p',label+(steps[delivery.step]&&['planned','observing'].includes(delivery.state)?' · '+steps[delivery.step]:''));
 line.setAttribute('role','status');root.append(line);
 if(!expired&&delivery.state==='ready'&&typeof delivery.url==='string'&&/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}\/$/.test(delivery.url)){
  const link=el('a','打开本机预览');link.href=delivery.url;link.target='_blank';link.rel='noopener noreferrer';root.append(link);
  if(Number.isSafeInteger(delivery.testsPassed))root.append(el('p',delivery.testsPassed+' 项开发测试通过 · '+delivery.shortCommit));
 }
}
