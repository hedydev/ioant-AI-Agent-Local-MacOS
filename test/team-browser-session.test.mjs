import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamSession} from '../console/web/team-session.js';

const old='a'.repeat(64),fresh='b'.repeat(64);
const denied={status:403,ok:false,json:async()=>({reason:'local_session_required'})};
const ok={status:200,ok:true,json:async()=>({ok:true})};
function fixture(next=fresh){
 const sent=[];let refreshes=0;
 const api=createTeamSession({token:old,refreshToken:async()=>{refreshes++;return next},
  fetchImpl:async(url,req)=>{
   const token=req.headers['x-console-token'];
   assert.equal(url,'/api/team/operator');assert.equal(req.mode,'same-origin');assert.equal(req.referrerPolicy,'same-origin');
   sent.push([JSON.parse(req.body).action,token]);return token===fresh?ok:denied;
  }});
 return {api,sent,refreshes:()=>refreshes};
}
test('rotated console sessions recover shared read-only navigation automatically',async()=>{
 const f=fixture();
 assert.deepEqual(await f.api({action:'dashboard'}),{ok:true});
 assert.deepEqual(await f.api({action:'board',projectKey:'fixture'}),{ok:true});
 assert.deepEqual(f.sent,[['dashboard',old],['dashboard',fresh],['board',fresh]]);assert.equal(f.refreshes(),1);
});
test('no mutation is replayed after token refresh, including Lead delivery',async()=>{
 const f=fixture();
 await assert.rejects(f.api({action:'sendOwnerLeadProposal'}),/team_session_renewed_retry_manually/);
 assert.deepEqual(f.sent,[['sendOwnerLeadProposal',old]]);
 assert.deepEqual(await f.api({action:'board'}),{ok:true});
});
test('a same-token origin rejection stays blocked and makes no second request',async()=>{
 const f=fixture(old);
 await assert.rejects(f.api({action:'dashboard'}),/team_browser_origin_required/);
 assert.equal(f.sent.length,1);
});
test('parallel navigation refreshes an invalidated token only once',async()=>{
 const f=fixture();
 await Promise.all([f.api({action:'dashboard'}),f.api({action:'board'})]);
 assert.equal(f.refreshes(),1);
});
