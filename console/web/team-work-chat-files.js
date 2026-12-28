import {readProposalEnvelope} from './team-proposal-envelope.js';
import {renderChatMarkdown} from './team-chat-markdown.js';
import {splitDriveReferences} from './team-drive-references.js';

const labels={file:'Drive 文件',folder:'Drive 文件夹',document:'Google 文档',spreadsheets:'Google 表格',presentation:'Google 幻灯片'};
const glyphs={file:'▤',folder:'▱',document:'¶',spreadsheets:'▦',presentation:'▣'};
export const driveKindLabel=kind=>labels[kind]??labels.file;
export function drivePreviewAddress(reference){
 const {references,text}=splitDriveReferences(reference?.url);
 if(text||references.length!==1)return null;
 const ref=references[0];
 if(ref.kind==='folder')return null;
 const url=new URL(ref.url);
 url.pathname=url.pathname.replace(/\/(view|edit)$/u,'/preview');
 return url.href;
}
export function openDrivePreview(reference,doc=document,{caption}={}){
 const {references,text}=splitDriveReferences(reference?.url);
 if(text||references.length!==1)return;
 const ref=references[0],src=drivePreviewAddress(ref);
 const make=(tag,text,cls)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
 const modal=make('dialog',undefined,'work-chat-media-dialog'),heading=make('h2',caption||driveKindLabel(ref.kind));
 const top=make('div',undefined,'projects-head'),close=make('button','关闭'),action=make('a','在 Drive 打开');
 close.type='button';close.onclick=()=>modal.close();
 action.href=ref.url;action.target='_blank';action.rel='noopener noreferrer';
 top.append(heading,close);
 modal.setAttribute('aria-label',driveKindLabel(ref.kind)+'预览');
 modal.append(top,make('p',src?'预览由 Google 提供，图片、视频或文档按文件类型展示。预览权限与对方能否读取是两件事。':'文件夹请在 Drive 打开。','muted'));
 if(src){
  const frame=make('iframe');frame.title=driveKindLabel(ref.kind)+'预览';frame.referrerPolicy='no-referrer';frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation');
  frame.allowFullscreen=true;frame.src=src;modal.append(frame);
 }
 modal.append(action);
 modal.addEventListener('close',()=>modal.remove(),{once:true});doc.body.append(modal);modal.showModal();
}
function driveCard(ref,node){
  const card=node('div',undefined,'work-chat-file');
  const type=node('span',glyphs[ref.kind]??glyphs.file,'work-chat-file-glyph');type.setAttribute('aria-hidden','true');
  const meta=node('div',undefined,'work-chat-file-meta');
  meta.append(node('strong',driveKindLabel(ref.kind)),node('small','Drive 链接 · 未核验访问'));
  const action=node('a','在 Drive 打开');
  action.href=ref.url;action.target='_blank';action.rel='noopener noreferrer';
  card.append(type,meta);
  if(drivePreviewAddress(ref)){
   const preview=node('button','预览','work-chat-preview-toggle');preview.type='button';preview.onclick=()=>openDrivePreview(ref,preview.ownerDocument);card.append(preview);
  }
  card.append(action);return card;
}
// Only explicit Markdown images pointing at a canonical Drive file can use
// the on-demand gallery. No URL from a reply is loaded at render time.
function driveImage(line){
 const match=line.trim().match(/^!\[([^\]\n]{1,160})\]\((https:\/\/[^\s()<>]{1,1400})\)$/u);
 if(!match)return null;
 const {references,text}=splitDriveReferences(match[2]);
 if(text||references.length!==1||references[0].kind!=='file')return null;
 return {...references[0],caption:match[1]};
}
function driveImageGallery(images,node){
 const gallery=node('div',undefined,'work-chat-image-gallery');
 gallery.setAttribute('role','group');gallery.setAttribute('aria-label','Drive 图片');
 for(const image of images){
  const preview=node('button',undefined,'work-chat-image-preview');
  preview.type='button';
  preview.setAttribute('aria-label','预览图片：'+image.caption);
  preview.append(node('span',image.caption),node('small','Drive · 点击预览'));
  preview.onclick=()=>openDrivePreview(image,preview.ownerDocument,{caption:image.caption});
  gallery.append(preview);
 }
 return gallery;
}
export function renderWorkChatMessageBody(container,body,node,{format='plain'}={}){
 if(format==='markdown'){
  const structured=readProposalEnvelope(body);
  const seen=new Set();
  renderChatMarkdown(container,structured?.text??body,node,{extractImage:driveImage,renderGallery:images=>driveImageGallery(images,node),extractReference:line=>{
   if(/[`]|\]\(/.test(line))return null;
   const {text,references}=splitDriveReferences(line),cards=[];
   for(const ref of references){
    if(seen.has(ref.url)||seen.size>=5)continue;
    seen.add(ref.url);cards.push(driveCard(ref,node));
   }
   return cards.length?{text,cards}:null;
  }});
  if(structured){
   const detail=node('details',undefined,'work-chat-raw-receipt');
   const pre=node('pre'),code=node('code',String(body));pre.append(code);
   detail.append(node('summary','原始通信回执（仅查看）'),pre);container.append(detail);
  }
  return;
 }
 const {text,references}=splitDriveReferences(body);
 if(text)container.append(node('p',text));
 for(const ref of references)container.append(driveCard(ref,node));
}
