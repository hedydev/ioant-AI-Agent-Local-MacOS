import {sameDraftFiles} from './team-native-attachment-send.js';
import {bindLocalAttachmentDrafts} from './team-local-attachment-drafts.js';
import {bindLocalDictation} from './team-voice-dictation.js';
import {splitDriveReferences} from './team-drive-references.js';
import {driveKindLabel,openDrivePreview} from './team-work-chat-files.js';

export function chatDraftPayload(text,links=[]){
 const base=String(text??'').trim(),existing=new Set(splitDriveReferences(base).references.map(x=>x.url));
 const extra=[];
 for(const item of links){
  const found=splitDriveReferences(item?.url);
  const ref=found.references[0];
  if(found.text||!ref||existing.has(ref.url))continue;
  existing.add(ref.url);extra.push(ref.url);
 }
 return [base,...extra].filter(Boolean).join('\n');
}
export function bindWorkChatInput({$,draftKey,icon,onAttachmentChange=()=>{},canDirectSend=()=>false}){
 const draft=$('#workChatDraft'),voice=$('#workChatVoice'),file=$('#workChatFile'),status=$('#workChatInputStatus');
 const toggle=$('#workChatAttachToggle'),options=$('#workChatAttachOptions'),files=$('#workChatDraftFiles');
 const dialog=$('#workChatFileDialog'),link=$('#workChatFileLink'),issue=$('#workChatFileIssue');
 const sets=new Map();
 let scope=null;
 const links=()=>sets.get(draftKey())??[];
 const body=()=>chatDraftPayload(draft.value,links());
 function save(items){
  const key=draftKey();if(!key)return;
  sets.delete(key);if(items.length)sets.set(key,items);
  if(sets.size>80)sets.delete(sets.keys().next().value);
  refresh();
 }
 const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
 const local=bindLocalAttachmentDrafts({$,scopeKey:draftKey,icon,node,canDirectSend,
  notify:text=>{status.textContent=text;},
  onChange:()=>{menu(false);refresh();onAttachmentChange();}
 });

 function refresh(){
  const key=draftKey(),selected=links(),native=canDirectSend();
  toggle.setAttribute('aria-haspopup',native?'true':'dialog');
  toggle.setAttribute('aria-controls',native?'workChatAttachOptions':'workChatFileDialog');
  toggle.title=native?'添加附件':'添加 Google Drive 附件';
  toggle.setAttribute('aria-label',toggle.title);
  if(!native&&!options.hidden)menu(false);
  files.hidden=!selected.length&&!local.count();files.replaceChildren();
  for(const ref of selected){
   const chip=node('div',undefined,'composer-attachment'),open=node('button',driveKindLabel(ref.kind),'composer-attachment-preview');
   open.type='button';open.setAttribute('aria-label','预览 '+driveKindLabel(ref.kind));open.onclick=()=>openDrivePreview(ref);
   const remove=node('button',undefined,'composer-attachment-remove');
   remove.type='button';remove.setAttribute('aria-label','移除 '+driveKindLabel(ref.kind));remove.append(icon('close'));
   remove.onclick=()=>{if(key===draftKey())save(links().filter(l=>l.url!==ref.url));};
   chip.append(open,remove);files.append(chip);
  }
  local.render(files);
 }
 function setVoice(listening){
  voice.replaceChildren(icon(listening?'stop':'microphone'));
  const name=listening?'停止听写':'听写';voice.title=listening?name:'网页听写；也可在输入框按 Mac 键盘的麦克风键';voice.setAttribute('aria-label',name);voice.setAttribute('aria-pressed',String(listening));
 }
 function menu(open){
  options.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
 }
 toggle.replaceChildren(icon('plus'));$('#workChatSend').replaceChildren(icon('send'));setVoice(false);
 toggle.onclick=()=>{if(draftKey()){if(canDirectSend())menu(options.hidden);else openDriveLink();}};
 document.addEventListener('click',event=>{if(!options.hidden&&!toggle.contains(event.target)&&!options.contains(event.target))menu(false);});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!options.hidden){menu(false);toggle.focus();}});
 function openDriveLink(){
  scope=draftKey();if(!scope||dialog.open)return;
  menu(false);link.value='';issue.textContent='';dialog.showModal();link.focus();
 }
 file.onclick=openDriveLink;
 $('#cancelWorkChatFile').onclick=()=>dialog.close();
 $('#insertWorkChatFile').onclick=()=>{
  if(!scope||scope!==draftKey()){dialog.close();return;}
  const parsed=splitDriveReferences(link.value.trim()),current=links();
  if(parsed.references.length!==1||parsed.text){issue.textContent='请粘贴一个 Google Drive 或 Google 文档文件链接。';return;}
  const ref=parsed.references[0];
  const existing=splitDriveReferences(body()).references;
  if(existing.some(x=>x.url===ref.url)){issue.textContent='此链接已在草稿中。';return;}
  if(existing.length>=5){issue.textContent='一条消息最多附 5 个文件链接。';return;}
  const next=[...current,ref];
  if(chatDraftPayload(draft.value,next).length>draft.maxLength){issue.textContent='加入链接后会超过消息字数上限。';return;}
  save(next);dialog.close();draft.focus();
  status.textContent='链接已加入草稿。请确认接收方有文件访问权限。';
 };
 const dictation=bindLocalDictation({voice,install:$('#workChatVoiceInstall'),check:$('#workChatMicCheck'),help:status,
  scopeKey:draftKey,setIcon:setVoice,lang:document.documentElement.lang||'zh-CN',
  onText:text=>{
   const next=[draft.value.trimEnd(),text].filter(Boolean).join('\n');
   if(chatDraftPayload(next,links()).length>draft.maxLength)return false;
   draft.value=next;draft.dispatchEvent(new Event('input',{bubbles:true}));return true;
  }
 });
 return {body,refresh,hasLocalFiles:()=>local.count()>0,localFiles:local.snapshot,
 clearNativeIf(expected,snapshot){
  if(body()!==expected||!sameDraftFiles(snapshot,local.snapshot()))return false;
  draft.value='';save([]);local.clear();status.textContent='';return true;
 },clearIf(expected){
  if(body()!==expected)return false;
  draft.value='';save([]);status.textContent='';return true;
 },stop(){
  dictation.stop();menu(false);local.resetPicker();
  if(dialog.open)dialog.close();status.textContent='';
 }};
}
