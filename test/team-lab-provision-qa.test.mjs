import assert from 'node:assert/strict';
import test from 'node:test';
import {verifyApprovedQaSlot} from '../scripts/ai-team-lab-provision-qa.mjs';
const id='bb4a9977-e2ff-41fd-a7d3-47f37070e549';
const valid={id,role:'qa',count:1,state:'approved',requester:'lab-owner',request_key:'qa-snake-early-case-review-v1',approved_by:'product-owner-delegated'};
const make=(patch={},slot={slot:0,member_id:null})=>({list:()=>[{...valid,...patch}],slots:()=>[slot]});
test('provisions only the exact one-seat owner approval and its own deterministic holder',()=>{
 assert.equal(verifyApprovedQaSlot(make()).member_id,null);
 assert.equal(verifyApprovedQaSlot(make({}, {slot:0,member_id:'hire-'+id+'-0'})).member_id,'hire-'+id+'-0');
 for(const patch of [{role:'developer'},{count:2},{state:'pending'},{approved_by:'unknown'}])
  assert.throws(()=>verifyApprovedQaSlot(make(patch)),/SLOT_UNVERIFIED/);
 assert.throws(()=>verifyApprovedQaSlot(make({}, {slot:0,member_id:'unrelated'})),/SLOT_UNVERIFIED/);
});
