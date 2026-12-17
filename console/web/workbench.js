const $=s=>document.querySelector(s)
const en=localStorage.chatLocale==='en'
const t=(zh,english)=>en?english:zh
const project=$('#project'),model=$('#model'),input=$('textarea'),feed=$('#feed'),status=$('output')
document.documentElement.lang=t('zh-CN','en')
$('#lang').textContent=t('EN','中')
$('#lang').onclick=()=>{localStorage.chatLocale=t('en','zh');location.reload()}
$('#back').textContent=t('← 管理控制台','← Console')
$('#new').textContent=t('＋ 新对话','＋ New chat')
input.placeholder=t('输入消息，Shift + Enter 换行','Message OpenClaw…')
const labels={
 head_changed:t('版本已改变，请重新选择任务','Revision changed'),not_enrolled:t('仓库未授权','Not enrolled'),unknown_task:t('未找到项目任务','Unknown task'),invalid_memory:t('记忆过长','Memory too long'),
 running:t('生成中','Generating'),stopped:t('已停止','Stopped'),timeout:t('超时','Timed out'),
 interrupted:t('服务中断','Interrupted'),model_busy:t('其他模型正在运行，稍后重试','Another model is loaded. Retry later'),
 memory_pressure:t('内存不足，已暂停','Low memory'),incomplete:t('达到输出上限','Output limit'),
 model_error:t('请检查 Ollama 和模型状态','Check Ollama and model status'),empty:t('未返回内容','Empty response'),
 storage_error:t('保存失败','Save failed'),invalid_root:t('项目路径不可用','Project unavailable'),done:'✓'
}
let id=localStorage.chatId||'',timer,active,busy=false,seq=0
async function api(action,data={}){
 const r=await fetch('/api/chat',{method:'POST',headers:{'content-type':'application/json','x-console-token':$('meta[name=console-token]').content},body:JSON.stringify({action,id,...data})})
 if(!r.ok){const failure=await r.json();throw Error(failure.reason)}
 return r.json()
}
function element(parent,tag,text,click){
 const node=document.createElement(tag)
 node.textContent=text
 if(click)node.onclick=click
 parent.append(node)
 return node
}
const dialog=$('dialog')
$('#create').textContent=t('＋ 新建项目','＋ New project')
function panel(title){
 dialog.replaceChildren()
 element(dialog,'button','×',()=>dialog.close()).className='close'
 element(dialog,'h2',title)
 dialog.showModal()
}
$('#create').onclick=async()=>{
 try{
  const repos=await api('catalog')
  panel(t('新建项目','New project'))
  const field=element(dialog,'input','')
  field.placeholder=t('项目名称','Project name')
  field.maxLength=80
  const repo=element(dialog,'select','')
  repo.add(new Option(t('稍后在聊天里粘贴 GitHub 地址','Paste GitHub URL in chat later'),''))
  for(const r of repos)repo.add(new Option(r.slug,r.key))
  const msg=element(dialog,'small',t('可先聊天。发送 GitHub 地址后，可以关联或接入新仓库。','You can also share a GitHub URL in chat.'))
  element(dialog,'button',t('创建并开始聊天','Create project'),async()=>{
   try{
    const data=await api('create',{name:field.value,key:repo.value})
    dialog.close()
    localStorage.space=data.id
    select('')
   }catch{msg.textContent=t('检查项目名称是否为空或重复','Check for empty or duplicate name')}
  }).className='primary'
  field.focus()
 }catch{error()}
}
async function memory(){
 try{
  const key=project.value
  const data=await api('memory',{id:'',project:key})
  panel(t('项目记忆','Project memory'))
  const notes=element(dialog,'textarea','')
  notes.rows=6
  notes.maxLength=3000
  notes.value=data.memory
  notes.placeholder=t('长期有效的约定，也可以在聊天中输入「记住：…」','Project notes, or send “remember: …”')
  element(dialog,'button',t('保存约定','Save notes'),async()=>{
   try{await api('memory',{id:'',project:key,memory:notes.value});dialog.close()}catch{error()}
  }).className='primary'
  element(dialog,'h3',t('最近工作 · 历史回答仅供参考','Recent work · Unverified excerpts'))
  for(const j of data.journal){
   element(dialog,'button',j.title,()=>{dialog.close();select(j.id)})
   element(dialog,'small',new Date(j.time).toLocaleString()+' · '+j.summary)
  }
 }catch{error()}
}
async function taskPanel(){
 try{
  const data=await api('tasks',{project:project.value})
  panel(t('MCP 项目任务','MCP tasks'))
  element(dialog,'small','HEAD · '+data.head.slice(0,10)+' · '+data.names.length)
  const q=element(dialog,'input','')
  q.placeholder=t('筛选任务名','Filter tasks')
  const list=element(dialog,'div','')
  q.oninput=()=>{
   list.replaceChildren()
   for(const n of data.names.filter(n=>n.includes(q.value)))element(list,'button',n,()=>{
    dialog.close()
    input.value='/run '+n
    $('form').requestSubmit()
   })
  }
  q.oninput()
 }catch{error()}
}
function select(key){
 localStorage.chatId=id=key
 document.body.classList.remove('open')
 input.value=''
 refresh(true)
}
$('#menu').onclick=()=>document.body.classList.add('open')
$('main').addEventListener('click',e=>{if(e.target!==$('#menu'))document.body.classList.remove('open')})
$('#new').onclick=()=>select('')
project.onchange=()=>{localStorage.space=project.value;select('')}
function error(){status.textContent=t('请求失败，请刷新后检查任务状态','Request failed. Reload to check status')}
async function refresh(scroll=false){
 clearTimeout(timer)
 const n=++seq
 try{
  const d=await api('list')
  if(n!==seq)return
  if(project.length!==d.spaces.length+1){
   project.replaceChildren()
   project.add(new Option(t('自由聊天','Chat'),''))
   for(const p of d.spaces)project.add(new Option(p.name,p.id))
   project.value=localStorage.space||''
  }
  if(!model.length){
   model.add(new Option(t('自动选择','Auto'),'auto'))
   for(const m of d.models)model.add(new Option(m,m))
  }
  if(id&&!d.session)localStorage.chatId=id=''
  active=d.active
  project.disabled=false
  if(id)project.value=d.session.project
  const running=active&&active===id
  $('#send').textContent=running?'■':'↑'
  $('#send').title=running?t('停止','Stop'):t('发送','Send')
  const pendingJob=running&&d.session?.messages.at(-1)?.jobs?.at(-1)?.state==='starting'
  $('#send').disabled=!!active&&(!running||pendingJob)
  input.required=!running
  status.textContent=pendingJob?t('MCP 正在执行，关闭页面后可查回执','Running in MCP · receipt saved'):active&&!running?t('另一个对话正在工作','Another chat is running'):''
  const current=d.spaces.find(p=>p.id===project.value)
  localStorage.space=project.value
  const controls=$('#controls')
  controls.replaceChildren()
  $('#hint').textContent=current?.repo?current.repo+' · '+t('本地工作区','Local checkout'):current?t('项目聊天 · 发送 GitHub 地址关联仓库','Project chat · Paste an enrolled GitHub URL'):t('本地历史 · 可检查本机、联网搜索、关联仓库','Local chat and history')
  if(current)element(controls,'button',t('项目记忆','Memory'),memory)
  if(current?.repo&&!active){
   element(controls,'button',t('同步代码','Sync'),()=>{input.value='/sync';$('form').requestSubmit()})
   element(controls,'button',t('运行任务','Tasks'),taskPanel)
   if(current.branch==='main')element(controls,'button',t('分支','Branches'),async()=>{
    try{
     const r=await api('github',{project:project.value})
     panel('main @ '+r.revision.slice(0,10))
     element(dialog,'pre',r.branches.join('\n'))
    }catch{error()}
   })
  }
  const nav=$('nav')
  nav.replaceChildren()
  for(const p of [...d.spaces,{id:'',name:t('自由聊天','Free chat')}]){
   const folder=element(nav,'button',(p.id===project.value?'▾  ':'▸  ')+p.name,()=>{project.value=p.id;project.onchange()})
   folder.className='folder'
   if(p.id!==project.value)continue
   for(const s of d.sessions.filter(s=>s.project===p.id)){
   const row=element(nav,'div','')
   const item=element(row,'button',(active===s.id?'● ':'')+s.title,()=>select(s.id))
   if(id===s.id)item.className='selected'
   if(active!==s.id)element(row,'button','×',async()=>{
    if(!confirm(t('删除该对话？','Delete chat?')))return
    try{await api('delete',{id:s.id});if(s.id===id)select('');else refresh()}catch{error()}
   }).title=t('删除','Delete')
  }
  }
  const pane=$('section')
  const bottom=pane.scrollHeight-pane.scrollTop-pane.clientHeight<70
  feed.replaceChildren()
  if(!id){
   element(feed,'h1',current?.name||t('今天想做什么？','What can I help with?'))
   element(feed,'small',current&&!current.repo?t('告诉我项目目标，或发送 GitHub 仓库地址。','Describe the project or share a repository URL.'):project.value?t('可按文件名查找并读取项目文档及源码','Find and read tracked project files'):t('直接描述任务，或粘贴 GitHub 仓库地址','Describe a task or paste a GitHub URL'))
   for(const q of current?.repo?[t('读取 README.md，总结项目','Summarize README.md'),t('查找架构文档','Find architecture docs')]:[t('帮我规划今天的工作','Plan my day'),t('帮我整理一段文字','Edit my writing')])
    element(feed,'button',q,()=>{input.value=q;input.focus()})
  }else for(const m of d.session.messages){
   if(m.model){
    element(feed,'small',[m.model,labels[m.state],Math.round(((m.ended||Date.now())-m.started)/1000)+'s'].join(' · '))
    for(const step of m.steps)element(feed,'small','↳ '+step)
   }
   element(feed,'article',m.content).className=m.role
   if(m.link&&!m.link.used&&!active&&m===d.session.messages.at(-1)){
    element(feed,'button',t('克隆或关联并注册到 MCP','Connect and register with MCP'),async e=>{
     e.target.disabled=true
     status.textContent=t('正在接入仓库…','Connecting…')
     try{await api('enroll',{jobId:m.link.id,model:model.value});refresh(true)}catch{await refresh();error()}
    })
   }
   if(m.evidence?.length){
    const details=element(feed,'details','')
    element(details,'summary',t('查看实际检查结果','Inspection results'))
    for(const item of m.evidence)element(details,'pre',item.output)
   }
   for(const [i,source] of (m.sources||[]).entries()){
    if(!/^https?:\/\//.test(source.url))continue
    const a=element(feed,'a','['+(i+1)+'] '+source.title+' '+source.date)
    a.href=source.url
    a.target='_blank'
    a.rel='noopener noreferrer'
   }
   if(m.proposal&&!m.proposal.used&&!active&&m===d.session.messages.at(-1)){
    const b=element(feed,'button',t('确认在本机执行','Run locally'),async()=>{
     b.disabled=true
     try{await api('execute',{jobId:m.proposal.id,model:model.value});refresh(true)}catch{error()}
    })
   }
   for(const j of m.jobs||[]){
    element(feed,'button',t('查看回执','Receipt')+' · '+j.state,async()=>{
     try{
      const r=await api('receipt',{jobId:j.operation_id})
      panel('MCP · '+r.state)
      element(dialog,'small',j.operation_id)
      element(dialog,'pre',r.log||r.reason||r.state)
     }catch{error()}
    })
   }
   if(m.patch){
    const p=m.patch
    const card=element(feed,'div','')
    card.className='patch'
    element(card,'strong',p.path+' · L'+p.line)
    element(card,'pre',p.before).className='before'
    element(card,'pre',p.after||t('删除这段内容','Remove this text')).className='after'
    if(p.applied&&p.retest&&!active&&m===d.session.messages.at(-1)){
     element(card,'button',t('重新检查任务','Review retest')+' · '+p.retest,()=>{
      input.value='/run '+p.retest
      $('form').requestSubmit()
     })
    }
    if(p.applied&&p.baseRevision&&!p.attempted&&!active){
     element(card,'small',current.repo+' · main @ '+p.baseRevision.slice(0,10)+' → openclaw/'+p.id)
     element(card,'button',t('仅推送这处修改到新分支','Push only this change to new branch'),async e=>{
      e.target.disabled=true
      try{await api('publish',{patchId:p.id});refresh()}catch{await refresh();error()}
     })
    }
    if(p.revision)element(card,'small','GitHub · main @ '+p.revision.slice(0,10)+' → openclaw/'+p.id)
    if(p.attempted&&!p.published&&(!p.applied||!p.revision))element(card,'small',t('推送未确认，请检查远程分支','Push unconfirmed, check remote branches'))
    if(!active&&!p.applied&&!p.attempted&&m.state==='done'&&m===d.session.messages.at(-1)){
     const apply=element(card,'button',p.revision?t('提交并推送到 GitHub 新分支','Commit and push new GitHub branch'):t('应用到本地文件','Apply to local file'),async()=>{
      apply.disabled=true
      try{await api('apply',{patchId:p.id});await refresh(true)}
      catch{await refresh();status.textContent=t('无法确认写入，请检查 Git 差异后重新生成','Check Git diff and regenerate')}
     })
    }
   }

  }
  if(scroll||bottom)pane.scrollTop=pane.scrollHeight
  if(active)timer=setTimeout(()=>refresh(),600)
 }catch{error()}
}
input.onkeydown=e=>{
 if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&matchMedia('(pointer:fine)').matches){
  e.preventDefault()
  if(!active)$('form').requestSubmit()
 }
}
$('form').onsubmit=async e=>{
 e.preventDefault()
 if(busy)return
 busy=true
 try{
  if(active===id)await api('stop')
  else if(!active&&input.value.trim()){
   const d=await api('send',{prompt:input.value,project:project.value,model:model.value})
   select(d.id)
   return
  }
  refresh()
 }catch(e){if(e.message==='not_enrolled')status.textContent=t('仓库未授权，请使用新建项目列表中的仓库','Choose a repository from the enrolled list');else error()}finally{busy=false}
}
refresh(true)
