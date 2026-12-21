import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gitResourceRows,chatResourceRows} from '../console/web/team-resource-picker.js';
import {projectKeyFor} from '../console/web/team-project-setup-ui.js';

test('only authorized checkout rows drive local and remote tabs and preserve full paths',()=>{
 const rows=gitResourceRows([
  {checkoutId:'local',workingDirectory:'/Users/qa/work/local',branch:'main'},
  {checkoutId:'remote',workingDirectory:'/Users/qa/work/subfolder/remote',branch:'feature/ui',hasRemote:true,repository:'qa/game'},
  {checkoutId:'another',hasRemote:true}
 ]);
 assert.deepEqual(rows.map(x=>x.group),['local','remote','remote']);
 assert.deepEqual(rows[1].lines,['/Users/qa/work/subfolder/remote','分支：feature/ui','远端：qa/game']);
 assert.match(rows[2].lines[0],/未返回/);
});
test('ChatGPT Project shows real returned ID and generated slug is valid for Chinese names',()=>{
 assert.deepEqual(chatResourceRows([{id:'project-id',name:'独立项目'}]),[{id:'project-id',title:'独立项目',resourceType:'chatgpt-project',lines:['project-id']}]);
 assert.match(projectKeyFor('灰烬誓约'),/^[a-z][a-z0-9-]{1,63}$/);
 assert.equal(projectKeyFor('Cinder Vow'),'cinder-vow');
});
