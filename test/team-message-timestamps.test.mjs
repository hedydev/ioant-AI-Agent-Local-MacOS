import {openTeamProductRequests} from '../console/team-product-requests.mjs';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import assert from 'node:assert/strict';

test('record new messages and proposals with durable project-scoped times; older writes work',()=>{
 const dir=mkdtempSync(join(tmpdir(),'openclaw-team-chat-time-'));
 const file=join(dir,'db.sqlite');
 const store=openTeamProductRequests(file);
 try{
  const a=store.create('a','scope A');
  const q=store.askClarification('a',a.id,{expectedRevision:1,body:'Which QA?'});
  const answer=store.answerClarification('a',a.id,{expectedRevision:q.revision,body:'Independent'});
  const proposal=store.propose('a',a.id,{expectedRevision:answer.revision,proposal:'Confirmed'});
  assert.ok(proposal.proposal_at>=a.created_at);
  assert.deepEqual(store.dialogue('b',a.id),[]);
  assert.equal(store.dialogue('a',a.id).length,2);
  assert.ok(store.dialogue('a',a.id).every(m=>m.at>=a.created_at));
  const approved=store.decide('a',a.id,{expectedRevision:proposal.revision,approve:true});
  assert.equal(approved.proposal_at,proposal.proposal_at);
  const legacy=new DatabaseSync(file);
  try{legacy.prepare('INSERT INTO product_request_dialogue VALUES (?,?,?,?,?)').run('b','legacy',2,'question','Original');}
  finally{legacy.close();}
  assert.equal(store.dialogue('b','legacy')[0].at,null);
 }finally{store.close();rmSync(dir,{recursive:true,force:true});}
});
