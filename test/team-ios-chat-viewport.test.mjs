import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code=fs.readFileSync(new URL('../console/web/team-autonomous.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../console/web/team-console-density.css',import.meta.url),'utf8');
const start=code.indexOf('function syncChatViewport(){'),end=code.indexOf('window.visualViewport?.addEventListener',start);
const viewportSource=code.slice(start,end);
test('mobile focus, not only the difference of heights, accounts for iOS keyboard and safe area',()=>{
 const cssVars=new Map(),body={dataset:{consoleView:'work-chat'},style:{setProperty:(k,v)=>cssVars.set(k,v),removeProperty:k=>cssVars.delete(k)}};
 const context={document:{body,activeElement:{matches:()=>true}},window:{innerHeight:490,visualViewport:{height:490,offsetTop:45,scale:1}},matchMedia:()=>({matches:true})};
 vm.createContext(context);vm.runInContext(viewportSource+'\nsyncChatViewport()',context);
 assert.equal(body.dataset.chatKeyboard,'true');assert.equal(cssVars.get('--team-visible-height'),'490px');assert.equal(cssVars.get('--team-visible-top'),'45px');
 assert.match(css,/data-chat-keyboard=true\][^\n]*position:fixed/);assert.match(css,/padding-top:calc\(5px \+ var\(--team-safe-top\)\)/);
 context.document.activeElement={matches:()=>false};context.window.visualViewport.height=900;context.window.visualViewport.offsetTop=0;vm.runInContext('syncChatViewport()',context);assert.equal(body.dataset.chatKeyboard,'false');
 context.document.body.dataset.consoleView='dashboard';vm.runInContext('syncChatViewport()',context);assert.equal(cssVars.size,0);assert.equal(body.dataset.chatKeyboard,undefined);
});
test('message viewport shrink follows the tail only when pinned, retains manual reading position otherwise',()=>{
 const helper=code.slice(code.indexOf('const chatViewportPins='),code.indexOf('const setMobileChatThread='));
 let notify,listener,top=1400,clientHeight=600;const scroller={get clientHeight(){return clientHeight},get scrollTop(){return top},set scrollTop(v){top=Math.max(0,Math.min(v,2000-clientHeight))},scrollHeight:2000,addEventListener(_event,cb){listener=cb}};
 class ResizeObserver{constructor(cb){notify=cb}observe(){}}
 const context={window:{ResizeObserver},ResizeObserver,scroller};vm.createContext(context);vm.runInContext(helper+'\ntrackChatViewport(scroller)',context);
 clientHeight=300;listener();notify();assert.equal(scroller.scrollTop,1700);
 scroller.scrollTop=500;listener();clientHeight=600;notify();assert.equal(scroller.scrollTop,500);
});
test('visible chat rechecks an expired exact binding even on background refresh, without granting send',()=>{
 assert.match(code,/if\(direct&&!live&&workChatVisible\(\)&&!bindingHealthReads\.has\(boardProject\)\)void updateEmployeeBindingHealth\(board\)/);
 assert.match(code,/if\(memberLiveBinding\(member\)\?\.state!=='verified'\)\{refreshFormalChat\(\);return;\}/);
});
