import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
const exec=promisify(execFile)
export function thumbnails(html){
 const images=[]
 for(const match of html.matchAll(/\sm="([^"]+)"[^>]*>[\s\S]{0,2000}?<img\b([^>]+)>/gi)){
  try{
   const meta=JSON.parse(match[1].replaceAll('&quot;','"').replaceAll('&amp;','&'))
   const src=match[2].match(/https:\/\/tse[1-4]-mm\.cn\.bing\.net\/th\/id\/[^" <>]+/)?.[0]?.replaceAll('&amp;','&')
   if(!src||!/^https?:\/\//i.test(meta.purl)||!meta.t||images.some(i=>i.src===src||i.url===meta.purl))continue
   images.push({src,title:meta.t.slice(0,85),url:meta.purl})
   if(images.length===3)break
  }catch{}
 }
 return images
}
export async function visuals({decision,prompt,model,signal,emit,root,ollama}){
 const {visual,subject}=decision
 if(!['photo','diagram','chart','asset'].includes(visual))return
 const label=String(subject||'').trim()
 const step={photo:'搜索公开参考图',diagram:'绘制示意图',chart:'绘制数据图',asset:'读取项目图片'}[visual]
 emit({step,visualPending:true})
 try{
  if(visual==='photo'){
   if(!['web','direct'].includes(decision.route)||!label||label.length>48||!label.split(/\s+/).every(x=>prompt.toLowerCase().includes(x.toLowerCase()))||/[^\p{L}\p{N} -]/u.test(label)||/密码|密钥|私钥|token|secret|password|禁止联网|不要联网|不联网/i.test(prompt))throw Error()
   const u=new URL('https://cn.bing.com/images/search')
   u.searchParams.set('q',label)
   u.searchParams.set('adlt','strict')
   const {stdout}=await exec('/usr/bin/curl',['-q','-fsS','--max-time','10',u.href],{signal,timeout:12000,maxBuffer:3000000})
   const images=thumbnails(stdout)
   if(!images.length)throw Error()
   emit({visual:{kind:visual,images}})
  }else if(visual==='asset'){
   if(!root)throw Error()
   const git=async(...args)=>(await exec('/usr/bin/git',args,{cwd:root,encoding:'buffer',signal,timeout:6000,maxBuffer:2000000})).stdout
   const files=(await git('ls-tree','-r','--name-only','-z','HEAD')).toString().split('\0').filter(f=>/\.(png|jpe?g|webp)$/i.test(f)&&!/(^|\/)\.|secret|private|password/i.test(f))
   const images=[]
   for(const path of files.filter(f=>!label||f.toLowerCase().includes(label.toLowerCase())||prompt.includes(f)).slice(0,3)){
    const b=await git('show','HEAD:'+path).catch(()=>null)
    if(!b||b.length>450000)continue
    const type=b.readUInt16BE(0)===0xffd8?'jpeg':b.toString('ascii',1,4)==='PNG'?'png':b.toString('ascii',8,12)==='WEBP'?'webp':null
    if(type)images.push({src:'data:image/'+type+';base64,'+b.toString('base64'),title:path})
   }
   if(!images.length)throw Error()
   emit({visual:{kind:visual,images}})
  }else{
   const instruction=visual==='chart'?'根据用户明确提供的数据制作柱状图。每项为[名称,非负数值]，严禁虚构数字。':'生成按顺序的流程示意图。每项为[步骤名称,简短解释]，名称不超过10字，解释不超过24字。'
   const r=await ollama('chat',{model,stream:false,think:false,keep_alive:'20s',options:{num_ctx:8192,num_predict:480,temperature:0.1},messages:[{role:'system',content:instruction+'只输出JSON {"title":"标题","items":[...]}，2至7项。'},{role:'user',content:prompt}]},signal)
   const content=(await r.json()).message.content
   const d=JSON.parse(content.slice(content.indexOf('{'),content.lastIndexOf('}')+1))
   if(!Array.isArray(d.items)||d.items.length<2||d.items.length>7||!d.items.every(i=>Array.isArray(i)&&typeof i[0]==='string'&&(visual==='chart'?Number.isFinite(i[1])&&i[1]>=0&&(prompt.match(/-?\d+(?:\.\d+)?/g)||[]).includes(String(i[1])):typeof i[1]==='string')))throw Error()
   emit({visual:{kind:visual,title:String(d.title).slice(0,40),items:d.items}})
  }
 }catch{
  signal.throwIfAborted()
  emit({step:'未取得可用配图，继续回答'})
 }finally{emit({visualPending:false})}
}
