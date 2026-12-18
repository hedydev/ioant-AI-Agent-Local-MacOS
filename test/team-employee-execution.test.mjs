import test from 'node:test';
import assert from 'node:assert/strict';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
test('one employee response lane survives uncertainty and replacement',()=>{
 const e=openEmployeeExecution(':memory:');
 const scope={projectKey:'p',memberId:'m',generation:1,kind:'task',workKey:'t'};
 try{
 const a=e.reserve(scope);
 assert.equal(e.reserve(scope).id,a.id);
 assert.throws(()=>e.reserve({...scope,kind:'message',workKey:'msg'}),/busy/);
 e.transition('p',a.id,{generation:1,expectedState:'reserved',state:'running',verified:true});
 e.transition('p',a.id,{generation:1,expectedState:'running',state:'uncertain'});
 assert.throws(()=>e.reserve({...scope,generation:2,kind:'message',workKey:'msg'}),/busy/);
 assert.throws(()=>e.transition('p',a.id,{generation:1,expectedState:'uncertain',state:'settled'}),/denied/);
 e.transition('p',a.id,{generation:1,expectedState:'uncertain',state:'settled',verified:true});
 assert.equal(e.reserve({...scope,generation:2,kind:'message',workKey:'msg'}).state,'reserved');
 }finally{e.close();}
});
