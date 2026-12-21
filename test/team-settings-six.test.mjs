import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openTeamSkillRegistry} from '../console/team-skill-registry.mjs';
import {productSkillSource,productDraftVersion} from '../console/team-product-skill-drafts.mjs';
import {renderSkillMarkdown} from '../console/web/team-skill-reader.js';
import {providerSummary} from '../console/web/team-provider-settings.js';
import {schedulerSummary} from '../console/web/team-execution-settings.js';
import {employeeAvailability} from '../console/web/team-chat-availability.js';

test('settings facts distinguish offline, unconfigured, connected and ready',()=>{
 assert.equal(providerSummary({configured:false}).tone,'warning');
 assert.equal(providerSummary({configured:true}).tone,'danger');
 assert.equal(providerSummary({configured:true,reachable:true,compatible:true}).tone,'warning');
 assert.equal(providerSummary({configured:true,reachable:true,compatible:true,ready:true}).tone,'success');
 assert.equal(schedulerSummary(undefined),'调度状态未提供');
 assert.equal(schedulerSummary({automatic:false}),'自动调度未开启');
});
test('busy indicator is scoped to the selected contact',()=>{
 const dev={id:'A',state:'idle'},board={responseLanes:[{member:'B',state:'running'}]};
 assert.equal(employeeAvailability(board,dev).busy,false);
 assert.equal(employeeAvailability(board,{...dev,state:'working'}).busy,true);
 assert.equal(employeeAvailability(board,{...dev,id:'B'}).busy,true);
 assert.equal(employeeAvailability({responseLanes:[{member:'A',state:'uncertain'}]},dev).label,'等待核对');
});
test('skill documents are project/version scoped and expose the actual enabled revision',()=>{
 const s=openTeamSkillRegistry(':memory:');
 try{
  for(const [projectKey,version,content] of [['alpha','v1','# A'],['alpha','v2','# B'],['beta','v1','# C']])
   s.register({projectKey,id:'demo',version,content});
  s.approve('alpha','demo','v2');
  assert.equal(s.readVersion('alpha','demo','v1').content,'# A');
  assert.equal(s.readVersion('alpha','demo','v1').active,false);
  assert.equal(s.readVersion('alpha','demo','v2').active,true);
  assert.equal(s.readVersion('beta','demo','v1').content,'# C');
  assert.throws(()=>s.readVersion('beta','demo','v2'),/skill_not_found/);
  assert.throws(()=>s.readVersion('alpha','../demo','v1'),/invalid_skill_version/);
 }finally{s.close();}
 assert.equal(productSkillSource({id:'product-balance',version:productDraftVersion,digest:'0'.repeat(64)}),null);
});
test('embedded HTML in the skill markdown stays literal text',()=>{
 const node=tag=>({tag,kids:[],append(e){this.kids.push(e)},replaceChildren(){this.kids=[]}});
 const root=node('div');const literal='<img src=x onerror=alert(1)>';
 renderSkillMarkdown(root,['# Title','- [x](javascript:alert(1))',literal].join('\n'),{createElement:node});
 assert.deepEqual(root.kids.map(x=>x.tag),['h3','ul','p']);
 assert.equal(root.kids[2].textContent,literal);
});
