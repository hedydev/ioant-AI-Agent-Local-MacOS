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
