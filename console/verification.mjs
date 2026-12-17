import {checksFor} from './agent-progress.mjs'
// A separate decision on the user message only, before private context is added.
export async function decide(prompt,model,signal,ollama){
 const messages=[{role:'system',content:`只分类，不回答。判断用户要解决的问题是否依赖外部证据，不依赖任何特定词。web：随时间变化的公开事实、事实传闻真伪、当前状态、进展、存疑或缺乏把握的公开知识、要求检索或来源。就算没有时间词，也要判断事实是否会改变。feed：不限定对象的全球新闻简报。local：本机、仓库、私人内容或操作任务。prototype：要求设计、绘制或展示产品界面、原型图或线框图。direct：其他创作、翻译、计算、常识原理、明确不联网。禁止联网要求优先。独立判断配图能否明显提升理解，不要求用户说出配图二字。外观辨识、实物比较、视觉参考用photo，仅限适合公开检索的主题。解释多步机制用diagram。用户提供数值对比用chart。查看仓库已有图片用asset。纯文字更合适、禁止配图或原型图则none。不联网时禁用photo。local 时给出简短目标 goal，并在 checks 数组中按顺序列出完成目标必须取得的证据，最多5项。可选 catalog 查找仓库、repository 查看目录、source 读取具体代码或文档、git 提交记录、tasks 脚本列表、system 系统、processes 进程、listeners 端口、services 服务、network 网络、edit 请求修改、run 请求运行项目脚本、mac 需授权的本机操作（如打开活动监视器、连续采样或读取网络流量）。仅讲解无需操作时选direct。local 必须填写非空 checks，例如查端口和网络用 ["listeners","network"]。返回JSON {"goal":"简要任务目标","checks":["所需证据英文名"],"visual":"none|photo|diagram|chart|asset","subject":"photo填原文公开主体，asset填图片文件名或英文路径关键字，其他留空","route":"web|feed|local|prototype|direct","query":"仅web时从原文提取公开主体原名放首位，然后提取事件原词，空格分隔。主体不明或只有代词则留空"}。`},{role:'user',content:prompt}]
 const r=await ollama('chat',{model,messages,stream:false,think:false,keep_alive:'45s',options:{num_ctx:8192,num_predict:180,temperature:0}},signal)
 const reply=await r.json()
 if(!reply.message)throw Error('decision_unavailable')
 const data=JSON.parse(reply.message.content.match(/\{[^}]+\}/s)?.[0]||'{}')
 if(!['web','feed','local','prototype','direct'].includes(data.route))throw Error('invalid_decision')
 if(data.route==='local'&&data.goal&&!checksFor(data).length){
  const repair=await ollama('chat',{model,stream:false,think:false,keep_alive:'20s',
   options:{num_ctx:8192,num_predict:60,temperature:0},messages:[
    {role:'system',content:'只输出此任务必须检查的工具类别，英文逗号分隔。可选 system 内存磁盘、processes 进程、listeners 监听、network 网络、services 服务、catalog 仓库清单、git 版本、repository 目录、source 文件内容、tasks 脚本清单、edit 修改、run 运行、mac 授权本机操作。'},
    {role:'user',content:prompt}]},signal)
  data.checks=checksFor({checks:String((await repair.json()).message?.content||'').toLowerCase().match(/[a-z]+/g)})
 }
 if(data.visual==='photo'){
  const valid=q=>typeof q==='string'&&q.trim()&&q.trim().split(/\s+/).every(word=>prompt.toLowerCase().includes(word.toLowerCase()))
  if(!valid(data.subject)){
   if(valid(data.query))data.subject=data.query.split(/\s+/)[0]
   else{
    const retry=await ollama('chat',{model,stream:false,think:false,keep_alive:'20s',options:{num_ctx:8192,num_predict:40,temperature:0},messages:[
     {role:'system',content:'从句子原文中复制需要图片的公开主体名词。保持原文语言，不翻译，不解释，不输出标点。只返回主体名词。'},
     {role:'user',content:prompt}]},signal)
    const noun=(await retry.json()).message?.content?.trim()
    data.subject=valid(noun)?noun:''
   }
  }
  if(!valid(data.query))data.query=data.subject
 }
 return data
}

export async function verify(decision,prompt,signal,search,emit){
 const feed=decision.route==='feed'
 const words=String(decision.query||'').match(/[\p{L}\p{N}-]+/gu)||[]
 const terms=words.filter(w=>w.length>1&&prompt.toLowerCase().includes(w.toLowerCase()))
 const subject=terms[0]
 if(!feed&&(!subject||subject.length>50||/@|https?:|\/Users\/|(?:密钥|密码|令牌|私钥)|\b(?:token|password|secret)\b/i.test(prompt)))return []
 const queries=feed?['']:[terms.join(' '),'"'+subject+'" '+new Date().getFullYear()]
 const results=new Map()
 for(const query of queries){
  signal.throwIfAborted()
  emit({step:feed?'国际新闻 · 读取近期报道':'联网核实 · '+query})
  try{
   const rows=await search({kind:feed?'news':'search',query},signal)
   for(const row of rows){
    const domain=new URL(row.url).hostname.replace(/^www\./,'')
    if(!feed&&!(row.title+' '+row.summary).toLowerCase().includes(subject.toLowerCase()))continue
    if(!results.has(row.url))results.set(row.url,{...row,domain})
   }
  }catch{signal.throwIfAborted()}
 }
 const hosts=new Set(),first=[],rest=[]
 for(const r of results.values()){
  if(hosts.has(r.domain))rest.push(r)
  else first.push(r)
  hosts.add(r.domain)
 }
 return [...first,...rest].slice(0,6)
}
