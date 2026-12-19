import {splitDriveReferences} from './team-drive-references.js';

const labels={file:'Drive 文件',folder:'Drive 文件夹',document:'Google 文档',spreadsheets:'Google 表格',presentation:'Google 幻灯片'};

function addFilePreview(card,canonicalUrl,node){
 const trigger=node('button','在聊天内预览','work-chat-preview-toggle');
 trigger.type='button';
 trigger.setAttribute('aria-expanded','false');
 let preview;
 trigger.onclick=()=>{
  if(preview){
   preview.remove();preview=undefined;
   trigger.textContent='在聊天内预览';
   trigger.setAttribute('aria-expanded','false');
   return;
  }
  const url=new URL(canonicalUrl);
  url.pathname=url.pathname.replace(/\/view$/u,'/preview');
  preview=node('div',undefined,'work-chat-preview');
  const frame=node('iframe');
  frame.title='Google Drive 文件预览';
  frame.referrerPolicy='no-referrer';
  frame.setAttribute('sandbox','allow-scripts allow-same-origin');
  frame.src=url.href;
  preview.append(
   node('small','预览由 Google Drive 提供。若未显示，请打开原件并检查登录或访问权限。'),
   frame
  );
  card.append(preview);
  trigger.textContent='收起预览';
  trigger.setAttribute('aria-expanded','true');
 };
 card.append(trigger);
}

export function renderWorkChatMessageBody(container,body,node){
 const {text,references}=splitDriveReferences(body);
 if(text)container.append(node('p',text));
 for(const {kind,url} of references){
  const card=node('div',undefined,'work-chat-file');
  const action=node('a','在 Google Drive 中打开');
  action.href=url;
  action.target='_blank';
  action.rel='noopener noreferrer';
  card.append(node('strong',labels[kind]),node('small','链接引用 · 未核验访问'),action);
  if(kind==='file')addFilePreview(card,url,node);
  container.append(card);
 }
}
