import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamToolRouter} from '../console/team-tool-router.mjs';
test('router exposes only configured tools and validates identity before execution',async()=>{
 const scope={projectKey:'p',memberId:'m',generation:1,dispatchId:'d',workspaceId:'w'};
 const calls=[];
 const router=createTeamToolRouter({authorize:async(p,s)=>{if(p!=='trusted'||s.projectKey!=='p')throw Error('denied');},list:async(p,a)=>{calls.push(a);return {paths:[]};},workspaceStatus:async()=>({clean:true})});
 assert.deepEqual(router.available(),['source_list','workspace_status']);
 await assert.rejects(router.execute('trusted','source_patch',{scope}),/unavailable/);
 await assert.rejects(router.execute('guest','source_list',{scope}),/denied/);
 await assert.rejects(router.execute('trusted','source_list',{scope:{...scope,projectKey:'other'}}),/denied/);
 await assert.rejects(router.execute('trusted','source_list',{scope:{...scope,generation:0}}),/invalid_team_tool_scope/);
 await assert.rejects(router.execute('trusted','source_list',{scope,authorized:true}),/invalid_team_tool_arguments/);
 assert.equal(calls.length,0);
 assert.deepEqual(await router.execute('trusted','source_list',{scope,expectedCommit:'a'.repeat(40)}),{paths:[]});
 assert.equal(calls.length,1);
 assert.deepEqual(await router.execute('trusted','workspace_status',{scope}),{clean:true});
});
