export function renderSkillMarkdown(root,content,doc=document){
 root.replaceChildren();
 const add=(tag,text,parent=root)=>{const e=doc.createElement(tag);e.textContent=text;parent.append(e);return e};
 let fence=null,list=null;
 for(const line of String(content??'').split(/\r?\n/u)){
  if(/^\s*\x60{3}/.test(line)){
   if(fence){add('pre',fence.join('\n'));fence=null}else{fence=[];list=null}
   continue;
  }
  if(fence){fence.push(line);continue}
  const item=line.match(/^\s*[-*+]\s+(.+)/u);
  if(item){if(!list){list=doc.createElement('ul');root.append(list)}add('li',item[1],list);continue}
  list=null;
  const heading=line.match(/^\s*(#{1,6})\s+(.+)/u);
  if(heading){add('h'+Math.min(heading[1].length+2,6),heading[2]);continue}
  if(line.trim())add('p',line);
 }
 if(fence)add('pre',fence.join('\n'));
}
export function createSkillReader({api,selectedProject,doc=document}){
 const make=(tag,text,cls)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el};
 const button=text=>{const el=make('button',text);el.type='button';return el};
 const dialog=make('dialog',undefined,'skill-document'),header=make('div',undefined,'projects-head'),title=make('h2','技能文档'),closeButton=button('关闭'),meta=make('p',undefined,'muted');
 const status=make('p'),toggle=button('查看 Markdown 原文'),body=make('div',undefined,'skill-document-body');
 title.id='skillDocumentHeading';dialog.setAttribute('aria-labelledby',title.id);status.setAttribute('role','status');
 header.append(title,closeButton);dialog.append(header,meta,status,toggle,body);doc.body.append(dialog);
 let generation=0;
 const close=()=>{generation++;body.replaceChildren();if(dialog.open)dialog.close()};
 closeButton.onclick=close;dialog.addEventListener('cancel',close);
 async function open(item){
  const project=selectedProject();if(!project)return;
  const seq=++generation,readCurrent=()=>generation===seq&&selectedProject()===project&&dialog.open;
  title.textContent=item.id;meta.textContent='';body.replaceChildren();toggle.hidden=true;status.textContent='正在读取…';
  if(!dialog.open)dialog.showModal();
  try{
   const data=await api('readSkillVersion',{id:item.id,version:item.version});
   if(!readCurrent())return;
   if(data.id!==item.id||data.version!==item.version||typeof data.content!=='string')throw Error('skill_version_mismatch');
   meta.textContent=['版本 '+data.version,data.active===true?'已启用':'未启用',data.source?.type==='pinned-product-draft'?'与固定产品草案一致 · '+data.source.path+' @ '+data.source.revision.slice(0,8):'来源未记录'].join(' · ');
   let raw=false;
   const draw=()=>{if(!readCurrent())return;if(raw)body.replaceChildren(make('pre',data.content));else renderSkillMarkdown(body,data.content,doc);
    toggle.textContent=raw?'查看 Markdown 预览':'查看 Markdown 原文';toggle.setAttribute('aria-pressed',String(raw))};
   toggle.onclick=()=>{raw=!raw;draw()};status.textContent='';toggle.hidden=false;draw();
  }catch{if(readCurrent())status.textContent='暂时无法读取此项目的技能版本，请刷新后重试。'}
 }
 return {open,close,list(root,rows,{enable}={}){const project=selectedProject();root.replaceChildren();root.classList.add('skill-document-list');if(!rows?.length){root.append(make('p','此项目没有已登记的技能版本。'));return}
  for(const item of rows){
   const entry=button(item.id+' · '+(item.version.length>14?item.version.slice(0,8)+'…':item.version));entry.title='完整版本：'+item.version;entry.setAttribute('aria-haspopup','dialog');
   const state=make('span',item.active?'已启用':'未启用','pill');state.dataset.tone=item.active?'success':'neutral';
   entry.append(state);entry.onclick=()=>{if(project&&selectedProject()===project)void open(item)};
   if(enable&&!item.active){
    const row=make('div',undefined,'skill-document-row'),activate=button('启用');
    activate.setAttribute('aria-label','启用 '+item.id+' / '+item.version);
    activate.onclick=()=>{if(project&&selectedProject()===project)void enable(item);};
    row.append(entry,activate);root.append(row);
   }else root.append(entry);
  }
 }};
}
