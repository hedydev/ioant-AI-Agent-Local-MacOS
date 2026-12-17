// Plans describe required evidence. They confer no authority to invoke a tool.
const kinds=new Set(['repository','source','git','tasks','system','processes','listeners','services','network','catalog','edit','run','mac'])
const failed=/^(?:Unavailable|No matches|No change|Tool unavailable|Search requires|Set query|未获取结果|已有此结果|只能使用|联网已关闭|任务未登记|已登记的 MCP 仓库中没有匹配项|工具不可用)/
function categories(name,args){
 if(name==='inspect_mac')return [args.kind]
 if(name==='find_repository')return ['catalog']
 if(name==='search_web')return ['web']
 if(name==='project'&&args.path==='@shared')return ['shared']
 if(name!=='project')return []
 const path=args.path||''
 if(path==='@tasks')return ['tasks']
 if(['@git','@log','@diff','@branches'].includes(path))return ['repository','git']
 return path&&!path.startsWith('@')?['repository','source']:['repository']
}
export function checksFor(decision){
 return [...new Set((Array.isArray(decision?.checks)?decision.checks:[]).filter(k=>kinds.has(k)))].slice(0,5)
}
export function agentProgress(decision,emit){
 const required=checksFor(decision)
 const goal=typeof decision?.goal==='string'?decision.goal.trim().slice(0,90):''
 const seen=new Set()
 let attempts=0,retries=0
 const missing=()=>required.filter(k=>!seen.has(k))
 const state=phase=>({phase,goal,required,observed:[...seen],missing:missing(),attempts,retries})
 function publish(phase,step){emit({progress:state(phase),step})}
 if(required.length)publish('working','目标 · '+(goal||required.join(' → ')))
 return {
  guide:required.length?'本次所需证据：'+required.join('、')+'。按目标调用工具。source 必须读具体文件，git 查记录，repository 查仓库，catalog 查登记列表，mac 必须用 request_mac 申请，其他本机指标用 inspect_mac。edit 用 propose_edit，run 用 @tasks 后 @run。不得以计划代替结果。':'',
  observe(name,args,result){
   attempts++
   const keys=categories(name,args)
   const unavailable=name==='inspect_mac'&&!result.split('\n').some(line=>line.trim()&&!/^(?:PID CPU%|No match|\/)| unavailable$/.test(line))
   if(!unavailable&&!failed.test(result)&&result.trim()&&keys.length){
    for(const key of keys)seen.add(key)
   }
   publish('working')
  },
  approval(key){
   seen.add(key)
   publish('approval','已生成请求 · 等待授权')
  },
  finish(content,canRetry){
   const gaps=missing()
   const ungrounded=(attempts||decision?.route==='local')&&!seen.size
   if(!gaps.length&&!ungrounded&&content.trim()){
    if(attempts)publish('answered')
    return 'answer'
   }
   if(canRetry&&retries<2){
    retries++
    const need=gaps.join('、')||'可核实的本机或仓库结果'
    publish('retry','补查 · '+need)
    return '还缺少'+need+'。请现在调用相应工具，失败则调整参数或改用其他途径。禁止重复相同调用。'
   }
   publish('blocked','任务未完成 · 缺少有效回执')
   return 'blocked'
  }
 }
}
