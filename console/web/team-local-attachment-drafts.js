export const attachmentLabels={image:'图片',document:'文件',video:'视频'};
const previewImage=/^image\/(png|jpeg|webp|gif|avif)$/i;
const previewVideo=/^video\/(mp4|webm|quicktime)$/i;
const imageName=/\.(png|jpe?g|webp|gif|avif|heic|heif)$/i,videoName=/\.(mp4|mov|webm|m4v)$/i;
const maxBytes=24*1024*1024,maxCount=4;
export function localAttachmentKind(file){
 const name=String(file?.name??''),mime=String(file?.type??'');
 if(/^image\//i.test(mime)||imageName.test(name))return 'image';
 if(/^video\//i.test(mime)||videoName.test(name))return 'video';
 return 'document';
}
export function attachmentPreviewMime(file){
 const mime=String(file?.type??'');
 return previewImage.test(mime)||previewVideo.test(mime)?mime:'';
}
export function bindLocalAttachmentDrafts({$,scopeKey,icon,node,notify,onChange,canDirectSend=()=>false}){
 const input=$('#workChatLocalFile'),candidate=new Map();
 let pending=null,sequence=0;
 const items=()=>candidate.get(scopeKey())??[];
 function publish(key,rows){
  candidate.delete(key);if(rows.length)candidate.set(key,rows);
  if(candidate.size>16)candidate.delete(candidate.keys().next().value);
  onChange();
 }
 const summary=file=>file.size<1024*1024?(file.size/1024).toFixed(1)+' KB':(file.size/1024/1024).toFixed(1)+' MB';
 for(const button of document.querySelectorAll('[data-attachment-kind]')){
  const kind=button.dataset.attachmentKind;
  button.prepend(icon({image:'image',document:'document',video:'video'}[kind]));
  button.onclick=()=>{
   const key=scopeKey();
   if(!key||!['image','document'].includes(kind))return;
   pending={scope:key,kind};
   input.accept=({image:'image/png,image/jpeg,image/webp,image/gif,image/avif,.heic,.heif',video:'video/mp4,video/webm,video/quicktime,.m4v',document:''})[kind];
   input.value='';input.click();
  };
 }
 input.onchange=()=>{
  const open=pending;pending=null;
  if(!open||open.scope!==scopeKey()){input.value='';return;}
  const selected=[...input.files];input.value='';
  if(!selected.length)return;
  if(selected.some(f=>!f.size||localAttachmentKind(f)==='video'||localAttachmentKind(f)!==open.kind)){
   notify('所选文件与分类不一致，或文件是空的。请从对应分类重新选。');return;
  }
  const prior=items(),size=prior.reduce((acc,r)=>acc+r.file.size,0);
  if(prior.length+selected.length>maxCount||size+selected.reduce((acc,file)=>acc+file.size,0)>maxBytes){
   notify('本地预览最多保留 4 个文件、总计 24 MB。请先移除较大的附件。');return;
  }
  const next=[...prior];
  for(const file of selected){
   if(!next.some(r=>r.file.name===file.name&&r.file.lastModified===file.lastModified&&r.file.size===file.size))
    next.push({id:++sequence,file,kind:open.kind});
  }
  publish(open.scope,next);notify(canDirectSend()?'已选附件。发送前文件仍只在本机。':'已暂存在浏览器，未上传。直传未接通，移除本地附件后才可发送文字或 Drive 链接。');
 };
 function preview(row){
  const mime=attachmentPreviewMime(row.file);
  const modal=node('dialog',undefined,'work-chat-media-dialog'),heading=node('h2',row.file.name),top=node('div',undefined,'projects-head');
  modal.setAttribute('aria-label','预览本地'+attachmentLabels[row.kind]);
  const close=node('button','关闭');close.type='button';close.onclick=()=>modal.close();
  top.append(heading,close);modal.append(top,node('p',attachmentLabels[row.kind]+' · '+summary(row.file)+' · 仅本地，未上传','muted'));
  let url;
  if(mime){
   url=URL.createObjectURL(row.file);
   const media=node(mime.startsWith('image/')?'img':'video',undefined,'composer-local-media');
   if(media.tagName==='IMG')media.alt=row.file.name;
   else{media.controls=true;media.preload='metadata';}
   media.src=url;modal.append(media);
   media.onerror=()=>{media.remove();modal.append(node('p','浏览器无法预览此格式，文件仍未上传。','muted'));};
  }else modal.append(node('p','此格式只显示文件信息。','muted'));
  modal.addEventListener('close',()=>{if(url)URL.revokeObjectURL(url);modal.remove();},{once:true});
  document.body.append(modal);modal.showModal();
 }
 function render(parent){
  const key=scopeKey();
  for(const row of items()){
   const chip=node('div',undefined,'composer-attachment local-attachment-chip'),open=node('button',undefined,'composer-attachment-preview');
   open.type='button';open.setAttribute('aria-label','预览 '+row.file.name);
   open.append(icon({image:'image',document:'document',video:'video'}[row.kind]),node('span',row.file.name));
   open.onclick=()=>preview(row);
   const remove=node('button',undefined,'composer-attachment-remove');
   remove.type='button';remove.setAttribute('aria-label','移除 '+row.file.name);remove.append(icon('close'));
   remove.onclick=()=>{if(key&&scopeKey()===key){publish(key,items().filter(item=>item.id!==row.id));if(!items().length)notify('本地附件已移除。');}};
   chip.append(open,node('small','未上传','local-attachment-state'),remove);parent.append(chip);
  }
 }
 return {count:()=>items().length,snapshot:()=>items().slice(),clear(){const key=scopeKey();if(key)publish(key,[]);},render,resetPicker(){pending=null;input.value='';}};
}
