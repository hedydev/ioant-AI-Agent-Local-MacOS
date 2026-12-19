import {splitDriveReferences} from './team-drive-references.js';

const labels={file:'Drive 文件',folder:'Drive 文件夹',document:'Google 文档',spreadsheets:'Google 表格',presentation:'Google 幻灯片'};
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
  container.append(card);
 }
}
