import {projectIdentity} from './team-module-icons.js';
/** Reusable selector: a selection has no side effect until the footer is confirmed. */
export function openResourcePicker({title,description,items,groups=[],selectedId='',confirmLabel='确认选择',isCurrent=()=>true,onConfirm},doc=document){
 const make=(tag,text,cls)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
 const button=text=>{const el=make('button',text);el.type='button';return el;};
 const dialog=make('dialog',undefined,'team-resource-picker'),head=make('div',undefined,'projects-head');
 const heading=make('h2',title),close=button('关闭'),intro=make('p',description,'muted'),tabs=make('div',undefined,'team-tabs');
 const search=make('input'),list=make('div',undefined,'resource-picker-list'),status=make('p',undefined,'muted'),bar=make('div',undefined,'actions'),confirm=button(confirmLabel);
 heading.id='teamResourcePickerTitle';dialog.setAttribute('aria-labelledby',heading.id);
 tabs.setAttribute('role','group');tabs.setAttribute('aria-label','资源分类');
 search.type='search';search.placeholder='搜索名称、路径或标识';search.setAttribute('aria-label','搜索选项');
 status.setAttribute('role','status');
 head.append(heading,close);bar.append(confirm);dialog.append(head,intro,tabs,search,list,status,bar);doc.body.append(dialog);
 let selected=items.some(item=>item.id===selectedId)?selectedId:'',tab=items.find(item=>item.id===selected)?.group??groups[0]?.id??'',busy=false;
 function draw(){
  const term=search.value.trim().toLocaleLowerCase(),shown=items.filter(item=>(!tab||item.group===tab)&&[item.title,...(item.lines??[])].join(' ').toLocaleLowerCase().includes(term));
  list.replaceChildren();
  if(!shown.length)list.append(make('p',term?'没有匹配结果。':'这一类暂时没有可选项。','muted'));
  for(const item of shown){
   const row=button(undefined);row.className='resource-picker-row';
   row.setAttribute('aria-pressed',String(item.id===selected));
   const title=make('strong');
   if(item.resourceType==='chatgpt-project')title.append(projectIdentity(item.title,{linked:true}));
   else title.textContent=item.title;
   row.append(title,...(item.lines??[]).map(line=>make('small',line)));
   row.onclick=()=>{if(busy)return;selected=item.id;for(const el of list.querySelectorAll('button'))el.setAttribute('aria-pressed',String(el===row));confirm.disabled=false;};
   list.append(row);
  }
  confirm.disabled=busy||!shown.some(item=>item.id===selected);
 }
 function drawTabs(){
  tabs.hidden=!groups.length;tabs.replaceChildren();
  for(const group of groups){
   const control=button(group.label);control.setAttribute('aria-pressed',String(group.id===tab));
   control.onclick=()=>{if(busy||group.id===tab)return;tab=group.id;selected='';drawTabs();draw();[...tabs.children].find(el=>el.getAttribute('aria-pressed')==='true')?.focus();};
   tabs.append(control);
  }
 }
 search.oninput=draw;
 close.onclick=()=>{if(!busy)dialog.close();};
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 confirm.onclick=async()=>{
  const item=items.find(item=>item.id===selected&&(!tab||item.group===tab));
  if(!item||busy||confirm.disabled)return;
  if(!isCurrent()){dialog.close();return;}
  busy=true;for(const el of dialog.querySelectorAll('button,input'))el.disabled=true;
  try{await onConfirm(item);if(dialog.open)dialog.close();}
  catch(error){
   if(!dialog.open)return;
   status.textContent=error?.message||'没有确认操作成功，请刷新后再试。';
   for(const el of dialog.querySelectorAll('button,input'))el.disabled=false;
  }finally{busy=false;}
 };
 drawTabs();draw();dialog.showModal();search.focus();
}
export function gitResourceRows(checkouts){
 return checkouts.map(row=>{
  const remote=Boolean(row.repository||row.hasRemote);
  return {id:row.checkoutId,title:row.checkoutId,group:remote?'remote':'local',lines:[
   row.workingDirectory||'目录路径未返回',
   '分支：'+(row.branch??(row.detached?'分离 HEAD':'未识别')),
   remote?'远端：'+(row.repository??'已配置'):'仅本地 · 没有远端'
  ]};
 });
}
export const chatResourceRows=projects=>projects.map(row=>({id:row.id,title:row.name,resourceType:'chatgpt-project',lines:[row.id]}));
