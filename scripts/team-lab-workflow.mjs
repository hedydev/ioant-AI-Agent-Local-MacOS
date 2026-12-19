import {DatabaseSync} from 'node:sqlite';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createChatDockClient} from '../console/team-chatdock-client.mjs';
import {inspectProviderJob, verifyChatDockMemberships} from '../console/team-chatdock-verification.mjs';

const pause=ms=>new Promise(r=>setTimeout(r,ms));
const check=(yes,code)=>{if(!yes)throw Error(code);};
const scopeNames={C:'lab-lead',A:'lab-developer-a',B:'lab-developer-b'};
const allowed={
 A:new Set(['Math.min(100,Math.max(0,value))','Math.max(0,Math.min(100,value))','value<0?0:value>100?100:value']),
 B:new Set(['Number.isInteger(value)&&value>=0&&value<=100','Number.isInteger(value)&&value<=100&&value>=0','value>=0&&value<=100&&Number.isInteger(value)'])
};
const baseRules='AI-Team-Lab. Work only on this small task. No external actions, tool calls, files, Git or deploy. Never claim execution; a separate runner validates code. If blocked reply BLOCKED with one short reason. Use text only.';
const requests={
 plan:'Plan two independent pure functions for a percentage widget: one clamps an integer to 0..100 and the other tests whether a value is an integer within 0..100. Reply on two lines only: A=CLAMP|B=VALIDATE (put each assignment on its own line, no |).',
 A:'Author one JavaScript expression using input value. Clamp numeric input to 0..100, using Math.min and Math.max or a ternary. Reply with the expression only. No declarations, tests, JSON or Markdown.',
 B:'Author one JavaScript expression using input value. Return true iff value is an integer within 0..100. Use Number.isInteger(value), value>=0 and value<=100, connected by &&. Reply with the expression only. No declarations, JSON or Markdown.',
 review:'Review the two independently submitted expressions and the local results below. If both satisfy the requested separation and all checks passed, reply LEDGER-ACCEPTED only. Otherwise reply BLOCKED only.'
};
function unwrap(raw){
 let v=String(raw??'').trim();
 if(/^<escape>[\s\S]*<\/escape>$/.test(v))v=v.slice(8,-9).trim();
 if(/^```(?:js|javascript|text)?[\s\S]*```$/.test(v))v=v.replace(/^```(?:js|javascript|text)?\s*/,'').slice(0,-3).trim();
 if(/^`[^`]+`$/.test(v))v=v.slice(1,-1);
 return v;
}
export function validateLabExpression(actor,reply){
 const src=unwrap(reply);
 check(src.length<=130&&/^[\w().,<>=?:&; \t]+$/.test(src),'LAB_UNSAFE_EXPRESSION');
 const expr=src.replace(/[ \t]/g,'').replace(/;$/,'');
 check(allowed[actor]?.has(expr),'LAB_EXPRESSION_NOT_ALLOWED');
 return expr;
}
export async function runLabTeamWorkflow({baseUrl,token,accountId,projectId,employees,membersDb,dataDir,
 onProgress=()=>{},beforeJob=async()=>{},fetchImpl,wait=pause}){
 const projectKey='ai-team-lab',client=createChatDockClient({baseUrl,token,fetchImpl,timeoutMs:45000,
  qaWriteScope:{accountId,projectId,conversationIds:employees.map(e=>e.chatId)}});
 const db=new DatabaseSync(membersDb,{readOnly:true});
 const out={passed:false,bindingsVerified:false,stages:[],testsPassed:0,testsTotal:0};
 const publish=()=>onProgress({...out,stages:[...out.stages]});
 try{
  const q=db.prepare('SELECT role,state,session_key,generation FROM team_members WHERE project_key=? AND id=?');
  const lookup=actor=>employees.find(e=>e.actor===actor);
  const proof=actor=>{const e=lookup(actor),row=q.get(projectKey,scopeNames[actor]);
   return e?.memberId===scopeNames[actor]&&e.bound===true&&row?.state==='idle'&&row?.role===e.role&&row?.session_key===e.chatId&&row?.generation===e.generation;
  };
  check(Object.keys(scopeNames).every(proof),'LAB_WORKFLOW_BINDING_CHANGED');
  check((await verifyChatDockMemberships(client,{accountId,projectId,conversationIds:employees.map(e=>e.chatId)})).verified,'LAB_WORKFLOW_SCOPE_UNVERIFIED');
  out.bindingsVerified=true;publish();
  async function job(stage,actor,instruction){
   check(proof(actor),'LAB_WORKFLOW_BINDING_CHANGED');
   const {chatId:conversationId,role}=lookup(actor);
   await beforeJob(actor,conversationId);
   check(proof(actor),'LAB_WORKFLOW_BINDING_CHANGED');
   const requestId='oc-qa-'+randomUUID(),scope={accountId,projectId,conversationId,requestId};
   const result={stage,actor,status:'reserved'};
   out.stages.push(result);publish();
   writeFileSync(join(dataDir,stage+'.request.json'),JSON.stringify(scope)+'\n',{mode:0o600,flag:'wx',flush:true});
   const text=baseRules+' You are '+scopeNames[actor]+', role '+role+'. '+instruction;
   const initial=(await client.postQaMessage({...scope,text})).job;
   const exact=j=>j?.requestId===requestId&&j.accountId===accountId&&j.projectId===projectId&&j.conversationId===conversationId&&
    typeof j.id==='string'&&j.id===initial?.id;
   check(exact(initial),'LAB_WORKFLOW_WRONG_JOB');
   for(let i=0;i<180;i++){
    const j=i===0?initial:(await client.jobByRequest(accountId,requestId)).job;
    check(exact(j),'LAB_WORKFLOW_WRONG_JOB');
    check(!['error','uncertain','stopped'].includes(j.status),'LAB_WORKFLOW_JOB_NOT_COMPLETE');
    if(j.status==='complete'){
     check(inspectProviderJob({job:j},scope).completed&&proof(actor),'LAB_WORKFLOW_COMPLETION_UNVERIFIED');
     result.status='completed';result.reportedModel=j.model?.actualModelSlug==='gpt-instant-fallback'?'instant_fallback':j.model?.actualModelSlug?'reported_other':'not_reported';publish();
     return j.assistantText;
    }
    await wait(650);
   }
   throw Error('LAB_WORKFLOW_TIMEOUT_DO_NOT_RESEND');
  }
  const plan=unwrap(await job('plan','C',requests.plan)).split(/[\r\n|]+/).map(x=>x.replace(/\s/g,'')).sort();
  check(plan.join(',')==='A=CLAMP,B=VALIDATE','LAB_PLAN_NOT_VERIFIED');
  const a=validateLabExpression('A',await job('implement-clamp','A',requests.A));
  const b=validateLabExpression('B',await job('implement-validity','B',requests.B));
  // Only the finite exact positive allowlist above may reach this file.
  const file=join(dataDir,'percent.mjs');
  writeFileSync(file,'export const clamp=value=>('+a+');\nexport const isValid=value=>('+b+');\n',{mode:0o600,flag:'wx'});
  const {clamp,isValid}=await import(pathToFileURL(file).href);
  const tests=[[-3,0],[0,0],[37,37],[100,100],[101,100]].map(([v,e])=>()=>clamp(v)===e)
   .concat([[0,true],[42,true],[100,true],[-1,false],[101,false],[2.5,false],['42',false],[NaN,false]].map(([v,e])=>()=>isValid(v)===e));
  out.testsTotal=tests.length;out.testsPassed=tests.filter(f=>f()).length;publish();
  check(out.testsPassed===out.testsTotal,'LAB_WORKFLOW_LOCAL_TEST_FAILED');
  const review=unwrap(await job('review','C',requests.review+' Clamp: '+a+'; validation: '+b+'; '+out.testsPassed+'/'+out.testsTotal+' local checks passed.'));
  check(review==='LEDGER-ACCEPTED','LAB_WORKFLOW_LEAD_REVIEW_UNVERIFIED');
  out.passed=true;publish();return out;
 }finally{db.close();}
}
