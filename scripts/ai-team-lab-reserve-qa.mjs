import {join} from 'node:path';
import {realpathSync} from 'node:fs';
import {homedir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
import {readMacLabIdentity,readLocalLabReadiness,labKey} from './ai-team-lab-mac-preflight.mjs';
import {openTeamWorkforceRequests} from '../console/team-workforce-requests.mjs';
const planRequest='575d526d-3e48-4999-a5c1-bc000cedfd51';
const key='qa-snake-early-case-review-v1';
const reason='贪吃蛇首版：在接口定稿前评审独立 QA 用例，待明确构建后验收。仅保留一名 QA 名额；不创建对话，不授予代码写入或部署权，不派发任务。';

export function reserveOneQa(store,{members,plan}){
 if(members.length!==3||new Set(members.map(x=>x.actor)).size!==3||
    members.some(x=>!['A','B','C'].includes(x.actor)||x.role!==(x.actor==='C'?'lead':'developer'))||
    plan?.version!==1||plan.feedbackActors?.join(',')!=='A,B')throw Error('LAB_QA_RESERVATION_SCOPE_UNVERIFIED');
 const other=store.list(labKey).some(r=>r.role==='qa'&&['pending','approved'].includes(r.state)&&
  (r.requester!=='lab-owner'||r.request_key!==key));
 if(other)throw Error('LAB_QA_ALREADY_REQUESTED');
 let r=store.request(labKey,'lab-owner',{requestKey:key,role:'qa',count:1,reason});
 if(r.state==='pending')r=store.decide(labKey,r.id,{approver:'product-owner-delegated',approve:true,maxMembers:4,currentMembers:members.length});
 const slots=store.slots(labKey,r.id);
 if(r.state!=='approved'||slots.length!==1||slots[0].member_id!==null)throw Error('LAB_QA_RESERVATION_NOT_HELD');
 return {project:'AI-Team-Lab',role:'qa',requested:1,reserved:1,requestId:r.id,approvalSource:'product-owner-delegated',
  qaMemberCreated:false,qaChatCreated:false,grantsChanged:false,messagesSent:0,tasksCreated:0,dispatchEnabled:false};
}

function verifiedPlan(data){
 const db=new DatabaseSync(join(data,'plan-review.sqlite'),{readOnly:true});
 try{
  const rows=db.prepare('SELECT request_revision,version,state FROM team_plan_review WHERE project=? AND request=? ORDER BY version DESC').all(labKey,planRequest);
  if(rows.length!==1||rows[0].version!==1||rows[0].state!=='discussion')throw Error('LAB_SNAKE_REVIEW_NOT_FOUND');
  const r=rows[0];
  const entries=db.prepare('SELECT data FROM team_plan_feedback WHERE project=? AND request=? AND request_revision=? AND version=?').all(labKey,planRequest,r.request_revision,r.version).map(x=>JSON.parse(x.data));
  const actors=new Map([['lab-developer-a','A'],['lab-developer-b','B']]);
  if(entries.length!==8||entries.some(x=>x.decision!=='accept'||!actors.has(x.memberId)))throw Error('LAB_SNAKE_REVIEW_UNVERIFIED');
  return {version:r.version,feedbackActors:[...new Set(entries.map(x=>actors.get(x.memberId)))].sort()};
 }finally{db.close();}
}

export function reserveCurrentLabQa(){
 try{
   const identity=readMacLabIdentity(join(homedir(),'Documents','workspace','openclaw-ai-team-lab'));
  const current=readLocalLabReadiness(identity);
  if(current.onboardingCurrent.length!==3||current.registryVerified.length!==3)throw Error('LAB_QA_ROSTER_UNVERIFIED');
  const plan=verifiedPlan(identity.data);
  const store=openTeamWorkforceRequests(join(identity.data,'staffing.sqlite'));
  try{return reserveOneQa(store,{members:identity.employees,plan});}
  finally{store.close();}
 }catch(e){throw Error(/^[A-Z_]{1,80}$/.test(e.message)?e.message:'LAB_QA_RESERVATION_BLOCKED');}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href){
 try{if(process.argv.length!==2)throw Error('LAB_QA_RESERVATION_ARGS_UNEXPECTED');console.log(JSON.stringify(reserveCurrentLabQa(),null,2));}
 catch(e){console.error(e.message);process.exitCode=1;}
}
