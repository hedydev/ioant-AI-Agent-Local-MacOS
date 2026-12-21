import test from 'node:test';
import assert from 'node:assert/strict';
import {officeState} from '../console/web/team-office-state.js';
import {officeLayout} from '../console/web/team-office-scene.js';

const members=[
 {id:'a',name:'Dev A',role:'developer',state:'working',generation:1,task_id:'build'},
 {id:'b',name:'Dev B',role:'developer',state:'idle',generation:2},
 {id:'c',name:'Lead',role:'lead',state:'idle',generation:1},
 {id:'qa',name:'QA',role:'qa',state:'unbound',generation:1},
 {id:'ret',name:'Former',state:'retired',generation:1}
];
const recentMessages=[{id:'m',sender:'c',recipient:'b',project:'office-fixture',ack_at:null}];
const lane={member:'b',generation:2,kind:'message',state:'running',work_key:'msg:m',project:'office-fixture'};
const board={members,tasks:[{id:'build',title:'编辑器',state:'running',memberId:'a'}],recentMessages,responseLanes:[lane],messageDeliveryEnabled:true};

test('only live matching delivery creates a face-to-face pair; work and retired states remain accurate',()=>{
 const o=officeState(board,'office-fixture');
 assert.equal(o.staff.length,4);assert.equal(o.staff[0].title,'编辑器');
 assert.deepEqual(o.pairs.map(p=>[p.from.id,p.to.id]),[['c','b']]);
 assert.equal(o.staff.filter(x=>x.inConversation).length,2);
 assert.equal(o.staff.find(x=>x.id==='qa').label,'未绑定');
});
test('historical, private, stale, and cross-project signals never place a meeting',()=>{
 for(const x of [{...lane,state:'reserved'},{...lane,state:'uncertain'},{...lane,generation:1},{...lane,work_key:'owner-chat:m'},{...lane,project:'other'}]){
  assert.equal(officeState({...board,responseLanes:[x]},'office-fixture').pairs.length,0);
 }
 assert.equal(officeState({...board,recentMessages:[{...recentMessages[0],ack_at:123}]},'office-fixture').pairs.length,0);
});
test('mobile layout grows vertically and has fewer columns',()=>{
 assert.equal(officeLayout(300,8,1).columns,2);
 assert.equal(officeLayout(900,8,1).columns,4);
 assert.ok(officeLayout(300,8,1).height>officeLayout(900,8,1).height);
});
