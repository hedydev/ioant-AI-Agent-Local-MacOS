export async function design(prompt,history,model,signal,ollama){
 const messages=[{role:'system',content:'你是产品设计师。用户要真实界面原型，系统会根据你的 JSON 绘制 PNG。只输出合法JSON，不写代码围栏。格式 {"name":"英文短品牌","summary":"一句中文设计方案","screens":[{"title":"页面标题","style":"list","hero":"卡片主标题","items":[["主文案","副文案"],["主文案","副文案"],["主文案","副文案"],["主文案","副文案"]]}]}。生成两到三个不同页面，style 从 list 列表、chat 会话、cards 发现中选，文案具体真实贴合需求，中文每条不超过14字。'},
 ...history.slice(-3).map(({role,content})=>({role,content:content.slice(0,300)})),{role:'user',content:prompt}]
 const r=await ollama('chat',{model,messages,stream:false,think:false,keep_alive:'20s',options:{num_ctx:8192,num_predict:1100,temperature:0.3}},signal)
 const text=(await r.json()).message.content
 const d=JSON.parse(text.slice(text.indexOf('{'),text.lastIndexOf('}')+1))
 if(!Array.isArray(d.screens)||!d.screens.length)throw Error('invalid_design')
 return {name:String(d.name||'Studio').slice(0,20),summary:String(d.summary||'').slice(0,250),screens:d.screens.slice(0,3).map(s=>({
  title:String(s.title||'').slice(0,12),hero:String(s.hero||s.title).slice(0,18),style:s.style,
  items:s.items.slice(0,5).map(row=>[String(row[0]||'').slice(0,25),String(row[1]||'').slice(0,30)])
 }))}
}
