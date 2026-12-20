import test from 'node:test';
import assert from 'node:assert/strict';
import {renderAutonomousDelivery} from '../console/web/team-delivery-ui.js';
import {projectAutonomousDelivery} from '../console/team-delivery-view.mjs';

const node=tag=>({tag,textContent:'',children:[],append(...v){this.children.push(...v);},replaceChildren(){this.children=[];},setAttribute(k,v){this[k]=v;}});
const query=(n,tag)=>n.tag===tag?n:n.children.map(c=>query(c,tag)).find(Boolean);
test('one authored confirmation and only a verified unexpired loopback link render on the board',t=>{
 const prev=globalThis.document;globalThis.document={createElement:node};t.after(()=>{globalThis.document=prev;});
 const root=node('section'),scope={id:'job',requestRevision:3,version:2,phaseId:'classic',targetId:'snake',baseCommit:'a'.repeat(40)};
 const meta={pipeline:{status:()=>null},projectKey:'lab',policy:{authorized:true,deliveryScope:scope},
  plans:[{requestId:'job',requestRevision:3,version:2,state:'finalized',nodes:[{id:'classic',kind:'phase',title:'经典版'}]}],
  requests:[{id:'job',revision:3,state:'approved',body:'贪吃蛇'}],now:1000};
 let args;renderAutonomousDelivery(root,projectAutonomousDelivery(meta),{approve:v=>{args=v;}});
 assert.equal(root.hidden,false);query(root,'button').onclick();assert.deepEqual(args,{...scope,confirm:true});
 meta.pipeline.status=()=>({...scope,state:'ready',step:'preview',candidate:'b'.repeat(40),url:'http://127.0.0.1:18546/',testsPassed:31,expiresAt:2000});
 renderAutonomousDelivery(root,projectAutonomousDelivery(meta),{now:1000});
 assert.equal(query(root,'a').href,'http://127.0.0.1:18546/');assert.equal(query(root,'button'),undefined);
 renderAutonomousDelivery(root,projectAutonomousDelivery(meta),{now:2100});
 assert.equal(query(root,'a'),undefined);
 const foreign={...projectAutonomousDelivery(meta),url:'https://example.com/'};
 renderAutonomousDelivery(root,foreign,{now:1000});assert.equal(query(root,'a'),undefined);
 meta.policy.deliveryPaused=true;
 renderAutonomousDelivery(root,projectAutonomousDelivery(meta),{now:1000});assert.equal(query(root,'a'),undefined);
 meta.policy.deliveryScope={...scope,version:3};assert.equal(projectAutonomousDelivery(meta),null);
});
