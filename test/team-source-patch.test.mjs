import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createTeamSourcePatch} from '../console/team-source-patch.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
test('patch rejects stale content, ambiguous matches and revoked leases',async()=>{
 let source='const x = 1;\n',allowed=true,writes=0;
 const commit='a'.repeat(40),scope={workspaceId:'w'};
 const patch=createTeamSourcePatch({authorize:async()=>{if(!allowed)throw Error('revoked');return scope;},withWriteLease:async(s,fn)=>fn(),inspectWorkspace:async()=>({verified:true,id:'w',commit}),authorizePath:async()=>true,readFile:async()=>source,compareAndWrite:async(s,p,v)=>{assert.equal(v.expectedDigest,hash(source));source=v.content;writes++;return {verified:true,digest:hash(source)};}});
 const req={scope,path:'src/a.ts',expectedCommit:commit,expectedDigest:hash(source),before:'1',after:'2'};
 await assert.rejects(patch(null,{...req,path:'../a.ts'}),/invalid_patch_request/);
 await assert.rejects(patch(null,{...req,expectedDigest:'0'.repeat(64)}),/patch_source_changed/);
 assert.equal((await patch(null,req)).digest,hash('const x = 2;\n'));
 await assert.rejects(patch(null,req),/patch_source_changed/);
 source='2 + 2';await assert.rejects(patch(null,{...req,expectedDigest:hash(source),before:'2',after:'3'}),/patch_match_not_unique/);
 allowed=false;await assert.rejects(patch(null,req),/revoked/);
 assert.equal(writes,1);
});
