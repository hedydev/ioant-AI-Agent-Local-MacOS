import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEmployeeStatusBadge,employeeAvailability} from '../console/web/team-chat-availability.js';

test('employee card and roster can render the same status and tone values',()=>{
 const doc={createElement:tag=>({tag,dataset:{}})};
 for(const [state,text,tone] of [['idle','空闲','success'],['working','忙碌','warning'],['unbound','未绑定','warning'],['handoff_pending','待交接','warning']]){
  const member={id:'employee',state},badge=createEmployeeStatusBadge({},member,doc);
  assert.equal(badge.className,'employee-status-badge');
  assert.equal(badge.textContent,text);
  assert.equal(badge.dataset.tone,tone);
 }
 const board={responseLanes:[{member:'employee',state:'uncertain'}]};
 assert.equal(employeeAvailability(board,{id:'employee',state:'idle'}).busy,true);
 assert.equal(createEmployeeStatusBadge(board,{id:'employee',state:'idle'},doc).textContent,'等待核对');
});
