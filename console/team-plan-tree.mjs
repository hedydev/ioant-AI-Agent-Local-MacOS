// A hierarchy describes ownership; dependencies describe execution order.
const keyPattern=/^[a-zA-Z0-9_-]{1,128}$/;
export const planKey=value=>typeof value==='string'&&keyPattern.test(value);
const bounded=(value,max)=>typeof value==='string'&&!!value.trim()&&value.length<=max;
const fields=['id','parentId','kind','title','memberId','requiredRole','requirements','acceptance','dependsOn'];

export function validateTeamPlan(input){
 if(!Array.isArray(input)||input.length<2||input.length>120)throw Error('invalid_plan_nodes');
 const nodes=input.map(node=>{
  if(!node||typeof node!=='object'||Array.isArray(node)||Object.keys(node).some(k=>!fields.includes(k))||
     !planKey(node.id)||!bounded(node.title,300)||!['phase','group','task'].includes(node.kind))throw Error('invalid_plan_node');
  const {id,title,kind,parentId=null}=node;
  if(kind==='phase'?parentId!==null:!planKey(parentId))throw Error('invalid_plan_parent');
  if(kind!=='task'){
   if(Object.keys(node).some(k=>!['id','parentId','kind','title'].includes(k)))throw Error('plan_container_not_executable');
   return {id,title:title.trim(),kind,parentId};
  }
  const {memberId,requiredRole,requirements,acceptance,dependsOn=[]}=node;
  if(!planKey(memberId)||!planKey(requiredRole)||!bounded(requirements,4000)||
     !Array.isArray(acceptance)||!acceptance.length||acceptance.length>12||acceptance.some(a=>!bounded(a,600))||
     !Array.isArray(dependsOn)||dependsOn.length>30||dependsOn.some(d=>!planKey(d))||new Set(dependsOn).size!==dependsOn.length)
   throw Error('invalid_plan_task');
  return {id,title:title.trim(),kind,parentId,memberId,requiredRole,requirements:requirements.trim(),acceptance:acceptance.map(a=>a.trim()),dependsOn:[...dependsOn]};
 });
 if(Buffer.byteLength(JSON.stringify(nodes))>262144)throw Error('plan_too_large');
 const indexed=new Map(nodes.map(n=>[n.id,n]));
 if(indexed.size!==nodes.length)throw Error('duplicate_plan_node');
 const parents=new Set();
 const leaves=nodes.filter(n=>n.kind==='task');
 for(const n of nodes){
  const chain=new Set([n.id]);
  for(let p=n.parentId;p!==null;){
   const parent=indexed.get(p);
   if(!parent||parent.kind==='task')throw Error('invalid_plan_parent');
   if(chain.has(p))throw Error('plan_parent_cycle');
   chain.add(p);parents.add(p);p=parent.parentId;
  }
 }
 if(nodes.some(n=>n.kind!=='task'&&!parents.has(n.id)))throw Error('empty_plan_container');
 const visiting=new Set(),visited=new Set();
 function visit(n){
  if(visiting.has(n.id))throw Error('plan_dependency_cycle');
  if(visited.has(n.id))return;
  visiting.add(n.id);
  for(const dep of n.dependsOn){
   const target=indexed.get(dep);
   if(target?.kind!=='task')throw Error('invalid_plan_dependency');
   visit(target);
  }
  visiting.delete(n.id);visited.add(n.id);
 }
 for(const leaf of leaves)visit(leaf);
 return nodes;
}
