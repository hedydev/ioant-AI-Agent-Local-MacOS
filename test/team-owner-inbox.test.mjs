import test from 'node:test';
import assert from 'node:assert/strict';
import {displayRequestTitle,listOwnerActions,listLeadPlanningNext,renderOwnerInbox} from '../console/web/team-owner-inbox.js';

function node(tag,text,cls){
 return {tag,text,cls,children:[],append(...nodes){this.children.push(...nodes);},replaceChildren(){this.children=[];}};
}
const textOf=n=>[n.text,...n.children.map(textOf)].filter(Boolean).join(' ');
test('distinct similar requests surface the actual pending owner decision, not Lead follow-ups',()=>{
 const board={
  productRequests:[
   {id:'old-rehearsal',state:'approved',revision:3,body:'方案会验收。需求：做一个贪吃蛇游戏。不得执行。'},
   {id:'new-demand',state:'proposed',revision:2,body:'做一个贪吃蛇游戏'}
  ],
  leaderEnrollmentInbox:[{role:'qa'}],
  taskPlanReviews:[{state:'discussion',assignmentReview:[{role:'lead',state:'awaiting_feedback'}]}]
 };
 const list=listOwnerActions(board,v=>v);
 assert.deepEqual(list.map(x=>[x.row.id,x.badge]),[['new-demand','方案待审批']]);
 const panel=node('div');let opened;
 renderOwnerInbox(panel,list,{node,open:item=>{opened=item.row.id;}});
 assert.match(textOf(panel),/待我处理 1.*方案待审批.*贪吃蛇游戏.*审阅方案/);
 assert.equal(opened,undefined);
 panel.children[1].children[1].onclick();
 assert.equal(opened,'new-demand');
 const empty=listOwnerActions({...board,productRequests:board.productRequests.slice(0,1)},v=>v);
 renderOwnerInbox(panel,empty,{node,open:()=>assert.fail('Unexpected approval')});
 assert.match(textOf(panel),/待我处理 0.*没有需要你处理的事项/);
});
test('after approval the exact request gets a next step without inheriting a prior rehearsal room',()=>{
 const board={leadPlanDraftEnabled:true,productRequests:[
  {id:'rehearsal',state:'approved',revision:3,body:'Snake'},
  {id:'real',state:'approved',revision:3,body:'Snake'}
 ],taskPlanReviews:[{requestId:'rehearsal',requestRevision:3},{requestId:'real',requestRevision:2}]};
 assert.deepEqual(listOwnerActions(board,r=>r),[]);
 assert.deepEqual(listLeadPlanningNext(board).map(x=>[x.row.id,x.row.revision,x.badge]),[['real',3,'已批准 · 可请 Lead 分工']]);
 const unavailable=listLeadPlanningNext({...board,leadPlanDraftEnabled:false});
 assert.equal(unavailable[0].badge,'已批准 · 此控制台未接通分工投递');
 const pending=listLeadPlanningNext({...board,leadPlanDrafts:[{id:'real',revision:3,state:'uncertain'}]});
 assert.equal(pending[0].badge,'送达未确认，只核对不重发');
});
test('only current delivery review, open hiring and enabled clarification count as owner actions',()=>{
 const b={manualLeadReview:true,productRequests:[
  {id:'clarify',state:'clarification_requested',body:'Question'},
  {id:'deliver',state:'approved',revision:3,body:'Product'},
  {id:'draft',state:'submitted',body:'No decision yet'}
 ],staffingRequests:[{id:'h1',state:'pending',role:'developer',count:2},{id:'h2',state:'approved',role:'qa'}],
 productReports:[
  {request_id:'deliver',approved_revision:2,state:'submitted'},
  {request_id:'deliver',approved_revision:3,state:'submitted'}
 ]};
 assert.deepEqual(listOwnerActions(b,id=>id).map(x=>x.badge),['等你补充','招聘待审批','交付待验收']);
 assert.equal(displayRequestTitle('演练数据。需求：实现键盘与触控。'), '实现键盘与触控');
 assert.equal(displayRequestTitle('长'.repeat(200)).length,43);
});
