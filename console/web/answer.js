import {marked} from './marked.js'
const tags={paragraph:'p',strong:'strong',em:'em',del:'del',blockquote:'blockquote',codespan:'code',br:'br',hr:'hr',list_item:'li'}
function node(parent,tag,value){
 const el=document.createElement(tag)
 if(value!==undefined)el.textContent=value
 parent.append(el)
 return el
}
function draw(parent,tokens){
 for(const t of tokens){
  if(t.type==='space')continue
  if(t.type==='code'){node(node(parent,'pre'),'code',t.text);continue}
  if(t.type==='list'){
   const list=node(parent,t.ordered?'ol':'ul')
   if(t.ordered&&t.start>1)list.start=t.start
   draw(list,t.items)
   continue
  }
  if(t.type==='table'){
   const wrap=node(parent,'div')
   wrap.className='table-wrap'
   const table=node(wrap,'table')
   for(const cells of [t.header,...t.rows]){
    const row=node(table,'tr')
    for(const cell of cells)draw(node(row,cell.header?'th':'td'),cell.tokens)
   }
   continue
  }
  if(t.type==='link'){
   let target=parent
   if(/^https?:\/\//i.test(t.href)){
    target=node(parent,'a')
    target.href=t.href
    target.target='_blank'
    target.rel='noopener noreferrer'
   }
   draw(target,t.tokens)
   continue
  }
  const tag=t.type==='heading'?'h'+Math.min(5,t.depth+1):tags[t.type]
  const target=tag?node(parent,tag):parent
  if(t.tokens)draw(target,t.tokens)
  else if(!['br','hr'].includes(t.type))target.append(document.createTextNode(t.text??t.raw))
 }
}
export function answer(el,m){
 el.className=m.role
 if(m.role!=='assistant'){el.textContent=m.content;return}
 try{draw(el,marked.lexer(m.content))}catch{el.textContent=m.content}
}

// Render a constrained layout, never model-supplied markup or JavaScript.
export function preview(parent,design,english,open){
 const images=[]
 node(parent,'small',english?'Select an image to enlarge':'点击图片放大查看')
 const group=node(parent,'div')
 group.className='mockups'
 const ink='#181827',accent='#6046e8',muted='#737483'
 for(const [index,s] of design.screens.entries()){
  const card=node(group,'div')
  const canvas=node(card,'canvas')
  canvas.width=720;canvas.height=1400
  canvas.setAttribute('aria-label',s.title)
  const c=canvas.getContext('2d')
  c.scale(2,2)
  function box(x,y,w,h,r,color){
   c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
  }
  function text(value,x,y,size=14,color=ink,weight=500,width=290){
   c.font=weight+' '+size+'px system-ui'
   c.fillStyle=color
   c.fillText(value,x,y,width)
  }
  function art(x,y,w,h,i){
   const colors=[['#ed754e','#fcce97','#9e315f'],['#4635db','#c1a3ff','#ec84aa'],['#12645a','#bfe9b3','#178f89'],['#edaa31','#f4edb0','#fc7c53']][i%4]
   const g=c.createLinearGradient(x,y,x+w,y+h)
   colors.forEach((color,j)=>g.addColorStop(j/2,color))
   c.save()
   box(x,y,w,h,Math.min(22,w/2),g);c.clip()
   for(let j=0;j<5;j++){
    c.beginPath();c.ellipse(x+w*.73,y+h*(.48+j*.1),w*.55,h*.24,(i+1)*.6,0,Math.PI*2)
    c.strokeStyle='#ffffff70';c.lineWidth=Math.max(1,w*.012);c.stroke()
   }
   c.restore()
  }
  box(0,0,360,700,28,'#f8f8fc')
  text('9:41',25,27,13,ink,700)
  text('▴▴▴   5G  ▰',264,27,12)
  text(design.name.toUpperCase(),22,65,14,accent,800,156)
  text('•••',306,63,18)
  text(s.title,22,109,29,ink,750,305)
  if(s.style==='cards'){
   s.items.forEach(([title,sub],i)=>{
    if(i>=4)return
    const x=20+i%2*165,y=134+Math.floor(i/2)*241
    art(x,y,154,168,i+index)
    text(title,x+2,y+192,15,ink,700,148)
    text(sub,x+2,y+213,12,muted,500,148)
   })
  }else if(s.style==='chat'){
   text(s.hero,22,137,13,muted)
   s.items.forEach(([title,sub],i)=>{
    const right=i%2,y=166+i*83
    if(!right)art(18,y,36,36,i)
    const x=right?104:62
    text(title,x+8,y+11,12,muted,500,212)
    box(x,y+20,235,44,17,right?accent:'#e9e8f3')
    text(sub||title,x+13,y+47,14,right?'white':ink,500,207)
   })
   box(19,601,322,49,25,'#eaeaf3');text('+',34,633,22)
   text(english?'Message…':'输入消息…',66,632,14,muted)
   box(297,607,37,37,19,accent);text('↑',309,633,20,'white')
  }else{
   art(20,132,320,104,index+1)
   box(20,132,320,104,22,'#16102c44')
   text(s.hero,36,194,21,'white',750,280)
   s.items.forEach(([title,sub],i)=>{
    const y=263+i*70
    art(22,y,48,48,i)
    text(title,84,y+19,16,ink,680,226)
    text(sub,84,y+41,13,muted,500,224)
    text('›',321,y+28,19,muted)
   })
  }
  if(s.style!=='chat'){
   box(16,619,328,54,27,ink)
   const w=318/design.screens.length
   design.screens.forEach((p,i)=>text(p.title,43+w*i,651,14,i===index?'#dcff84':'#e0e0ea',650,w-22))
  }
  box(126,685,108,5,3,ink)
  canvas.tabIndex=0
  canvas.setAttribute('role','button')
  canvas.onclick=()=>open?.(images,index)
  canvas.onkeydown=e=>{
   if(e.key==='Enter'||e.key===' '){e.preventDefault();canvas.click()}
  }
  const save=node(card,'button',(english?'Save PNG':'下载 PNG')+' · '+s.title)
  images.push({title:s.title,canvas,save})
  save.onclick=()=>{
   const link=document.createElement('a')
   link.download='screen-'+(index+1)+'.png'
   link.href=canvas.toDataURL()
   link.click()
  }
 }
}
