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

test('QA handoff renders source links in chat, never loading frames or claiming access',()=>{
 const bubble=node('article');
 renderWorkChatMessageBody(bubble,'Build 17 evidence:\n'+screenshot+'\n'+report,node);
 assert.equal(bubble.children[0].text,'Build 17 evidence:');
 const cards=bubble.children.slice(1);
 assert.deepEqual(cards.map(c=>c.children[1].children[0].text),['Drive 文件','Google 文档']);
 assert.deepEqual(cards.map(c=>c.children.at(-1).href),[screenshot,report]);
 for(const c of cards){
  assert.match(c.children[1].children[1].text,/未核验访问/);
  assert.equal(c.children.at(-1).target,'_blank');
  assert.equal(c.children.at(-1).rel,'noopener noreferrer');
  assert.equal(c.children.some(n=>n.tag==='iframe'),false);
 }
});

test('Drive file and Docs previews require a click; closing removes the external frame',()=>{
 const doc={body:node('body'),createElement(tag){
  const x=node(tag);x.showModal=()=>{x.open=true;};
  x.addEventListener=(e,fn)=>{if(e==='close')x.onclose=fn;};
  x.close=()=>{x.open=false;x.onclose?.();};return x;
 }};
 const make=(tag,text)=>Object.assign(node(tag,text),{ownerDocument:doc});
 const bubble=make('article');
 const file=screenshot+'?resourcekey=0-example';
 renderWorkChatMessageBody(bubble,file+'\n'+report,make);
 for(const [card,url,expected] of [[bubble.children[0],file,screenshot.replace(/\/view$/u,'/preview')+'?resourcekey=0-example'],[bubble.children[1],report,report.replace(/\/edit$/u,'/preview')]]){
  const trigger=card.children.find(child=>child.tag==='button');
  assert.equal(trigger.type,'button');
  assert.equal(doc.body.children.length,0);
  trigger.onclick();
  const modal=doc.body.children[0],frame=modal.children.find(n=>n.tag==='iframe');
  assert.equal(modal.open,true);
  assert.equal(frame.src,expected);
  assert.match(frame.attributes.sandbox,/allow-scripts allow-same-origin/);
  assert.doesNotMatch(frame.attributes.sandbox,/allow-top-navigation/);
  assert.equal(frame.referrerPolicy,'no-referrer');
  assert.equal(card.children.at(-1).href,url);
  modal.close();
  assert.equal(doc.body.children.length,0);
 }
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

test('legacy formal JSON renders Markdown text with preserved newlines and raw audit details',()=>{
 const id='11111111-2222-4333-8444-555555555555',md='## Scope\n\n- First\n- Second';
 const original=JSON.stringify({operationId:id,kind:'proposal',text:md});
 for(const body of [original,'BR-PROPOSAL '+id+' proposal\n\n'+md]){
  const root=node('article');renderWorkChatMessageBody(root,body,node,{format:'markdown'});
  assert.equal(root.children[0].children[0].tag,'h4');
  assert(root.children[0].children.some(n=>n.tag==='ul'));
  assert.equal(root.children.at(-1).tag,'details');assert.equal(root.children.at(-1).children.at(-1).children[0].text,body);
 }
 const unrelated=node('article');renderWorkChatMessageBody(unrelated,JSON.stringify({text:'## arbitrary'}),node,{format:'markdown'});
 assert(!unrelated.children.some(n=>n.tag==='details'));
});
