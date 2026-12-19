import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlanRoomView} from '../console/web/team-plan-room-ui.js';
const element=tag=>({tag,children:[],textContent:'',value:'',scrollTop:0,scrollHeight:0,clientHeight:0,
 attributes:{},append(...kids){this.children.push(...kids);},replaceChildren(){this.children=[];},setAttribute(k,v){this.attributes[k]=v;}});
const allText=e=>[e.textContent,...e.children.flatMap(allText)].join('\n');
test('owner work IM shows participant discussion and sends to the exact visible version',async t=>{
 const ids=['planRoomContacts','planRoomThread','workDirectThread','planRoomTimeline','planRoomForm','planRoomDraft','planRoomSend',
  'planRoomStatus','planRoomTitle','planRoomMembers','planRoomInvitations'];
 const nodes=Object.fromEntries(ids.map(id=>[id,element('div')]));
 const previous=globalThis.document;
 globalThis.document={createElement:element,getElementById:id=>nodes[id]};
 let state='discussion',post,visible=true;
 const group={requestId:'snake',requestRevision:3,version:2,title:'贪吃蛇'};
 const api=async(action,args)=>{
  if(action==='listPlanRooms')return [group];
  if(action==='readPlanRoom')return {...group,state,participants:[{id:'a',name:'Dev A',role:'developer'},{id:'c',name:'Lead C',role:'lead'}],
   invitationsEnabled:true,invitations:[],assignedMemberIds:['a','c'],
   assignmentReview:[{name:'Dev A',title:'规则模块',state:'accepted'},{name:'Lead C',title:'架构设计',state:'awaiting_feedback'}],
   messages:[{sender:{id:'a',name:'Dev A',role:'developer'},body:'我来做规则 https://drive.google.com/file/d/Test_Screenshot_ID/view',at:3}],feedback:[{
    memberId:'a',nodeId:'logic',title:'规则模块',decision:'accept',updatedAt:4}]};
  if(action==='postPlanRoom'){post=args;return {messageId:args.messageId};}
  throw Error('unexpected action');
 };
 const ui=createPlanRoomView({api,active:()=>visible,getBoard:()=>({members:[{id:'a',name:'Dev A'}]}),
  directEnabled:()=>false,roleLabel:()=> '开发'});
 t.after(()=>{ui.reset();if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
 await ui.tick();
 assert.equal(nodes.workDirectThread.hidden,true);
 assert.equal(nodes.planRoomThread.hidden,false);
 assert.match(nodes.planRoomMembers.textContent,/Dev A/);
 assert.match(allText(nodes.planRoomTimeline),/我来做规则/);
 assert.match(allText(nodes.planRoomTimeline),/分工反馈 · 1 项[\s\S]*规则模块：已接受/);
 assert.match(allText(nodes.planRoomTimeline),/Drive 文件[\s\S]*未核验访问/);
 assert.match(allText(nodes.planRoomInvitations),/分工确认 · 1\/2[\s\S]*Lead C · 架构设计：待确认分工/);
 assert.match(allText(nodes.planRoomInvitations),/请 Lead 确认自己的分工/);
 nodes.planRoomDraft.value='确认接口再动工';
 await nodes.planRoomForm.onsubmit({preventDefault(){}});
 assert.equal(post.id,'snake');assert.equal(post.requestRevision,3);assert.equal(post.version,2);assert.equal(post.body,'确认接口再动工');
 assert.equal(nodes.planRoomDraft.value,'');
 state='finalized';await ui.tick();
 assert.equal(nodes.planRoomForm.hidden,true);assert.equal(nodes.planRoomSend.disabled,true);
 visible=false;
});
