import {answer,preview,illustration} from './answer.js'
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
 receipt_missing:t('未确认任务结果，可重新查询','Receipt unavailable'),receipt_mismatch:t('回执与当前任务不匹配','Receipt mismatch'),model_unavailable:t('没有可用的本机模型','Local model unavailable'),
 remote_unavailable:t('无法读取远端，未使用本机文件替代','Remote unavailable'),head_changed:t('本机与远端版本不一致，已停止','Revision mismatch'),not_enrolled:t('仓库未授权','Not enrolled'),unknown_task:t('未找到项目任务','Unknown task'),invalid_memory:t('记忆过长','Memory too long'),
 analysis_failed:t('分析中断','Analysis interrupted'),operation_failed:t('操作未全部成功','Operation failed'),blocked:t('未完成 · 缺少证据','Incomplete · Missing evidence'),running:t('生成中','Generating'),stopped:t('已停止','Stopped'),timeout:t('超时','Timed out'),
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
let collapsed=localStorage.closedFolder??null
function panel(title,kind=''){
 dialog.replaceChildren()
 dialog.className=kind
 const bar=element(dialog,'div','')
 bar.className='panelbar'
 element(bar,'h2',title).id='panel-title'
 dialog.setAttribute('aria-labelledby','panel-title')
 const close=element(bar,'button','×',()=>dialog.close())
 close.className='close'
 close.setAttribute('aria-label',t('关闭','Close'))
 const body=element(dialog,'div','')
 body.className='panelbody'
 if(!dialog.open)dialog.showModal()
 return body
}
function showScreen(images,index){
 const body=panel('', 'lightbox')
 const title=$('#panel-title')
 const picture=element(body,'img','')
 const bar=element(body,'div','')
 const prev=element(bar,'button','←',()=>display(index-1))
 const save=element(bar,'button',t('下载 PNG','Save PNG'),()=>{
  const item=images[index]
  if(item.url)return item.link.click()
  if(item.save)return item.save.click()
  const a=document.createElement('a')
  a.download=item.title.split('/').pop()
  a.href=item.src
  a.click()
 })
 const next=element(bar,'button','→',()=>display(index+1))
 prev.setAttribute('aria-label',t('上一张','Previous'))
 next.setAttribute('aria-label',t('下一张','Next'))
 function display(n){
  index=(n+images.length)%images.length
  const item=images[index]
  title.textContent=item.title+' · '+(index+1)+' / '+images.length
  save.textContent=item.url?t('查看来源','Source'):item.src?t('下载图片','Download'):t('下载 PNG','Save PNG')
  picture.src=item.src||item.canvas.toDataURL()
  picture.alt=item.title
  picture.classList.remove('zoom')
  body.scrollTop=0
 }
 prev.hidden=next.hidden=images.length===1
 picture.onclick=()=>picture.classList.toggle('zoom')
 body.parentNode.onkeydown=e=>{
  if(!body.isConnected)return
  if(e.key==='ArrowLeft')display(index-1)
  if(e.key==='ArrowRight')display(index+1)
 }
 let x
 picture.ontouchstart=e=>{x=e.touches[0].clientX}
 picture.ontouchend=e=>{
  const dx=e.changedTouches[0].clientX-x
  if(Math.abs(dx)>55&&!picture.classList.contains('zoom'))display(index-Math.sign(dx))
 }
 display(index)
}
async function loading(title,label,action,data={},kind=''){
 const body=panel(title,kind)
 const wait=element(body,'div',label)
 wait.className='waiting'
 wait.setAttribute('role','status')
 try{
  const result=await api(action,data)
  if(dialog.open&&body.isConnected)return result
 }catch{
  if(!dialog.open||!body.isConnected)return
  wait.className='failure'
  wait.textContent=t('加载失败，请关闭后重试。','Could not load. Close and try again.')
 }
}
$('#evaluate').textContent=t('模型评测','Model evaluations')
$('#evaluate').onclick=async()=>{
 const title=t('模型评测','Model evaluations')
 const data=await loading(title,t('读取中…','Loading…'),'evaluations')
 if(!data)return
 const body=panel(title)
 const names={handoff:t('项目接手','Handoff'),approval:t('一次性授权','Approval'),edit:t('修改预览','Patch preview')}
 const labels={incomplete:'回答未完整生成',docs:'文档读取',revision:'提交版本',purpose:'项目用途',issue:'交接问题',card:'授权卡',preview:'补丁内容',read:'源码读取',scope:'操作范围',complete:'任务完成',memory_pressure:'内存不足',model_busy:'模型占用',timeout:'超时'}
 const states={memory_pressure:'内存不足，已停止',running:'评测中',done:'已结束',error:'运行错误',storage_error:'保存失败',interrupted:'已中断',stopped:'已停止'}
 function render(r,box=element(body,'div','')){
  box.replaceChildren()
  box.className='eval-card'
  element(box,'b',(r.model==='gpt-oss:20b'?'GPT-OSS 20B · High':r.model)+' · '+t('通过 ','Passed ')+r.rows.filter(v=>v.passed).length+t(' 项 · 已记录 ',' · Recorded ')+r.rows.length+(r.single?'/1':'/3'))
  element(box,'small',new Date(r.time).toLocaleString()+' · '+(en?r.state:states[r.state]||r.state))
  for(const row of r.rows)element(box,'div',(row.passed?'✓ ':'× ')+names[row.name]+' · '+(row.ms/1000).toFixed(1)+'s '+row.failures.map(f=>en?f:labels[f]||f).join(' / '))
 }
 const perform=async(action,button,model,name)=>{
  button.disabled=true
  try{await api(action,{model,name});await refresh();if(body.isConnected)$('#evaluate').click()}
  catch{button.disabled=false;error()}
 }
 if(data.evaluation){
  const live=element(body,'div','')
  render(data.evaluation,live)
  element(body,'button',t('停止评测','Stop evaluation'),e=>perform('stopEvaluation',e.currentTarget))
  async function poll(){
   if(!dialog.open||!body.isConnected)return
   try{
    const updated=await api('evaluations')
    if(!dialog.open||!body.isConnected)return
    if(!updated.evaluation){$('#evaluate').click();return}
    render(updated.evaluation,live)
    setTimeout(poll,4000)
   }catch{error()}
  }
  setTimeout(poll,4000)
 }else{
  element(body,'small',t('可单项复测或运行全部。评测使用临时仓库，期间聊天暂停。','Run one or all isolated checks. Chat pauses during evaluation.'))
  const select=element(body,'select','')
  for(const m of [...model.options].slice(1))select.add(new Option(m.text,m.value))
  if(model.value!=='auto')select.value=model.value
  const scenario=element(body,'select','')
  scenario.setAttribute('aria-label',t('评测范围','Test scope'))
  scenario.add(new Option(t('全部三项','All three'),''))
  for(const [key,label] of Object.entries(names))scenario.add(new Option(label,key))
  element(body,'button',t('开始评测','Start evaluation'),e=>perform('evaluate',e.currentTarget,select.value,scenario.value||undefined)).className='primary'
 }
 data.reports.forEach(r=>render(r))
}
$('#create').onclick=async()=>{
 try{
  const repos=await loading(t('新建项目','New project'),t('正在读取仓库…','Loading repositories…'),'catalog')
  if(!repos)return
  const body=panel(t('新建项目','New project'),'create')
  const field=element(body,'input','')
  field.placeholder=t('项目名称','Project name')
  field.maxLength=80
  const repo=element(body,'select','')
  repo.add(new Option(t('稍后在聊天里粘贴 GitHub 地址','Paste GitHub URL in chat later'),''))
  for(const r of repos)repo.add(new Option(r.slug,r.key))
  const msg=element(body,'small',t('可先聊天。发送 GitHub 地址后，可以关联或接入新仓库。','You can also share a GitHub URL in chat.'))
  element(body,'button',t('创建并开始聊天','Create project'),async()=>{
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
  const data=await loading(t('项目记忆','Project memory'),t('正在读取记忆…','Loading memory…'),'memory',{id:'',project:key},'memory')
  if(!data)return
  const body=panel(t('项目记忆','Project memory'),'memory')
  const editor=element(body,'div','')
  editor.className='editor'
  element(editor,'h3',t('长期约定','Project notes'))
  const notes=element(editor,'textarea','')
  notes.rows=5
  notes.maxLength=3000
  notes.value=data.memory
  notes.placeholder=t('长期有效的约定，也可以在聊天中输入「记住：…」','Project notes, or send “remember: …”')
  element(editor,'button',t('保存约定','Save notes'),async e=>{
   const button=e.currentTarget
   button.disabled=true
   button.textContent=t('保存中…','Saving…')
   try{await api('memory',{id:'',project:key,memory:notes.value});if(editor.isConnected)dialog.close()}catch{button.disabled=false;button.textContent=t("保存失败，重试","Retry save")}
  }).className='primary'
  const journal=element(body,'div','')
  journal.className='journal'
  if(data.index){
   const x=data.index
   element(journal,'h3',t('项目索引 · 上次读取','Last indexed revision'))
   element(journal,'b',x.branch+' · '+x.revision.slice(0,12)+' · '+x.count+t(' 个文件',' files'))
   element(journal,'small',new Date(x.time).toLocaleString()+' · +'+x.added+' ~'+x.changed+' −'+x.removed)
   const info=element(journal,'details','')
   element(info,'summary',t('模块与资料来源','Modules and sources'))
   element(info,'p',x.modules)
   for(const path of x.sources)element(info,'div',path)
  }
  element(journal,'h3',t('最近工作','Recent work'))
  if(!data.journal.length)element(journal,'small',t('暂无工作记录','No activity yet'))
  for(const j of data.journal){
   const card=element(journal,'button','',()=>{dialog.close();select(j.id)})
   element(card,'b',j.title)
   element(card,'time',new Date(j.time).toLocaleString(en?'en-US':'zh-CN',{dateStyle:'short',timeStyle:'short'}))
   element(card,'small',j.summary)
  }
 }catch{error()}
}
async function taskPanel(patch){
 try{
  const data=await loading(t('MCP 项目任务','MCP tasks'),t('正在读取任务…','Loading tasks…'),'tasks',{project:project.value},'tasks')
  if(!data)return
  const body=panel(t('MCP 项目任务','MCP tasks'),'tasks')
  if(patch){
   if(patch.revision!==data.head)return element(body,'p',t('版本不一致，请先同步代码并重新检查修改。','Sync and review the change first.'))
   data.names=data.names.filter(n=>/^(test|validate|check)[-_]/.test(n))
   if(!data.names.length)return element(body,'p',t('没有登记可用的验证任务','No registered checks'))
  }
  element(body,'small','HEAD · '+data.head.slice(0,10)+' · '+data.names.length)
  const q=element(body,'input','')
  q.placeholder=t('筛选任务名','Filter tasks')
  const list=element(body,'div','')
  list.className='tasklist'
  q.oninput=()=>{
   list.replaceChildren()
   for(const n of data.names.filter(n=>n.includes(q.value)))element(list,'button',n,async()=>{
    if(patch){
     list.textContent=t('正在准备验证…','Preparing…')
     try{await api('reviewTest',{patchId:patch.id,name:n});dialog.close();await refresh(true)}catch{dialog.close();error()}
     return
    }
    dialog.close()
    input.value='/run '+n
    $('form').requestSubmit()
   })
  }
  q.oninput()
 }catch{error()}
}
function permission(parent,request,description,action){
 const card=element(parent,'div','')
 card.className='permission'
 element(card,'b',description)
 const info=element(card,'small',t('仅本次授权，不会记住选择。','One operation only.'))
 const respond=async choice=>{
  for(const btn of card.querySelectorAll('button'))btn.disabled=true
  info.textContent=choice==='reject'?t('正在拒绝…','Declining…'):t('正在处理，请稍候…','Processing…')
  try{
   await api(choice,{jobId:request.id,patchId:request.id,model:model.value})
   await refresh(true)
  }catch{await refresh();error()}
 }
 element(card,'button',t('仅允许一次','Allow once'),()=>respond(action)).className='primary'
 element(card,'button',t('拒绝','Deny'),()=>respond('reject'))
 return card
}
function select(key){
 collapsed=null
 localStorage.removeItem('closedFolder')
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
   for(const m of d.models)model.add(new Option(m==='gpt-oss:20b'?'GPT-OSS 20B · High':m,m))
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
  status.textContent=active==='evaluation'?t('评测中，可在模型评测中停止','Evaluation running'):pendingJob?t('MCP 正在执行，关闭页面后可查回执','Running in MCP · receipt saved'):active&&!running?t('另一个对话正在工作','Another chat is running'):''
  const current=d.spaces.find(p=>p.id===project.value)
  localStorage.space=project.value
  const controls=$('#controls')
  controls.replaceChildren()
  $('#hint').textContent=current?.repo?current.repo+' · '+t('远程 Git · 本机运行任务','Remote Git · Local tasks'):current?t('项目聊天 · 发送 GitHub 地址关联仓库','Project chat · Paste an enrolled GitHub URL'):t('本地历史 · 可检查本机、联网搜索、关联仓库','Local chat and history')
  if(current)element(controls,'button',t('项目记忆','Memory'),memory)
  if(current?.repo&&!active){
   element(controls,'button',t('获取远端','Fetch'),async e=>{
    if(busy)return
    const btn=e.currentTarget
    const draft=input.value
    busy=true
    btn.disabled=true
    btn.textContent=t('同步中…','Syncing…')
    try{
     const result=await api('send',{prompt:'/sync',project:project.value,model:model.value})
     select(result.id)
     input.value=draft
    }catch{btn.disabled=false;btn.textContent=t('获取远端','Fetch');error()}finally{busy=false}
   })
   element(controls,'button',t('运行任务','Tasks'),()=>taskPanel())
   if(current.branch==='main')element(controls,'button',t('分支','Branches'),async()=>{
    try{
     const r=await loading(t('远程分支','Remote branches'),t('正在查询 GitHub 分支…','Fetching GitHub branches…'),'github',{project:project.value})
     if(!r)return
     const body=panel(t('远程分支','Remote branches'))
     element(body,'small','main @ '+r.revision.slice(0,10)+' · '+r.branches.length)
     for(const name of r.branches)element(body,'div',name).className='branch'
    }catch{error()}
   })
  }
  const nav=$('nav')
  const position=nav.scrollTop
  nav.replaceChildren()
  for(const p of [...d.spaces,{id:'',name:t('自由聊天','Free chat')}]){
   const selected=p.id===project.value
   const expanded=selected&&collapsed!==p.id
   const folder=element(nav,'button',p.name,()=>{
    if(!selected){
     project.value=p.id
     project.onchange()
     return
    }
    collapsed=expanded?p.id:null
    if(expanded)localStorage.closedFolder=p.id
    else localStorage.removeItem('closedFolder')
    refresh()
   })
   folder.className='folder'
   folder.setAttribute('aria-expanded',String(expanded))
   if(selected)folder.setAttribute('aria-current','true')
   if(!expanded)continue
   for(const s of d.sessions.filter(s=>s.project===p.id)){
   const row=element(nav,'div','')
   const item=element(row,'button',(active===s.id?'● ':'')+s.title,()=>select(s.id))
   if(id===s.id){row.className='current-chat';item.setAttribute('aria-current','page')}
   if(active!==s.id)element(row,'button','×',async()=>{
    if(!confirm(t('删除该对话？','Delete chat?')))return
    try{await api('delete',{id:s.id});if(s.id===id)select('');else refresh()}catch{error()}
   }).title=t('删除','Delete')
  }
  }
  nav.scrollTop=position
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
    const progress=m.progress
    if(progress?.required.length&&progress.phase!=='approval'){
     const count=progress.required.length-progress.missing.length
     element(feed,'small',t('已取得证据 ','Evidence collected ')+count+'/'+progress.required.length+(progress.retries?t(' · 补查 ',' · Retries ')+progress.retries:''))
    }
    for(const step of m.steps)element(feed,'small','↳ '+step)
   }
   if(m.visual)illustration(feed,m.visual,en,showScreen)
   else if(m.visualPending&&m.state==='running')element(feed,'div',t('正在准备配图…','Preparing images…')).className='waiting'
   answer(element(feed,'article',''),m)
   if(m.prototype)preview(feed,m.prototype,en,showScreen)
   else if(m.state==='running'&&m.steps.includes('绘制界面原型')){
    const pending=element(feed,'div','')
    pending.className='drawing'
    pending.setAttribute('role','status')
    element(pending,'div',t('正在生成原型图，完成后会直接显示在这里','Generating previews. They will appear here.')).className='waiting'
   }
   for(const req of [m.mac,m.link,m.proposal,m.patch]){
    if(req?.rejected)element(feed,'small',t('已拒绝 · 未执行','Denied · not executed'))
   }
   if(m.link?.connected)element(feed,'small',t('已接入 MCP','Connected to MCP'))
   if(m.evidence?.length){
    const details=element(feed,'details','')
    element(details,'summary',t('查看实际检查结果','Inspection results'))
    for(const item of m.evidence)element(details,'pre',m.requestId?item.tag+(item.time?' · '+new Date(item.time).toLocaleString():'')+'\n'+item.output:item.output)
   }
   for(const [i,source] of (m.sources||[]).entries()){
    if(!/^https?:\/\//.test(source.url))continue
    const a=element(feed,'a','['+(i+1)+'] '+source.title+' '+source.date)
    a.href=source.url
    a.target='_blank'
    a.rel='noopener noreferrer'
   }
   for(const j of m.jobs||[]){
    element(feed,'button',t('查看回执','Receipt')+' · '+j.state,async()=>{
     try{
      const r=await loading('MCP',t('正在查询回执…','Loading receipt…'),'receipt',{jobId:j.operation_id})
      if(!r)return
      const body=panel('MCP · '+r.state,'receipt')
      element(body,'small',j.operation_id)
      element(body,'pre',r.log||r.reason||r.state)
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
    if(p.verification)element(card,'small',p.verification.name+' · '+p.verification.state+' · '+p.tree.slice(0,12))
    if(p.published)element(card,'small','Git · '+p.published.branch+' · '+p.published.sha.slice(0,12))
    if(p.attempted&&!p.applied)element(card,'small',t('未确认推送，请核查远端','Push unverified'))
   }
  }
  if(d.session&&!active){
   const last=k=>d.session.messages.findLast(m=>m[k])?.[k]
   const mac=last('mac')
   const latest=d.session.messages.at(-1)
   const task=latest?.jobs?.at(-1)
   if(latest?.taskId&&!['done','receipt_mismatch'].includes(latest.state)&&task?.action==='repository_task'){
    const retry=element(feed,'button',t('恢复任务分析 · 不重跑脚本','Resume without rerunning script'),async()=>{
     retry.disabled=true
     try{await api('resumeTask',{jobId:task.operation_id,model:model.value});await refresh(true)}
     catch{await refresh();error()}
    })
   }
   if(mac?.used&&latest?.requestId===mac.id&&['interrupted','stopped','analysis_failed'].includes(latest.state)){
    const resume=element(feed,'button',t('继续分析已有回执 · 不重跑原操作','Resume analysis without replay'),async()=>{
     resume.disabled=true
     try{await api('resumeMac',{jobId:mac.id});await refresh(true)}
     catch{await refresh();error()}
    })
   }
   if(mac&&!mac.used){
    if(mac.expires>Date.now())permission(feed,mac,t('Mac 本机操作 · 到期时间 ','Mac actions · Expires ')+new Date(mac.expires).toLocaleTimeString()+'\n'+mac.steps.map(s=>s.title+'\n'+s.argv.join(' ')).join('\n'),'executeMac')
    else element(feed,'small',t('本机授权已过期，未执行','Mac permission expired. Not run.'))
   }
   const link=last('link'),job=last('proposal'),patch=last('patch')
   if(link&&!link.used&&!current?.repo){
    const card=permission(feed,link,t('克隆或关联仓库并注册 MCP · ','Connect repository · ')+link.slug,'enroll')
    element(card,'button',t('只读 README','Read README'),async()=>{
     const data=await loading(link.slug,t('读取公开文档…','Loading…'),'readme',{jobId:link.id},'receipt')
     if(!data)return
     const body=panel(link.slug,'receipt')
     answer(element(body,'article',''),{role:'assistant',content:data.text})
    })
   }
   if(job&&!job.used&&job.repository===current?.repo&&(!job.patchId||(job.patchId===patch?.id&&!patch.used)))permission(feed,job,(job.patchId?t('隔离验证含修改的代码 · ','Test patched copy · ')+job.tree.slice(0,12)+' · ':t('在本机运行 · ','Run locally · '))+job.name+' @ '+job.head.slice(0,10)+'\n'+job.steps.join('\n'),'execute')
   if(patch?.revision&&patch.repository===current?.repo&&!patch.used&&!patch.attempted&&!patch.applied){
    if(patch.tree)element(feed,'button',t('验证这次修改','Test this change'),()=>taskPanel(patch))
    if(patch.verification&&patch.verification.state!=='passed')element(feed,'small',t('验证未通过，暂停推送。','Check not passed. Push blocked.'))
    else permission(feed,patch,(patch.verification?t('推送新分支 · ','Push new branch · '):t('未经测试 · 推送新分支 · ','Untested · Push new branch · '))+patch.repository+' @ '+patch.revision.slice(0,12)+' → openclaw/'+patch.id+'\n'+patch.path+' · L'+patch.line+'\n− '+patch.before+'\n+ '+patch.after,'apply')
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
