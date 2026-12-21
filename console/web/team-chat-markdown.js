// A bounded Markdown renderer for chat replies. It creates DOM nodes instead
// of accepting Provider HTML. Remote images are explicit links, never fetched.
const fence=/^\s{0,3}(`{3,}|~{3,})([\w+-]{0,24})\s*$/;
const heading=/^\s{0,3}(#{1,6})\s+(\S.*)$/;
const list=/^\s{0,3}([-+*]|\d{1,6}[.)])\s+(\S.*)$/;
const separator=/^:?-{3,}:?$/;
const rule=/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const pipe=row=>row.trim().replace(/^\||\|$/g,'').split('|').map(c=>c.trim());
const inlineToken=/!?(?:\[[^\]\n]{1,220}\])\(([^\s)<>]{1,2048})\)|`[^`\n]{1,2000}`|\*\*[^*\n]+\*\*|__[^_\n]+__/gu;
function safeUrl(value){
 try{
  const u=new URL(value);
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.href:null;
 }catch{return null;}
}
function inline(container,text,node){
 let cursor=0;
 for(const match of text.matchAll(inlineToken)){
  const i=match.index;
  if(i>cursor)container.append(node('span',text.slice(cursor,i)));
  const raw=match[0];
  if(raw.startsWith('`'))container.append(node('code',raw.slice(1,-1)));
  else if(raw.startsWith('**')||raw.startsWith('__'))container.append(node('strong',raw.slice(2,-2)));
  else {
   const url=safeUrl(match[1]),label=raw.slice(raw.indexOf('[')+1,raw.indexOf(']'));
   if(!url)container.append(node('span',raw));
   else{
    const link=node('a',raw.startsWith('!')?'打开图片：'+label:label);
    link.href=url;link.target='_blank';link.rel='noopener noreferrer';container.append(link);
   }
  }
  cursor=i+raw.length;
 }
 if(cursor<text.length)container.append(node('span',text.slice(cursor)));
}
export function renderChatMarkdown(root,body,node,{extractReference,extractImage,renderGallery}={}){
 const lines=String(body??'').replace(/\r\n?/g,'\n').slice(0,20000).split('\n');
 const region=node('div',undefined,'work-chat-markdown');
 let items=null,paragraph=[];
 const flush=()=>{
  if(paragraph.length){
   const p=node('p');inline(p,paragraph.join('\n'),node);region.append(p);paragraph=[];
  }
  items=null;
 };
 for(let i=0;i<lines.length;i++){
  const line=lines[i],start=line.match(fence);
  if(start){
   flush();
   const code=[],stop=new RegExp('^\\s{0,3}'+start[1][0]+'{'+start[1].length+',}\\s*$');
   while(i+1<lines.length&&!stop.test(lines[i+1]))code.push(lines[++i]);
   if(i+1<lines.length)i++;
   const pre=node('pre'),content=node('code',code.join('\n'));pre.append(content);region.append(pre);continue;
  }
  if(!line.trim()){flush();continue;}
  const image=extractImage?.(line);
  if(image&&renderGallery){
   flush();
   const group=[image];
   while(group.length<5&&i+1<lines.length){
    const nextImage=extractImage(lines[i+1]);if(!nextImage)break;
    i++;group.push(nextImage);
   }
   region.append(renderGallery(group));continue;
  }
  const external=extractReference?.(line);
  if(external){
   flush();
   if(external.text){const p=node('p');inline(p,external.text,node);region.append(p);}
   region.append(...external.cards);continue;
  }
  const next=lines[i+1];
  if(line.includes('|')&&next?.includes('|')&&pipe(next).every(c=>separator.test(c))){
   const cols=pipe(line);
   if(cols.length>1&&cols.length<=12&&cols.length===pipe(next).length){
    flush();
    const table=node('table'),head=node('thead'),tbody=node('tbody'),hr=node('tr'),wrapper=node('div',undefined,'work-chat-table');
    head.append(hr);table.append(head,tbody);wrapper.append(table);region.append(wrapper);
    for(const label of cols){const cell=node('th');cell.scope='col';inline(cell,label,node);hr.append(cell);}
    i++;
    for(let count=0;count<100&&i+1<lines.length&&lines[i+1].includes('|');count++){
     const cells=pipe(lines[i+1]);if(cells.length!==cols.length)break;
     i++;const tr=node('tr');tbody.append(tr);
     for(const value of cells){const cell=node('td');inline(cell,value,node);tr.append(cell);}
    }
    continue;
   }
  }
  const h=line.match(heading);
  if(h){flush();const title=node('h'+Math.min(6,h[1].length+2));inline(title,h[2],node);region.append(title);continue;}
  if(rule.test(line)){flush();region.append(node('hr'));continue;}
  const entry=line.match(list);
  if(entry){
   const ordered=/^\d/.test(entry[1]),tag=ordered?'ol':'ul';
   if(!items||items.tag!==tag){flush();const value=node(tag);if(ordered)value.start=Number.parseInt(entry[1],10);region.append(value);items={tag,value};}
   const li=node('li');inline(li,entry[2],node);items.value.append(li);continue;
  }
  if(/^\s{0,3}>\s?/.test(line)){
   flush();const quote=node('blockquote');inline(quote,line.replace(/^\s{0,3}>\s?/,''),node);region.append(quote);continue;
  }
  items=null;paragraph.push(line);
 }
 flush();root.append(region);
}
