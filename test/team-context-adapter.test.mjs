import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamContextAdapter} from '../console/team-context-adapter.mjs';
test('role skills are carried in canonical dispatch context',async()=>{
 const scope={projectKey:'p',taskId:'t',memberId:'m',generation:1,dispatchId:'d'};
 const task={projectKey:'p',id:'t',revision:2,title:'Task',requirements:'Work',acceptance:['Done']};
 const member={project_key:'p',id:'m',generation:1,task_id:'t',role:'developer'};
 const workspace={projectKey:'p',dispatchId:'d',verified:true,id:'w',branch:'task',commit:'a'.repeat(40)};
 const adapter=createTeamContextAdapter({resolveContextInputs:async()=>({workspace})});
 const stores={tasks:{get:()=>task},members:{get:()=>member}};
 const org={projectType:'development',roleProfile:{projectKey:'p',role:'developer',revision:1,responsibilities:'Develop',skills:['coding'],requestedCapabilities:[]},roleSkills:[{id:'coding',version:'1',digest:'b'.repeat(64),content:'Write tests'}]};
 const result=await adapter(scope,{},stores,org);
 assert.equal(result.data.roleSkills[0].content,'Write tests');
 await assert.rejects(adapter(scope,{},stores,{...org,roleSkills:[]}),/context_skills_mismatch/);
});
