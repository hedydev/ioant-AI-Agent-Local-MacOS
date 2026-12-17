import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {randomUUID} from 'node:crypto'
const execute=promisify(execFile)
const actions={
 activity:['打开 Mac 活动监视器','/usr/bin/open','-b','com.apple.ActivityMonitor'],
 memory:['读取虚拟内存分页统计','/usr/bin/vm_stat'],
 swap:['读取交换空间用量','/usr/sbin/sysctl','vm.swapusage'],
 cpu:['连续两次采样 CPU 与进程','/usr/bin/top','-l','2','-s','1','-n','8','-o','cpu','-stats','pid,command,cpu,mem'],
 disks:['查看本机磁盘容量与挂载路径','/bin/df','-hl'],
 traffic:['读取网络接口流量计数','/usr/sbin/netstat','-ibn'],
 hardware:['读取 CPU 型号、核心数和物理内存','/usr/sbin/sysctl','machdep.cpu.brand_string','hw.ncpu','hw.memsize']
}
export const macTool={type:'function',function:{name:'request_mac',
 description:'仅在用户要求打开活动监视器或需要更详细的本机诊断时调用。组合最多四项，生成一次性授权卡，等待真实回执。'+Object.entries(actions).map(([key,[title]])=>key+'='+title).join('；'),
 parameters:{type:'object',required:['operations'],properties:{operations:{type:'array',items:{type:'string',enum:Object.keys(actions)},minItems:1,maxItems:4}}}}}
function steps(keys){
 if(!Array.isArray(keys)||!keys.length||keys.length>4||new Set(keys).size!==keys.length)throw Error('invalid_job')
 return keys.map(key=>{
  if(typeof key!=='string'||!Object.hasOwn(actions,key))throw Error('invalid_job')
  const [title,...argv]=actions[key]
  return {title,argv}
 })
}
export function macRequest(keys){
 return {id:randomUUID(),keys,steps:steps(keys),expires:Date.now()+600000}
}
export function validateMac(request){
 if(!request||request.used||!Number.isFinite(request.expires)||Date.now()>=request.expires||
    JSON.stringify(steps(request.keys))!==JSON.stringify(request.steps))throw Error('invalid_job')
}
export async function runMac(keys,signal,record){
 for(const {title,argv:[file,...args]} of steps(keys)){
  signal.throwIfAborted()
  let receipt
  try{
   const {stdout}=await execute(file,args,{signal,timeout:12000,maxBuffer:512000,env:{PATH:'/usr/bin:/bin:/usr/sbin:/sbin',LC_ALL:'C'}})
   const text=stdout.trim()
   receipt={tag:title,ok:true,output:file==='/usr/bin/open'?'系统已接受打开请求，未确认窗口可见。':text.slice(0,2400)+(text.length>2400?'…（已截断）':'')}
  }catch(e){
   receipt={tag:title,ok:false,output:signal.aborted?'已停止，结果未确认':e.killed?'超时，结果未确认':'执行失败 · '+String(e.code)}
  }
  await record(receipt)
  signal.throwIfAborted()
 }
}
