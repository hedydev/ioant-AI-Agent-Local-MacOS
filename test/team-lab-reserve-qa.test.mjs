import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,symlinkSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openTeamWorkforceRequests} from '../console/team-workforce-requests.mjs';
import {reserveOneQa} from '../scripts/ai-team-lab-reserve-qa.mjs';
const members=[{actor:'A',role:'developer'},{actor:'B',role:'developer'},{actor:'C',role:'lead'}];
const plan={version:1,feedbackActors:['A','B']};
test('the owner-approved single QA seat is idempotent and does not create a member',()=>{
 const s=openTeamWorkforceRequests(':memory:');
 try{
  const x=reserveOneQa(s,{members,plan}),y=reserveOneQa(s,{members,plan});
  assert.equal(x.requestId,y.requestId);assert.equal(x.reserved,1);assert.equal(x.qaMemberCreated,false);
  assert.equal(x.qaChatCreated,false);assert.equal(s.reserved('ai-team-lab'),1);
 }finally{s.close();}
});
test('requires reviewed scope and does not duplicate other pending QA requests',()=>{
 const s=openTeamWorkforceRequests(':memory:');
 try{
  assert.throws(()=>reserveOneQa(s,{members,plan:{version:1,feedbackActors:['A']}}),/SCOPE_UNVERIFIED/);
  s.request('ai-team-lab','another-owner',{requestKey:'other',role:'qa',count:1,reason:'Existing request'});
  assert.throws(()=>reserveOneQa(s,{members,plan}),/ALREADY_REQUESTED/);
 }finally{s.close();}
});

test('launching through a macOS-style symlink still executes the guarded CLI',()=>{
 const root=mkdtempSync(join(tmpdir(),'lab-qa-cli-'));
 try{
  const file=join(root,'entry.mjs');
  symlinkSync(fileURLToPath(new URL('../scripts/ai-team-lab-reserve-qa.mjs',import.meta.url)),file);
  const r=spawnSync(process.execPath,[file],{env:{...process.env,HOME:root},encoding:'utf8'});
  assert.equal(r.status,1);
  assert.match(r.stderr,/LAB_/);
 }finally{rmSync(root,{recursive:true,force:true});}
});
