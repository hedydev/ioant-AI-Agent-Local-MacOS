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
 running:t('生成中','Generating'),stopped:t('已停止','Stopped'),timeout:t('超时','Timed out'),
 interrupted:t('服务中断','Interrupted'),model_busy:t('其他模型正在运行，稍后重试','Another model is loaded. Retry later'),
 memory_pressure:t('内存不足，已暂停','Low memory'),incomplete:t('达到输出上限','Output limit'),
 model_error:t('请检查 Ollama 和模型状态','Check Ollama and model status'),empty:t('未返回内容','Empty response'),
 storage_error:t('保存失败','Save failed'),invalid_root:t('项目路径不可用','Project unavailable'),done:'✓'
}
let id=localStorage.chatId||'',timer,active,busy=false,seq=0
async function api(action,data={}){
 const r=await fetch('/api/chat',{method:'POST',headers:{'content-type':'application/json','x-console-token':$('meta[name=console-token]').content},body:JSON.stringify({action,id,...data})})
 if(!r.ok)throw Error()
 return r.json()
}
function element(parent,tag,text,click){
 const node=document.createElement(tag)
 node.textContent=text
 if(click)node.onclick=click
 parent.append(node)
 return node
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
project.onchange=()=>refresh(true)
function error(){status.textContent=t('请求失败，请刷新后检查任务状态','Request failed. Reload to check status')}
async function refresh(scroll=false){
 clearTimeout(timer)
 const n=++seq
 try{
  const d=await api('list')
  if(n!==seq)return
  if(!project.length){
   project.add(new Option(t('自由聊天','Chat'),''))
   for(const p of d.projects)project.add(new Option(p.replace(/^ioant-(g-)?/,''),p))
   model.add(new Option(t('自动选择','Auto'),'auto'))
   for(const m of d.models)model.add(new Option(m,m))
  }
  if(id&&!d.session)localStorage.chatId=id=''
  active=d.active
  project.disabled=!!id
  if(id)project.value=d.session.project
  const running=active&&active===id
  $('#send').textContent=running?'■':'↑'
  $('#send').title=running?t('停止','Stop'):t('发送','Send')
  $('#send').disabled=!!active&&!running
  input.required=!running
  status.textContent=active&&!running?t('另一个对话正在工作','Another chat is running'):''
  const github=project.value==='ioant-g-blockUWorld'
  $('#hint').textContent=github?t('GitHub · hedydev/ioant-g-blockUWorld · main · 确认后推送新分支','GitHub · main · Review before pushing a new branch'):project.value?t('本地 Git · 预览后点击应用写入','Local Git · Review before applying'):t('本机处理 · 聊天记录保存在本机','Local inference and history')
  if(github&&!active)element($('#hint'),'button',t('查看分支','Branches'),async()=>{
   status.textContent=t('正在连接 GitHub…','Connecting to GitHub…')
   try{
    const repo=await api('github',{project:project.value})
    status.textContent='main @ '+repo.revision.slice(0,10)+' · '+repo.branches.join(' · ')
   }catch{error()}
  })
  const nav=$('nav')
  nav.replaceChildren()
  for(const s of d.sessions){
   const row=element(nav,'div','')
   const item=element(row,'button',(active===s.id?'● ':'')+s.title,()=>select(s.id))
   if(id===s.id)item.className='selected'
   if(active!==s.id)element(row,'button','×',async()=>{
    if(!confirm(t('删除该对话？','Delete chat?')))return
    try{await api('delete',{id:s.id});if(s.id===id)select('');else refresh()}catch{error()}
   }).title=t('删除','Delete')
  }
  const pane=$('section')
  const bottom=pane.scrollHeight-pane.scrollTop-pane.clientHeight<70
  feed.replaceChildren()
  if(!id){
   element(feed,'h1',t('今天想做什么？','What can I help with?'))
   element(feed,'small',project.value?t('可按文件名查找并读取项目文档及源码','Find and read tracked project files'):t('选择上方项目，即可让助手查阅文件','Choose a project above to read files'))
   for(const q of project.value?[t('读取 README.md，总结项目','Summarize README.md'),t('查找架构文档','Find architecture docs')]:[t('帮我规划今天的工作','Plan my day'),t('帮我整理一段文字','Edit my writing')])
    element(feed,'button',q,()=>{input.value=q;input.focus()})
  }else for(const m of d.session.messages){
   if(m.model){
    element(feed,'small',[m.model,labels[m.state],Math.round(((m.ended||Date.now())-m.started)/1000)+'s'].join(' · '))
    for(const step of m.steps)element(feed,'small','↳ '+step)
   }
   element(feed,'article',m.content).className=m.role
   if(m.patch){
    const p=m.patch
    const card=element(feed,'div','')
    card.className='patch'
    element(card,'strong',p.path+' · L'+p.line)
    element(card,'pre',p.before).className='before'
    element(card,'pre',p.after||t('删除这段内容','Remove this text')).className='after'
    if(p.revision)element(card,'small','GitHub · main @ '+p.revision.slice(0,10)+' → openclaw/'+p.id)
    if(p.attempted&&!p.applied)element(card,'small',t('推送未确认，请检查远程分支','Push unconfirmed, check remote branches'))
    if(!active&&!p.applied&&!p.attempted&&(!github||p.revision)&&m.state==='done'&&m===d.session.messages.at(-1)){
     const apply=element(card,'button',github?t('提交并推送到 GitHub 新分支','Commit and push new GitHub branch'):t('应用到本地文件','Apply to local file'),async()=>{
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
 }catch{error()}finally{busy=false}
}
refresh(true)
