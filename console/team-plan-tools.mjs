const prefix='openclaw_team_plan_';
const string={type:'string'},integer={type:'integer',minimum:1};
const base={id:string,requestRevision:integer};
const version={...base,version:integer};
const stringArray={type:'array',items:string};
const node={type:'object',additionalProperties:false,required:['id','kind','title'],properties:{
 id:string,parentId:{type:['string','null']},kind:{enum:['phase','group','task']},title:string,
 memberId:string,requiredRole:string,requirements:string,acceptance:stringArray,dependsOn:stringArray}};
const tool=(suffix,description,properties,optional=[])=>({name:prefix+suffix,description,inputSchema:{
 type:'object',additionalProperties:false,properties,required:Object.keys(properties).filter(k=>!optional.includes(k))}});
const shared=[
 tool('room_read','Read the current team planning group messages and recorded decision statuses.',base),
 tool('room_post','Post a plain group message as yourself. To record a decision, use the separate feedback tool.',{...version,messageId:string,body:string}),
 tool('read','Read your current plan discussion. Only the lead and currently assigned members may read it.',base),
 tool('feedback','Respond to your proposed task only. This does not assign or start work.',{...version,nodeId:string,
 decision:{enum:['accept','split','blocked','unavailable']},note:string},['note'])
];
const lead=[
 tool('propose','Start or revise a discussion for an owner-approved request. Resubmission requires fresh feedback; no dispatch.',{
  ...base,expectedVersion:{type:'integer',minimum:0},nodes:{type:'array',items:node,minItems:2,maxItems:120}}),
 tool('finalize','Lock a plan after every assignee has accepted the current version. Does not dispatch tasks.',version)
];
export function withTeamPlanTools(baseTools,{plans,identity,transport,members,authorizeProject,observe}){
 const known=[...shared,...lead];
 const handlers={read:'get',feedback:'feedback',propose:'propose',finalize:'finalize',room_read:'roomRead',room_post:'roomPost'};
 return {
  ...baseTools,
  catalog:()=>[...baseTools.catalog(),...shared,...(members.get(identity.projectKey,identity.memberId).role==='lead'?lead:[])],
  async call(name,args,context){
   const def=known.find(t=>t.name===name);
   if(!def)return baseTools.call(name,args,context);
   const principal=await transport.resolvePrincipal(context);
   const actor=principal?await transport.resolveIdentity(principal):null;
   if(actor?.verified!==true||actor.projectKey!==identity.projectKey||actor.memberId!==identity.memberId||
      await authorizeProject(actor.projectKey)!==true)throw Error('plan_access_denied');
   const schema=def.inputSchema;
   if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>!Object.hasOwn(schema.properties,k))||
      schema.required.some(k=>!Object.hasOwn(args,k)))throw Error('invalid_plan_arguments');
   return observe(actor,name,args,()=>plans[handlers[name.slice(prefix.length)]](actor.projectKey,args,actor));
  }
 };
}
