import test from 'node:test';
import assert from 'node:assert/strict';
import {productAttention} from '../console/team-product-attention.mjs';
test('attention separates owner decisions from leader report work',()=>{
 const r={id:'r',revision:3,state:'approved',task_plan:'[{}]'};
 const t={id:'t',productRequestId:'r',approvedRevision:3,state:'completed',evidenceId:'proof'};
 const args={requests:[r,{id:'p',revision:2,state:'proposed'}],reports:[],tasks:[t]};
 assert.equal(productAttention(args).proposals.length,1);
 assert.equal(productAttention(args).reportWork.length,1);
 const report={request_id:'r',approved_revision:3,revision:1,state:'submitted'};
 assert.equal(productAttention({...args,reports:[report]}).acceptance.length,1);
 assert.equal(productAttention({...args,reports:[report]}).reportWork.length,0);
 assert.equal(productAttention({...args,reports:[{...report,state:'revision_requested'}]}).reportWork[0].reportRevision,1);
 assert.equal(productAttention({...args,tasks:[]}).blocked.length,1);
});
