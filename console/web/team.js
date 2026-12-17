const $=s=>document.querySelector(s),status=$('#status')
const state={ready:'待领取',working:'开发中',review:'待审核',testing:'测试中',tested:'测试通过',failed:'验证失败',unknown:'结果未确认',publishing:'推送中',published:'已推送',push_unknown:'推送待核查',closed:'已完成',cancelled:'已取消'}
const errors={revision_conflict:'已有新进度，请刷新后重试',file_busy:'文件已被其他任务占用',head_changed:'基准已变化，请重新核对版本',invalid_transition:'当前状态不允许这项操作'}
let board
function el(parent,tag,text,click){
 const n=document.createElement(tag)
 n.textContent=text
 if(click)n.onclick=click
 parent.append(n)
 return n
}
async function api(action,fields={}){
 const r=await fetch('/api/team',{method:'POST',headers:{'content-type':'application/json','x-console-token':$('meta[name=console-token]').content},body:JSON.stringify({action,...fields})})
 const data=await r.json()
 if(!r.ok)throw Error(errors[data.reason]||data.reason||'请求失败')
 return data
}
function show(title,text,accept){
 const d=$('#confirm')
 $('#heading').textContent=title
 $('#confirm pre').textContent=text
 $('#ok').hidden=!accept
 $('#ok').onclick=()=>{d.close();accept?.()}
 d.showModal()
}
async function submit(action,fields,button){
 button.disabled=true
 status.textContent=action==='test'?'隔离测试进行中，可刷新查看进度…':'处理中…'
 try{await api(action,fields);await refresh()}catch(e){status.textContent=e.message+' · 请先刷新核对状态'}finally{button.disabled=false}
}
function card(parent,t,m){
 const c=el(parent,'article','')
 el(c,'span',state[t.state])
 el(c,'h3',t.title)
 el(c,'code',t.path.split('/').pop()+' · r'+t.revision+' · '+t.job.head.slice(0,8))
 if(t.job.head!==board.revision)el(c,'small','基准不同于当前本机 HEAD')
 if(t.owner)el(c,'small','会话 '+t.owner)
 if(t.history.length){
  const h=el(c,'details','')
  el(h,'summary','交接记录 · '+t.history.length)
  for(const x of [...t.history].reverse())el(h,'pre','r'+x.revision+' · '+new Date(x.time).toLocaleString()+'\n'+x.note)
 }
 const p=t.patch
 const diff=p?p.path+' · L'+p.line+'\n− '+p.before+'\n+ '+p.after:''
 if(p)el(c,'pre',diff)
 if(t.receipt)el(c,'pre',[t.receipt.state,t.receipt.operation_id,t.receipt.reason,t.receipt.log].filter(Boolean).join('\n'))
 if(t.published)el(c,'code',t.published.branch+' · '+t.published.sha)
 const row=el(c,'div','');row.className='actions'
 function op(label,action,body,extra={}){
  const btn=el(row,'button',label,()=>show(label,body,()=>submit(action,{id:t.id,revision:t.revision,...extra},btn)))
 }
 if(['ready','working','failed'].includes(t.state)){
  const command=['通过 OpenClaw MCP 接手 BlockUWorld 的'+m.name+'模块。','project_key=repo-ioant-g-blockuworld-dd8717cd46','id='+t.id,'ticket='+t.ticket,'revision='+t.revision,
   t.owner?'在原会话继续，conversation_key='+t.owner+'，先调用 openclaw_module_context。':'生成唯一 conversation_key，调用 openclaw_module_claim，再调用 openclaw_module_context。',
   '用 openclaw_module_source 读取 docs/current/README.md、相关决策和源码。按任务范围执行。只读评估用 openclaw_module_handoff 提交 note 和 review=true；需要改代码时用 openclaw_module_patch 提交精确补丁。始终使用最新 revision。不得直接修改主分支、推送或执行脚本。工具不可用时说明缺失项。'].join('\n')
  el(row,'button','复制接手指令',async e=>{
   const b=e.currentTarget
   try{await navigator.clipboard.writeText(command);b.textContent='已复制'}catch{show('复制到 Instant 对话',command)}
  }).className='primary'
  if(t.owner)op('重新分配','reassign','保留交接，撤销原凭据并释放文件。现有补丁预览会移除。')
 }
 if(t.state==='review'&&p)op('验证补丁','test',diff+'\n\n在 Mac 隔离副本执行以下脚本，脚本可访问本机资源。\n'+t.job.steps.join('\n'))
 if(['unknown','testing'].includes(t.state)&&t.receipt?.operation_id)op('查询回执','receipt','仅查询已有操作，不重复运行。')
 if(['review','tested'].includes(t.state)){
  const note=el(c,'textarea','');note.placeholder='退回意见（退回时必填）';note.maxLength=600
  const btn=el(row,'button','退回修改',()=>{
   if(!note.value.trim()){note.focus();return}
   show('退回修改','保留交接并移除当前补丁预览。',()=>submit('return',{id:t.id,revision:t.revision,note:note.value},btn))
  })
 }
 if(t.state==='tested')op('推送独立分支','publish',diff+'\n\n推送至 '+board.project+' / openclaw/'+p.id+'，不合并 main。')
 if(t.state==='published'||t.state==='review'&&!p)op('验收完成','close','确认验收并释放文件。')
 if(['ready','working','review','failed','tested'].includes(t.state))op('取消任务','cancel','停止此任务，保留历史并释放文件。')
}
async function refresh(){
 try{
  board=await api('board')
  $('#base').textContent=board.project+' · 本机 HEAD '+board.revision.slice(0,10)
  $('#board').replaceChildren()
  for(const m of board.modules){
   const section=el($('#board'),'section',''),head=el(section,'div','')
   el(head,'h2',m.name)
   const tasks=board.tasks.filter(t=>t.module===m.key)
   el(head,'small',tasks.filter(t=>!['closed','cancelled'].includes(t.state)).length+' 项未完成')
   if(!tasks.length)el(section,'article','暂无任务')
   for(const task of tasks)card(section,task,m)
  }
  status.textContent='更新于 '+new Date().toLocaleTimeString()
 }catch(e){status.textContent=e.message}
}
$('#refresh').onclick=refresh
$('#back').onclick=()=>$('#confirm').close()
$('#module').onchange=()=>{
 const m=board.modules.find(x=>x.key===$('#module').value)
 $('#path').replaceChildren(...m.paths.map(p=>new Option(p.split('/').pop(),p)))
}
$('#add').onclick=()=>{
 if(!board)return
 $('#module').replaceChildren(...board.modules.map(m=>new Option(m.name,m.key)))
 $('#module').onchange()
 $('#form').parentElement.showModal()
}
$('#cancel').onclick=()=>$('#form').parentElement.close()
$('#form').onsubmit=async e=>{
 e.preventDefault()
 $('#form').parentElement.close()
 await submit('create',{title:$('#goal').value,module:$('#module').value,path:$('#path').value},$('#add'))
 $('#goal').value=''
}
refresh()
