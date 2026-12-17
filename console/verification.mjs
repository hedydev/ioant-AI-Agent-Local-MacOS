// A separate decision on the user message only, before private context is added.
export async function decide(prompt,model,signal,ollama){
 const messages=[{role:'system',content:`只分类，不回答。判断用户要解决的问题是否依赖外部证据，不依赖任何特定词。web：随时间变化的公开事实、事实传闻真伪、当前状态、进展、存疑或缺乏把握的公开知识、要求检索或来源。就算没有时间词，也要判断事实是否会改变。feed：不限定对象的全球新闻简报。local：本机、仓库、私人内容或操作任务。prototype：要求设计、绘制或展示产品界面、原型图或线框图。direct：其他创作、翻译、计算、常识原理、明确不联网。禁止联网要求优先。返回JSON {"route":"web|feed|local|prototype|direct","query":"仅web时从原文提取公开主体原名放首位，然后提取事件原词，空格分隔。主体不明或只有代词则留空"}。`},{role:'user',content:prompt}]
 const r=await ollama('chat',{model,messages,stream:false,think:false,keep_alive:'45s',options:{num_ctx:8192,num_predict:120,temperature:0}},signal)
 const reply=await r.json()
 if(!reply.message)throw Error('decision_unavailable')
 const data=JSON.parse(reply.message.content.match(/\{[^}]+\}/s)?.[0]||'{}')
 if(!['web','feed','local','prototype','direct'].includes(data.route))throw Error('invalid_decision')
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
