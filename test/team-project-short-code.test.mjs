import {test} from 'node:test';
import assert from 'node:assert/strict';
import {suggestProjectShortCode,validProjectShortCode} from '../console/web/team-project-code.js';
import {openTeamChatRegistry} from '../console/team-chat-registry.mjs';
import {validateProjectSetupInput} from '../console/team-project-setup.mjs';

test('camel-cased name defaults to initials, with collision suffixes and explicit boundaries',()=>{
 assert.equal(suggestProjectShortCode('MineWorld'),'MW');
 assert.equal(suggestProjectShortCode('MineWorld',['MW','MW2']),'MW3');
 assert.ok(validProjectShortCode(suggestProjectShortCode('灰烬誓约')));
 for(const invalid of ['A','a1','9ABC','AB-1','ABCDEFGHI','LAB'])assert.equal(validProjectShortCode(invalid),false);
 const input={projectKey:'mine-world',label:'MineWorld',checkoutMode:'create',chatMode:'none',shortCode:'MW'};
 assert.equal(validateProjectSetupInput(input).shortCode,'MW');
 assert.throws(()=>validateProjectSetupInput({...input,shortCode:'MWLONGTRACK'}),/invalid_project_short_code/);
 assert.throws(()=>validateProjectSetupInput({...input,label:'A'.repeat(81)}),/invalid_new_team_project/);
});
test('short code persists, is unique, and does not permit reuse of the same ChatGPT Project',()=>{
 const store=openTeamChatRegistry(':memory:');
 try{
  const first={projectKey:'mine-world',label:'MineWorld',repository:null,checkoutId:'mine-world',parentProjectKey:null,providerProjectId:null,shortCode:'MW'};
  assert.equal(store.createUserProject(first).shortCode,'MW');
  assert.equal(store.userProject('mine-world').providerProjectId,null);
  assert.deepEqual(store.shortCodes(),['MW']);
  assert.equal(store.shortCodeTaken('mw'),true);
  const old={...first,projectKey:'another-world',checkoutId:'another-world',label:'AnotherWorld'};
  assert.throws(()=>store.createUserProject(old),/team_project_short_code_conflict/);
  assert.equal(store.userProject('another-world'),null);
  const alternate=store.createUserProject({...old,shortCode:'AW'});
  assert.equal(alternate.shortCode,'AW');
  const id='g-p-'+'a'.repeat(32),chat='6b260fb6-0620-43ec-874e-37112b7503e9';
  store.linkUserProjectChat('mine-world',{id,name:'AL MineWorld'});
  assert.throws(()=>store.linkUserProjectChat('another-world',{id,name:'AL MineWorld'}),/team_chat_project_already_registered/);
  const bound=store.registerChat({projectKey:'mine-world',memberId:'dev-1',memberLabel:'developer',generation:1,
   url:'https://chatgpt.com/g/'+id+'-mine-world/c/'+chat,createdAt:Date.UTC(2026,11,21)});
  assert.equal(bound.desired_title,'MW.developer.12/21.001');
 }finally{store.close();}
});
