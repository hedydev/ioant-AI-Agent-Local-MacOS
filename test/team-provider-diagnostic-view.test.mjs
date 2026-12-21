import test from 'node:test';
import assert from 'node:assert/strict';
import {teamProviderDiagnosticView} from '../console/team-provider-diagnostic-view.mjs';
import {providerDiagnosticsText} from '../console/web/team-provider-settings.js';
const checkedAt=1980000000000;
test('safe provider diagnostics forwards bounded fields and readable job phase durations',()=>{
 const d=teamProviderDiagnosticView({schema:1,checkedAt,windowMinutes:15,session:{state:'ready',presentation:'visible',providerAuthorizationReady:true,token:'SECRET'},
  counters:{tracked:2,active:1,uncertain:1},operations:[
   {operation:'conversation_read',at:checkedAt-1,durationMs:6997,status:200,result:'ok',url:'SECRET'},
   {operation:'provider_job',at:checkedAt-150,state:'streaming',phase:'replying',observedMs:1300,sinceLastEventMs:150,
    phases:[{phase:'waiting_sync',durationMs:1200,attachmentName:'SECRET'}],chat:'SECRET'},
   {operation:'raw_dump',at:checkedAt,url:'SECRET'}
  ]});
 assert.equal(d.operations.length,2);
 assert.doesNotMatch(JSON.stringify(d),/SECRET/);
 const v=providerDiagnosticsText(d);
 assert.match(v.summary,/1 个在途任务/);
 assert.match(v.rows[0],/读取会话 · 7.0 秒 · 成功/);
 assert.match(v.rows[1],/等待响应 1.2 秒/);
});
test('unavailable or mismatched telemetry never looks healthy',()=>{
 assert.equal(teamProviderDiagnosticView({schema:1,checkedAt,windowMinutes:60,session:{}}),null);
 assert.match(providerDiagnosticsText(null).summary,/没有可读取/);
 const d=teamProviderDiagnosticView({schema:1,checkedAt,windowMinutes:15,session:{state:'PRIVATE'},operations:[{operation:'conversation_read',at:checkedAt,result:'PRIVATE'}]});
 assert.equal(d.session.state,'unknown');assert.deepEqual(d.operations,[]);
});
