import {test} from 'node:test';
import assert from 'node:assert/strict';
import {providerHealthRows} from '../console/web/team-service-health-ui.js';
import {employeeBindingStatus} from '../console/web/team-employee-binding-health-ui.js';
test('global service chips separate a reachable BR from exact Provider failure, no invented failed state without data',()=>{
 const list=providerHealthRows({checkedAt:200,primary:{state:'unreachable',reason:'authorization_failed'},nodes:[{id:'m1',label:'m1 pro',state:'account_unverified',reason:'browser_session_error'},{id:'i7',label:'mac i7',state:'verified'}]});
 assert.deepEqual(list.map(x=>[x.name,x.status,x.tone,x.checkedAt]),[['Black Relay','正常','success',200],['默认连接','授权失败','danger',200],['m1 pro','浏览器不可用','danger',200],['mac i7','正常','success',200]]);
 assert.ok(providerHealthRows(null).every(x=>x.tone==='neutral'));
 assert.ok(providerHealthRows({checkedAt:200,nodes:[{label:'m1 pro',state:'unreachable'}]},{stale:true}).every(x=>x.status==='未检查'));
});
test('an authenticated historical ACK does not claim the currently unavailable Chat can send',()=>{
 const view=employeeBindingStatus('onboarded_unverified');
 assert.match(view.label,/已入职/);assert.match(view.label,/暂无法核验/);assert.match(view.detail,/暂不能发送/);
});
