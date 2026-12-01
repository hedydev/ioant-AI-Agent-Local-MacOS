import test from 'node:test';
import assert from 'node:assert/strict';
import {taskMonitorOllama} from '../console/task-monitor-ollama.mjs';
import {createTaskMonitor} from '../console/task-monitor.mjs';
test('ready without a loaded model reports zero residency',async()=>{
 const r=await taskMonitorOllama({residency:async()=>({state:'observed',models:[]})});
 assert.equal(r.state,'ready');assert.equal(r.residentBytes,0);assert.equal(r.modelCount,0);assert.equal(r.modelInferenceInvoked,false);
});
test('loaded model memory aggregates only engine-reported bytes with bounded names',async()=>{
 const r=await taskMonitorOllama({residency:async()=>({state:'observed',models:[{name:'gemma4:26b-a4b',residentBytes:8*1073741824,private:'secret'},{name:'other',residentBytes:1073741824}]})});
 assert.equal(r.state,'loaded');assert.equal(r.residentBytes,9*1073741824);assert.equal(r.modelCount,2);assert.equal(JSON.stringify(r).includes('secret'),false);assert.equal(r.memoryScope,'loaded_models');
});
test('missing or invalid sizes stay unknown rather than displaying a false zero',async()=>{
 for(const size of [null,-1,NaN,Number.MAX_SAFE_INTEGER+1]){
  const r=await taskMonitorOllama({residency:async()=>({state:'observed',models:[{name:'model',residentBytes:size}]})});assert.equal(r.state,'loaded');assert.equal(r.residentBytes,null);
 }
});
test('unreachable engine does not become unloaded or break task snapshots',async()=>{
 for(const residency of [async()=>({state:'unavailable',models:[]}),async()=>{throw Error('private');}]){
  const r=await taskMonitorOllama({residency});assert.equal(r.state,'unavailable');assert.equal(r.residentBytes,null);
 }
 const sample=createTaskMonitor({bindings:()=>({}),grants:()=>({projects:{}}),scheduler:async()=>({repositories:[],native:{state:'observed',reservations:[],active:null}}),health:async()=>({state:'ready'}),ollama:async()=>{throw Error('offline');}});
 const r=await sample();assert.deepEqual(r.tasks,[]);assert.equal(r.transport,'ready');assert.equal(r.ollama.state,'unavailable');
});
