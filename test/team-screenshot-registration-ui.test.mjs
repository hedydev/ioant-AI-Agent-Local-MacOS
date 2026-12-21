import test from 'node:test';
import assert from 'node:assert/strict';
import {choicesForScreenshotEvidence} from '../console/web/team-screenshot-registration-ui.js';
test('only the scoped contact and an eligible task sender have evidence choices',()=>{
 const b={screenshotEvidenceRegistrationEnabled:true,members:[{id:'qa',name:'QA'},{id:'dev',name:'Dev'},{id:'lead',name:'Lead'}],
  tasks:[{id:'task',memberId:'qa',revision:2,state:'review',title:'QA issue'},{id:'done',memberId:'qa',revision:4,state:'completed'}],
  recentMessages:[{id:'message',sender:'qa',recipient:'dev'},{id:'reverse',sender:'dev',recipient:'qa'}]};
 assert.deepEqual(choicesForScreenshotEvidence(b,{id:'lead'}),[]);
 assert.deepEqual(choicesForScreenshotEvidence({...b,screenshotEvidenceRegistrationEnabled:false},{id:'dev'}),[]);
 assert.deepEqual(choicesForScreenshotEvidence(b,{id:'dev'}).map(x=>[x.messageId,x.taskId,x.taskRevision]),[['message','task',2]]);
});
