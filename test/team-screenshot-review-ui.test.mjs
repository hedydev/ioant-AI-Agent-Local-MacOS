import test from 'node:test';
import assert from 'node:assert/strict';
import {renderScreenshotReviewCards,screenshotReviewCards} from '../console/web/team-screenshot-review-ui.js';
const project='p-a';
const fixture={projectKey:project,artifactId:'artifact',reviewId:'review',digest:'b'.repeat(64),state:'pending',
 memberId:'qa',generation:1,recipientId:'dev',recipientGeneration:2,name:'qa.png',size:100,taskId:'task',
 taskRevision:3,branch:'qa/one',commit:'a'.repeat(40),sha256:'c'.repeat(64)};
const qa={id:'qa',name:'测试',generation:1},dev={id:'dev',name:'开发',generation:2};
const board={members:[qa,dev],employeeScreenshotReviews:[fixture]};
function ui(){
 const nodes=[];
 const doc={querySelector(){return nodes.find(x=>x.tag==='dialog'&&x.open)},body:{append(){}}};
 const node=(tag,label,cls)=>{const handlers={};const e={tag,cls,label,children:[],ownerDocument:doc,
  setAttribute(){},append(...children){e.children.push(...children)},addEventListener(k,f){handlers[k]=f;},
  showModal(){e.open=true;},close(){e.open=false;handlers.close?.();},remove(){}};nodes.push(e);return e;};
 return {root:node('main'),node,nodes};
}
test('only exact project, contact and both live binding generations show a screenshot review',()=>{
 assert.equal(screenshotReviewCards(board,project,qa).length,1);
 assert.equal(screenshotReviewCards(board,project,dev).length,1);
 assert.deepEqual(screenshotReviewCards(board,'p-b',qa),[]);
 assert.deepEqual(screenshotReviewCards(board,project,{...qa,generation:2}),[]);
 assert.deepEqual(screenshotReviewCards({...board,members:[qa,{...dev,state:'retired'}]},project,qa),[]);
});
test('reading the card does not mutate; explicit click submits only the exact decision key',async()=>{
 const h=ui(),calls=[];let refreshed=0;
 const opts={project,node:h.node,isCurrent:()=>true,api:async(...args)=>{calls.push(args);return {...fixture,state:'approved'};},refresh:async()=>{refreshed++;}};
 renderScreenshotReviewCards(h.root,board,qa,opts);
 h.nodes.find(x=>x.label==='查看截图审批').onclick();
 assert.equal(calls.length,0);assert.ok(h.nodes.some(x=>x.label?.includes(fixture.commit)));
 const b=h.nodes.find(x=>x.label==='授权转发');
 await b.onclick();await b.onclick();
 assert.deepEqual(calls,[['decideScreenshotReview',{artifactId:'artifact',reviewId:'review',expectedDigest:fixture.digest,decision:'approve'}]]);
 assert.equal(refreshed,1);
});
test('leaving the conversation after opening a review disables the mutation',async()=>{
 const h=ui(),calls=[];let current=true;
 renderScreenshotReviewCards(h.root,board,qa,{project,node:h.node,isCurrent:()=>current,api:async(...args)=>calls.push(args),refresh:async()=>{}});
 h.nodes.find(x=>x.label==='查看截图审批').onclick();current=false;
 await h.nodes.find(x=>x.label==='授权转发').onclick();
 assert.deepEqual(calls,[]);
});
