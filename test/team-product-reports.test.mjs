import test from 'node:test';
import assert from 'node:assert/strict';
import {openProductReports} from '../console/team-product-reports.mjs';
test('reports require completed tasks and unchanged evidence for acceptance',()=>{
 const reports=openProductReports(':memory:');
 const r={project:'alpha',id:'r',revision:3,state:'approved',task_plan:'[{}]'};
 const t={id:'t',productRequestId:'r',approvedRevision:3,title:'Build',state:'completed',evidenceId:'proof'};
 try{
  assert.throws(()=>reports.submit('alpha',r,[],{summary:'Done'}),/not_verified/);
  assert.throws(()=>reports.submit('beta',r,[t],{summary:'Done'}),/invalid/);
  const report=reports.submit('alpha',r,[t],{summary:'Done'});
  assert.equal(report.state,'submitted');
  assert.throws(()=>reports.decide('alpha',r,[{...t,evidenceId:'changed'}],{expectedRevision:1,approve:true}),/conflict/);
  reports.decide('alpha',r,[t],{expectedRevision:1,approve:false});
  reports.submit('alpha',r,[t],{summary:'More details',expectedRevision:2});
  assert.equal(reports.decide('alpha',r,[t],{expectedRevision:3,approve:true}).state,'accepted');
  assert.deepEqual(reports.list('beta'),[]);
 }finally{reports.close();}
});
