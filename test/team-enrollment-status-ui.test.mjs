import assert from 'node:assert/strict';
import test from 'node:test';
import {renderOpenEnrollmentIssues} from '../console/web/team-enrollment-status-ui.js';
function node(type,text,css){return {type,text,css,children:[],append(...items){this.children.push(...items);},
 replaceChildren(...items){this.children=items;}};}
test('workspace separately shows ownership, last evidence and next action without offering retry buttons',()=>{
 const container=node('div');
 renderOpenEnrollmentIssues({container,node,members:[
  {id:'lead',name:'Lead C',enrollmentStatus:{open:false}},
  {id:'qa',name:'QA',enrollmentStatus:{open:true,label:'等待会话',reason:'无创建回执',leadOwnerId:'lead',lastVerified:'member',
   nextActor:'lead',nextAction:'核查原记录',operationId:'example'}}
 ]});
 const serialized=JSON.stringify(container);
 for(const expected of ['等待会话','跟进负责人：Lead C','上一已确认步骤：员工已登记','下一步：核查原记录','操作 ID：example'])assert.ok(serialized.includes(expected));
 assert.equal(serialized.includes('"type":"button"'),false);
});


test('paused enrollment can only read the original creation or acknowledgment',async()=>{
 const {checkEmployeeEnrollmentReceipt}=await import('../console/web/team-enrollment-status-ui.js');
 const calls=[],api=async(action,input)=>{calls.push({action,input});return action==='reconcileEmployeeChatCreation'?{state:'not_submitted'}:{ready:true};};
 const m={id:'qa',generation:3};
 assert.deepEqual(await checkEmployeeEnrollmentReceipt({api,member:m,action:{requestId:'original'}}),{state:'not_submitted'});
 assert.deepEqual(await checkEmployeeEnrollmentReceipt({api,member:{...m,enrollmentStatus:{state:'onboarding_unknown'}},action:{requestId:'ignored'}}),{state:'onboarded'});
 assert.deepEqual(calls,[{action:'reconcileEmployeeChatCreation',input:{requestId:'original'}},
  {action:'reconcileEmployeeInitialization',input:{memberId:'qa',generation:3}}]);
});

test('missing original receipt renders read-only checking and no automatic UI retry',async()=>{
 const {enrollmentInitialFeedback,employeeEnrollmentAction,enrollmentReceiptProbes,checkEmployeeEnrollmentReceipt}=await import('../console/web/team-enrollment-status-ui.js');
 const m={id:'employee',generation:2,state:'replacement_pending'},row={memberId:m.id,generation:3,state:'uncertain',requestId:'original',reconciliationReason:'receipt_not_observed',reconciliationCheckedAt:123};
 const board={members:[m],chatCreations:[row],employeeEnrollmentAvailable:true,projectChatBinding:{providerProjectId:'fixture'}};
 assert.deepEqual(enrollmentInitialFeedback(board,m),{state:'receipt_missing',checkedAt:123});
 const action=employeeEnrollmentAction(board,m);assert.deepEqual(action,{label:'核对原回执',requestId:'original'});assert.deepEqual(enrollmentReceiptProbes(board),[]);
 const calls=[];assert.deepEqual(await checkEmployeeEnrollmentReceipt({member:m,action,api:async(...args)=>{calls.push(args);return row;}}),{state:'receipt_missing'});assert.deepEqual(calls,[['reconcileEmployeeChatCreation',{requestId:'original'}]]);
});
