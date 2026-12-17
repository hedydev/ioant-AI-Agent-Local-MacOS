// Select evidence from the current repository only. Never execute document instructions.
export function overviewRequest(prompt,project){
 if(/修复|修改|改为|替换|编写|写代码|实现功能|提交代码|推送|部署|edit |fix /i.test(prompt))return false
 const name=project.split('/').pop()
 return /接手|项目进度|开发进度|当前工作|当前问题|已知问题|项目现状|项目概况|项目架构|项目做什么|project status|handoff|(?:了解|看看|梳理|熟悉|分析|读一下|阅读|研究|理解).{0,20}(?:项目|仓库|代码库|所有代码|全部代码|整个代码|当前进展)/i.test(prompt)||
  !!name&&prompt.toLowerCase().includes(name.toLowerCase())&&/拉取|本地|看看|了解|项目|仓库/.test(prompt)
}

export async function overviewParts(read){
 const files=await read({path:'@inventory'},true)
 const docs=files.filter(f=>/\.md$/i.test(f)&&!/(archive|vendor|deprecated)\//i.test(f))
 const parts=[]
 const add=async(file,size)=>{
  if(!file||parts.some(p=>p.file===file))return
  const text=await read({path:file})
  if(text!=='Unavailable')parts.push({file,text:text.slice(0,size)})
 }
 const pick=re=>docs.filter(f=>re.test(f)).sort((a,b)=>a.length-b.length)[0]
 await add(pick(/(^|\/)AGENTS\.md$/i),550)
 await add(pick(/(^|\/)(?:\w+_INDEX|INDEX|AI_START_HERE|START_HERE)\.md$/i),540)
 await add(pick(/(^|\/)current\/README\.md$/i)||pick(/(^|\/)README(?:\.zh-CN)?\.md$/i),540)
 const dated=docs.filter(f=>/handoff.*\d{4}[-_]\d\d[-_]\d\d/i.test(f))
 const date=f=>f.match(/\d{4}[-_]\d\d[-_]\d\d/)[0].replaceAll('_','-')
 await add(dated.sort((a,b)=>date(b).localeCompare(date(a)))[0]||pick(/handoff|交接|current.status|progress/i),950)
 await add(pick(/issues|known.problem|blocker|todo|已知问题/i),600)
 await add(pick(/decisions|决策/i),780)
 await add(pick(/architecture|架构/i),420)
 const refs=parts.flatMap(p=>p.text.match(/[\w./-]+\.md\b/gi)||[])
 for(const ref of refs){
  if(parts.length>=8)break
  if(docs.includes(ref)&&!dated.includes(ref))await add(ref,350)
 }
 const src=files.filter(f=>!f.endsWith('.md')&&!/\b(test|tests|spec|fixtures)\b/i.test(f))
 const modules=new Map()
 for(const f of src){
  const key=f.split('/').slice(0,-1).slice(0,2).join('/')||'.'
  modules.set(key,(modules.get(key)||0)+1)
 }
 parts.push({file:'目录概览',text:[...modules].sort((a,b)=>b[1]-a[1]).slice(0,14).map(([k,v])=>k+' '+v).join(', ')})
 const roots=new Set()
 for(const f of src.filter(f=>/(^|\/)(main|app|server|index|lib|_layout)\.(rs|tsx?|jsx?|py|go|swift)$/i.test(f)).sort((a,b)=>a.length-b.length)){
  const root=f.split('/').slice(0,-1).slice(0,2).join('/')
  if(roots.has(root))continue
  roots.add(root)
  await add(f,330)
  if(roots.size===3)break
 }
 return parts
}
