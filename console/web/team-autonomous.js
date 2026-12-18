const $=s=>document.querySelector(s);
let busy=false;
async function api(action,fields={}){
 const projectKey=$('#project').value.trim();
 if(!projectKey)throw Error('请输入项目 Key');
 const r=await fetch('/api/team/operator',{method:'POST',headers:{'content-type':'application/json','x-console-token':$('meta[name=console-token]').content},body:JSON.stringify({projectKey,action,...fields})});
 const data=await r.json();
 if(!r.ok)throw Error(data.reason||'请求失败');
 return data;
}
function render(id,rows,format){
 const parent=$(id);parent.replaceChildren();
 for(const row of rows??[]){const card=document.createElement('article');card.textContent=format(row);parent.append(card);}
 if(!parent.childNodes.length)parent.textContent='暂无记录';
}
async function refresh(){
 const b=await api('board');
 render('#members',b.members,m=>[m.name,m.role,m.state,'g'+m.generation,m.task_id].filter(Boolean).join(' · '));
 render('#tasks',b.tasks,t=>[t.title,t.state,'r'+t.revision].join(' · '));
 render('#recovery',b.recoveryRequired,d=>[d.taskId,d.memberId,d.state,d.dispatchId].join(' · '));
 render('#workspaces',b.workspaces,w=>[w.branch,w.state,w.task_id].join(' · '));
}
async function run(fn){
 if(busy)return;busy=true;
 const buttons=[...document.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
 $('#status').textContent='处理中…';
 try{await fn();$('#status').textContent='已更新 '+new Date().toLocaleTimeString();}
 catch(e){$('#status').textContent=e.message+'；请核对状态后再操作。';}
 finally{busy=false;buttons.forEach(b=>b.disabled=false);}
}
$('#refresh').onclick=()=>run(refresh);
for(const action of ['start','stop','tick'])$('#'+action).onclick=()=>run(async()=>{await api(action);await refresh();});
$('#createMember').onclick=()=>run(async()=>{await api('createMember',{name:$('#name').value.trim(),role:$('#role').value});await refresh();});
$('#createTask').onclick=()=>run(async()=>{await api('createTask',{task:{title:$('#title').value.trim(),requirements:$('#requirements').value.trim(),acceptance:$('#acceptance').value.trim()}});await refresh();});
