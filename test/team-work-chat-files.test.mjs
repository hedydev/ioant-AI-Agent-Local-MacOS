import assert from 'node:assert/strict';
import {test} from 'node:test';
import {splitDriveReferences} from '../console/web/team-drive-references.js';
import {renderWorkChatMessageBody} from '../console/web/team-work-chat-files.js';
import {formatEmployeeMessage} from '../console/team-employee-message-format.mjs';

const screenshot='https://drive.google.com/file/d/Test_Screenshot_ID/view';
const report='https://docs.google.com/document/d/Test_Report_ID/edit';
function node(tag,text){
 return {tag,text,textContent:text,attributes:{},children:[],setAttribute(k,v){this.attributes[k]=v;},
  append(...children){for(const child of children){child.parent=this;this.children.push(child);}},
  remove(){this.parent.children=this.parent.children.filter(child=>child!==this);}};
}

test('QA handoff renders source links in chat, never fetching their contents or claiming access',()=>{
 const bubble=node('article');
 renderWorkChatMessageBody(bubble,'Build 17 evidence:\n'+screenshot+'\n'+report,bubbleNode);
 function bubbleNode(tag,text){return node(tag,text);}
 assert.equal(bubble.children[0].text,'Build 17 evidence:');
 const cards=bubble.children.slice(1);
 assert.deepEqual(cards.map(c=>c.children[0].text),['Drive 文件','Google 文档']);
 assert.deepEqual(cards.map(c=>c.children[2].href),[screenshot,report]);
 for(const c of cards){
  assert.match(c.children[1].text,/未核验访问/);
  assert.equal(c.children[2].target,'_blank');
  assert.equal(c.children[2].rel,'noopener noreferrer');
 }
});

test('only the Drive file card previews on click; collapsing removes the external frame',()=>{
 const bubble=node('article');
 renderWorkChatMessageBody(bubble,screenshot+'?resourcekey=0-example'+'\n'+report,node);
 const [file,doc]=bubble.children;
 const trigger=file.children.find(child=>child.tag==='button');
 assert.equal(trigger.type,'button');
 assert.equal(trigger.attributes['aria-expanded'],'false');
 assert.equal(doc.children.some(child=>child.tag==='button'),false);
 assert.equal(file.children.some(child=>child.children.some(n=>n.tag==='iframe')),false);
 trigger.onclick();
 assert.equal(trigger.attributes['aria-expanded'],'true');
 assert.equal(trigger.textContent,'收起预览');
 const preview=file.children.at(-1);
 const frame=preview.children.find(child=>child.tag==='iframe');
 assert.equal(frame.src,screenshot.replace(/\/view$/u,'/preview')+'?resourcekey=0-example');
 assert.equal(frame.attributes.sandbox,'allow-scripts allow-same-origin');
 assert.equal(frame.referrerPolicy,'no-referrer');
 assert.match(file.children[1].text,/未核验访问/);
 assert.match(preview.children[0].text,/检查登录或访问权限/);
 trigger.onclick();
 assert.equal(trigger.attributes['aria-expanded'],'false');
 assert.equal(file.children.includes(preview),false);
 assert.equal(file.children[2].href,screenshot+'?resourcekey=0-example');
});

test('only canonical HTTPS Google file references become cards, with bounded dedupe',()=>{
 const bad=['https://drive.google.com.evil.invalid/file/d/Test_Screenshot_ID/view',
  'https://fake@drive.google.com/file/d/Test_Screenshot_ID/view',
  'https://drive.google.com:8888/file/d/Test_Screenshot_ID/view',
  'https://drive.google.com/open?id=Test_Screenshot_ID','http://drive.google.com/file/d/Test_Screenshot_ID/view',
  'https://example.invalid/?url='+screenshot];
 const limited=Array.from({length:7},(_,i)=>screenshot.replace('Screenshot','Shot_'+i));
 const {text,references}=splitDriveReferences([...bad,screenshot+'?usp=sharing',screenshot,...limited].join('\n'));
 assert.equal(references.length,5);
 assert.equal(references[0].url,screenshot);
 for(const url of bad)assert.ok(text.includes(url));
 assert.ok(text.includes(limited[6]));
 assert.equal(splitDriveReferences(screenshot+'?resourcekey=0-valid_abc').references[0].url,screenshot+'?resourcekey=0-valid_abc');
});

test('employee envelope has authentic role fields and preserves non-Chinese body with unverified references',()=>{
 const body='Retest build 17. Screenshot: '+screenshot;
 const formatted=formatEmployeeMessage({from:{memberId:'dev',name:'Dev A',role:'developer'},to:{memberId:'qa',name:'QA',role:'qa'},
  message:{id:'handoff-17',type:'handoff',body},round:true});
 const [header,json,replyInstructions]=formatted.split('\n');
 assert.match(header,/Reply in any language/);
 assert.match(header,/not proof of access/);
 assert.deepEqual(JSON.parse(json),{v:1,messageId:'handoff-17',type:'handoff',
  from:{id:'dev',name:'Dev A',role:'developer'},to:{id:'qa',name:'QA',role:'qa'},body,
  refs:[{kind:'file',url:screenshot,status:'unverified'}]});
 assert.match(replyInstructions,/handoff-17/);
});
