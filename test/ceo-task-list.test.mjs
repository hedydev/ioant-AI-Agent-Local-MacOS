import test from 'node:test';
import assert from 'node:assert/strict';
import {workbenchVisibleRows,workbenchLiveId,workbenchNextStep} from '../console/web/team-ceo-workbench-ui.js';
const row=(id,status,priority,project='BR',evidence='')=>({id,status,priority,project,title:'任务 '+id,evidence});
const rows=[row('BR-01','已完成','P0'),row('BR-02','研究完成','P0'),row('BR-03','已暂停','P0'),row('BR-04','阻塞','P0'),row('BR-05','待验收','P0'),row('CD-06','待开发','P0','CD'),row('BR-07','协同','P0'),row('BR-08','进行中','P3'),row('BR-09','等待回执','P1'),row('BR-10','待开发','未排序')];
const ids=options=>workbenchVisibleRows(rows,options).map(x=>x.id);
test('default hides completed and paused, active first then priority and actionable state',()=>{
 assert.deepEqual(ids(),['BR-08','CD-06','BR-05','BR-04','BR-07','BR-09','BR-10']);
 assert.deepEqual(ids({liveId:'BR-09'}),['BR-09','BR-08','CD-06','BR-05','BR-04','BR-07','BR-10']);
 assert.equal(ids({liveId:'BR-01'}).includes('BR-01'),false);
 assert.equal(rows[0].id,'BR-01'); // does not mutate source
});
test('filters distinguish done/research/paused, project/search and true execution',()=>{
 assert.deepEqual(ids({filter:'done'}),['BR-01','BR-02']);
 assert.deepEqual(ids({filter:'已暂停'}),['BR-03']);
 assert.deepEqual(ids({filter:'active',liveId:'BR-09'}),['BR-09','BR-08']);
 assert.deepEqual(ids({project:'CD',search:'cd-06'}),['CD-06']);
 assert.deepEqual(ids({filter:'阻塞',project:'CD'}),[]);
 assert.equal(ids({filter:''}).length,10);
});
test('live receipt expires, reported activity alone never counts as execution',()=>{
 assert.equal(workbenchLiveId({state:'working',taskId:'BR-08'},14999),'BR-08');
 assert.equal(workbenchLiveId({state:'working',taskId:'BR-08'},15000),null);
 assert.equal(workbenchLiveId({state:'working',taskId:'BR-08'},-1),null);
 assert.equal(workbenchLiveId({state:'waiting',taskId:'BR-08'},0),null);
 assert.equal(workbenchLiveId({state:'step_succeeded',taskId:'BR-08'},0),null);
 assert.equal(workbenchLiveId(null,0),null);
});
test('next step uses latest explicit note or clear generic status hint, not stale evidence',()=>{
 assert.equal(workbenchNextStep(row('BR-01','待验收','P1','BR','旧记录｜下一步：手机复测。'),null),'手机复测');
 assert.equal(workbenchNextStep(row('BR-01','待验收','P1','BR','下一步：旧记录。｜新报告'),null),'完成剩余验收');
 assert.equal(workbenchNextStep(row('BR-01','已完成','P1'),'BR-01'),'—');
 assert.equal(workbenchNextStep(row('BR-01','进行中','P1'),'BR-01'),'查看当前执行步骤');
});
