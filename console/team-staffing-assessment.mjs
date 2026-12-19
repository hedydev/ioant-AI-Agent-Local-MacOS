const needs=Object.freeze({lead:1,developer:2,qa:1,devops:1});
const stages=[
 ['interface','Leader 确认接口和文件边界','lead',[]],
 ['logic','开发核心逻辑','developer',['interface']],
 ['ui','开发网页界面和操作','developer',['interface']],
 ['merge','Leader 校对与合并','lead',['logic','ui']],
 ['qa','独立 QA 验收','qa',['merge']],
 ['preview','运维发布到批准的预览环境','devops',['qa']]
];
// Only verified bindings, not model output or role labels, confer readiness.
export function assessDeliveryStaffing(members){
 const unique=new Map();
 for(const m of members??[])if(typeof m.id==='string'&&Object.hasOwn(needs,m.role)&&!unique.has(m.id))unique.set(m.id,m);
 const roster=[...unique.values()];
 const coverage=Object.entries(needs).map(([role,required])=>{
  const inRole=roster.filter(m=>m.role===role);
  const available=inRole.filter(m=>m.bound===true&&m.state==='idle');
  return {role,required,headcount:inRole.length,available:available.length,
   absent:Math.max(0,required-inRole.length),unavailable:Math.max(0,Math.min(required,inRole.length)-available.length),
   candidates:available.slice(0,required).map(m=>({id:m.id,name:m.name}))};
 });
 const used=new Map();
 const workflow=stages.map(([id,title,role,dependsOn])=>{
  const pool=coverage.find(r=>r.role===role).candidates;
  const n=role==='developer'?(used.get(role)??0):0;
  used.set(role,n+1);
  return {id,title,role,dependsOn,candidate:pool[n]??null};
 });
 return {coverage,workflow,staffingReady:coverage.every(r=>!r.absent&&!r.unavailable)};
}

// Product requirements are supplied by a verified Lead review, not the
// demonstration template above. Registered role names are server-owned.
export function validateRoleNeeds(rows,registered){
 if(!Array.isArray(rows)||rows.length>7||!Array.isArray(registered))throw Error('invalid_role_needs');
 const seen=new Set(),allowed=new Set(registered);
 return rows.map(r=>{
  if(!r||Object.keys(r).sort().join(',')!=='count,reason,role'||!allowed.has(r.role)||r.role==='lead'||
   seen.has(r.role)||!Number.isInteger(r.count)||r.count<1||r.count>8||
   typeof r.reason!=='string'||!r.reason.trim()||r.reason.length>320)throw Error('invalid_role_needs');
  seen.add(r.role);return {role:r.role,count:r.count,reason:r.reason.trim()};
 });
}
export function assessDynamicStaffing(needs,members){
 const roster=[...new Map((members??[]).map(m=>[m.id,m])).values()];
 return needs.map(n=>{
  const all=roster.filter(m=>m.role===n.role);
  const available=all.filter(m=>m.bound===true&&m.state==='idle');
  return {...n,headcount:all.length,available:available.length,absent:Math.max(0,n.count-all.length),
   unavailable:Math.max(0,Math.min(n.count,all.length)-available.length),candidates:available.slice(0,n.count).map(m=>({id:m.id,name:m.name}))};
 });
}
export function readDynamicStaffing(raw,roles){
 try{
  const value=JSON.parse(raw);
  if(value?.schema!==1||typeof value.text!=='string')return null;
  return {text:value.text,roles:validateRoleNeeds(value.roles,roles)};
 }catch{return null;}
}
