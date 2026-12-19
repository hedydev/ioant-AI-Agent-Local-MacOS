import {setTimeout as wait} from 'node:timers/promises';

const terminal=r=>!!r?.outcome||r?.state==='settled';
export function unwrapMeetingJSON(text){
 if(typeof text!=='string'||Buffer.byteLength(text)>262144)return text;
 const clean=text.trim();
 const wrapped=clean.match(/^<escape>\s*([\s\S]*?)\s*<\/escape>$/)||clean.match(/^\x60\x60\x60(?:json)?\s*\n([\s\S]*?)\n\x60\x60\x60$/);
 if(!wrapped)return clean;
 try{const v=JSON.parse(wrapped[1]);return v&&typeof v==='object'&&!Array.isArray(v)?wrapped[1]:clean;}catch{return clean;}
}
async function poll(job,read,{pause,checks}){
 let response=job;
 for(let i=0;i<checks&&!terminal(response);i++){
  if(i>0)await pause(3500);
  response=await read();
 }
 return response;
}
export async function runSnakePlanMeeting({ids,request,adapter,progress=()=>{},pause=wait,checks=6,reviewsOnly=false}){
 const view={stage:'lead',feedback:[],draft:null};
 const emit=()=>progress({...view,feedback:[...view.feedback]});
 const at={id:request.id,requestRevision:request.revision};
 let room=await adapter.room(at);
 if(!room){
  if(reviewsOnly){view.stop='SAVED_PLAN_REQUIRED';emit();return view;}
  const lead=await adapter.sendLead(at);
  if(!lead.operationId){view.stop='LEAD_UNAVAILABLE';emit();return view;}
  const receipt=await poll(lead,()=>adapter.readLead({...at,operationId:lead.operationId}),{pause,checks});
  if(receipt.outcome!=='draft_created'){view.stop=receipt.outcome??'LEAD_RECEIPT_PENDING';emit();return view;}
  room=await adapter.room(at);
 }
 const assigned=new Set(room?.assignedMemberIds??[]);
 if(!room||room.state!=='discussion'||room.version!==1||!assigned.has(ids.A)||!assigned.has(ids.B)||
  [...assigned].some(id=>![ids.A,ids.B,ids.C].includes(id))){
  view.stop='REVIEW_ASSIGNMENTS_OUTSIDE_SCOPE';emit();return view;
 }
 const round={...at,version:room.version};
 view.draft=await adapter.plan(at);emit();
 for(const actor of ['A','B']){
  view.stage=actor;const memberId=ids[actor];
  const needed=view.draft?.filter(x=>x.kind==='task'&&x.actor===actor).map(x=>x.id)??[];
  if(!needed.length){view.stop='REVIEW_ASSIGNMENTS_OUTSIDE_SCOPE';emit();return view;}
  const complete=notes=>notes.length===needed.length&&needed.every(id=>notes.some(x=>x.nodeId===id));
  let notes=room.feedback.filter(x=>x.memberId===memberId);
  if(notes.length&&!complete(notes)){view.stop='PARTIAL_FEEDBACK_REQUIRES_REVIEW';emit();return view;}
  if(!notes.length){
   const args={...round,memberId};const inv=await adapter.sendReview(args);
   if(!inv.invitationId){view.stop='REVIEWER_UNAVAILABLE';emit();return view;}
   const receipt=await poll(inv,()=>adapter.readReview({...args,invitationId:inv.invitationId}),{pause,checks});
   room=await adapter.room(at);
   notes=room?.feedback.filter(x=>x.memberId===memberId)??[];
   if(!complete(notes)){view.stop=receipt.outcome==='imported'?'PARTIAL_FEEDBACK_REQUIRES_REVIEW':receipt.outcome??'REVIEW_RECEIPT_PENDING';emit();return view;}
  }
  view.feedback.push({actor,decisions:notes.map(x=>({nodeId:x.nodeId,decision:x.decision}))});emit();
 }
 view.stage='reviewed';emit();return view;
}
