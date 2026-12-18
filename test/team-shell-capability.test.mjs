import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamShellService} from '../console/team-shell-service.mjs';
import {openShellReceipts} from '../integrations/chatgpt-openclaw/shell-receipts.mjs';
test('shell permission revoked while acquiring guard prevents execution',async()=>{
 const root=mkdtempSync(join(tmpdir(),'team-shell-capability-'));
 const receipts=openShellReceipts(join(root,'receipts.sqlite'));
 let allowed=true,executed=0;
 const scope={projectKey:'p',dispatchId:'d',memberId:'m',generation:1,workspaceId:'w'};
 const service=createTeamShellService({receipts,authorize:async()=>({...scope,path:'/tmp'}),authorizeCapability:async(_p,_l,n)=>n!=='shell_submit'||allowed,guard:{withWriteLease:async(_l,fn)=>{allowed=false;return fn();}},resolveEnforcement:async()=>null,runShell:async()=>{executed++;return {ok:true,processGroupAbsent:true};}});
 try{
 await service.submit({}, {scope,id:'job',command:'echo test'});
 let result;
 for(let i=0;i<100;i++){result=await service.result({}, {scope,id:'job'});if(['failed','inconclusive','cancelled','succeeded'].includes(result?.state))break;await new Promise(r=>setTimeout(r,10));}
 assert.equal(executed,0);
 assert.ok(['failed','inconclusive','cancelled'].includes(result?.state));
 }finally{receipts.close();rmSync(root,{recursive:true,force:true});}
});
