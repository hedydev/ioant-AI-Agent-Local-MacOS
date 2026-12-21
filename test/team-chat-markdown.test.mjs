import test from 'node:test';
import assert from 'node:assert/strict';
import {renderChatMarkdown} from '../console/web/team-chat-markdown.js';
import {renderWorkChatMessageBody} from '../console/web/team-work-chat-files.js';
import {renderThreadMessage} from '../console/web/team-owner-inbox.js';
const node=(tag,text='',cls='')=>({tag,textContent:text,cls,children:[],
 append(...children){this.children.push(...children);},setAttribute(k,v){this[k]=v;}});
const all=(root,tag)=>[...(root.tag===tag?[root]:[]),...root.children.flatMap(c=>all(c,tag))];
test('preserves headings, lists, tables and multiline code without interpreting embedded HTML or loading images',()=>{
 const root=node('div');
 const raw=['## 方案','- **可用**','', '| 模块 | 说明 |','| --- | --- |','| UI | 卡片 |','','```js','<img onerror=alert(1)>','```',
  '[坏链接](javascript:alert1)','![图](https://example.invalid/p.png)','<script>run()</script>'].join('\n');
 renderChatMarkdown(root,raw,node);
 assert.equal(all(root,'h4').length,1);
 assert.equal(all(root,'li').length,1);
 assert.equal(all(root,'strong')[0].textContent,'可用');
 assert.equal(all(root,'th').length,2);
 assert.equal(all(root,'td').length,2);
 assert.equal(all(root,'code')[0].textContent,'<img onerror=alert(1)>');
 assert.equal(all(root,'img').length,0);assert.equal(all(root,'script').length,0);
 assert.deepEqual(all(root,'a').map(a=>a.href),['https://example.invalid/p.png']);
 assert.ok(all(root,'span').some(el=>el.textContent.includes('javascript:')));
});
test('Drive links are cards only outside fenced code in a Provider reply',()=>{
 const link='https://drive.google.com/file/d/fixture_drive_ref123/view';
 const root=node('div');
 renderWorkChatMessageBody(root,'说明 '+link+'\n\n```\n'+link+'\n```',node,{format:'markdown'});
 assert.equal(all(root,'code')[0].textContent,link);
 assert.equal(all(root,'a').filter(a=>a.href===link).length,1);
 assert.ok(all(root,'span').some(el=>el.textContent==='说明'));
});
test('source and original conversation are distinct from message author and unsafe URLs are ignored',()=>{
 const root=node('div'),opts={node,renderBody:renderWorkChatMessageBody,avatar:()=>node('svg')};
 renderThreadMessage(root,{who:'Leader',body:'## 方案',kind:'employee',role:'lead',
  replySource:{provider:'chatgpt',adapter:'chatdock',format:'markdown',model:'instant_fallback'},sourceUrl:'https://chatgpt.com.evil.example/'},opts);
 assert.ok(all(root,'small').some(el=>el.textContent==='ChatGPT · ChatDock · instant_fallback'));
 assert.equal(all(root,'a').length,0);
 assert.equal(all(root,'h4').length,1);
 const other=node('div');
 renderThreadMessage(other,{who:'Leader',body:'## raw',kind:'employee',replySource:{provider:'other',adapter:'other',format:'unknown'}},opts);
 assert.equal(all(other,'h4').length,0);
});
test('groups explicit Drive images, never treats code or unknown hosts as gallery, and retains bare file cards',()=>{
 const root=node('div'),a='https://drive.google.com/file/d/fixture_image123/view',
  b='https://drive.google.com/file/d/fixture_image456/view?resourcekey=example',
  x='https://drive.google.com.example/file/d/fixture_image456/view';
 renderWorkChatMessageBody(root,[
  '## 图片','![<svg>]( '+a+')','![第一张]('+a+')','![第二张]('+b+')','',
  '![外部图]('+x+')','```','![代码]('+a+')','```','文件 '+a,
 ].join('\n'),node,{format:'markdown'});
 const galleries=all(root,'div').filter(e=>e.cls==='work-chat-image-gallery');
 assert.equal(galleries.length,1);
 assert.deepEqual(all(galleries[0],'button').map(e=>e['aria-label']),['预览图片：第一张','预览图片：第二张']);
 assert.equal(all(root,'iframe').length,0);
 assert.equal(all(root,'img').length,0);
 assert.match(all(root,'code')[0].textContent,/^!\[代码\]/);
 assert.equal(all(root,'div').filter(e=>e.cls==='work-chat-file').length,1);
 assert.ok(all(root,'a').some(e=>e.href===x));
});
