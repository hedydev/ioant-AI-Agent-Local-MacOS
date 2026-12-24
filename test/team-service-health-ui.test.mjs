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

test('connected node with explicit write reconciliation requirement is danger and office shares it',()=>{
 const rows=providerHealthRows({checkedAt:1,primary:{state:'verified',writeState:'reconciliation_required'},nodes:[{id:'m1',label:'M1',state:'verified',writeState:'reconciliation_required'},{id:'i7',label:'i7',state:'verified',writeState:'eligible'}]});
 assert.equal(rows.find(r=>r.id==='m1').status,'写入待核对');assert.equal(rows.find(r=>r.id==='m1').tone,'danger');assert.equal(rows.find(r=>r.id==='default-provider').tone,'danger');assert.equal(rows.find(r=>r.id==='i7').tone,'success');
});

test('node authorization, expired login and timeout are distinct visible danger states',()=>{
 const rows=providerHealthRows({checkedAt:100,nodes:[{id:'a',label:'M1',state:'unreachable',reason:'authorization_failed'},{id:'b',label:'i7',state:'account_unverified',reason:'login_required'},{id:'c',label:'timeout',state:'unreachable',reason:'connection_timeout'}]});
 assert.deepEqual(rows.slice(2).map(r=>[r.status,r.tone]),[['授权失败','danger'],['需要重新登录','danger'],['连接超时','danger']]);
});

test('unexpected status reason cannot crash or pretend known health',()=>{
 const rows=providerHealthRows({checkedAt:100,nodes:[{id:'a',label:'M1',state:'unreachable',reason:'constructor'},{id:'b',label:'i7',state:'__proto__',reason:'__proto__'}]});
 assert.deepEqual(rows.slice(2).map(r=>[r.status,r.tone]),[['未连接','danger'],['未检查','neutral']]);
});

test('connection failure and known reconciliation fence are simultaneously visible, never healthy',()=>{
 const row=providerHealthRows({checkedAt:100,nodes:[{id:'m1',label:'M1',state:'account_unverified',reason:'cdp_disconnected',writeState:'reconciliation_required'}]}).find(r=>r.id==='m1');
 assert.equal(row.status,'浏览器 CDP 断开 · 写入待核对');assert.equal(row.tone,'danger');
});

test('legacy CDP login and ordinary Bridge connectivity remain separate without claiming account proof',()=>{
 const data={checkedAt:100,primary:{state:'unreachable',reason:'login_required'},nodes:[{id:'m1',label:'M1',state:'unreachable',reason:'login_required'}],ordinaryProfiles:[{id:'ordinary-a',label:'M1 · ab',transport:'chrome_bridge',state:'account_unverified',reason:'bridge_connected_unverified'},{id:'ordinary-b',label:'M1 · Free QA',transport:'chrome_bridge',state:'unknown',reason:'bridge_not_observed'}]};
 const rows=providerHealthRows(data);
 assert.deepEqual(rows.slice(1).map(r=>[r.name,r.status,r.tone]),[['默认 Provider API','需要重新登录','danger'],['M1 · Provider API','需要重新登录','danger'],['M1 · ab · Chrome Bridge','已连接 · 账号待核验','warning'],['M1 · Free QA · Chrome Bridge','尚无精确连接证据','neutral']]);
 assert.ok(providerHealthRows(data,{stale:true}).every(r=>r.tone==='neutral'));
});
