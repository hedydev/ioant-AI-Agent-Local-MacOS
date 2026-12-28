import {createHash} from 'node:crypto';
export const productDraftVersion='ea256c4adfd3523a50101b61872a299ae403bdd6';
const manifest=Object.freeze({
  "product-balance": "6a851d81b0977fb6889cd71231bdd36b979a4d3075491d9e5e7547b085ced0d9",
  "product-content-config": "7ee810995f2ffbb37ee9323ba68db4d6a977264a817fb49cce9e4e86f74f14d2",
  "product-game-design": "c89b5f53ed801ac6b57a79a0787f501a5d3c43b1efff40780cab3db8e35a5f9f",
  "product-interaction": "ca3f6d29476fdd0403ea14235581cb9aa06ef49614b5f7436175095bb665a9c9",
  "product-level-design": "76b97b66c0693e65062c31a8f40c0a1bca683fa09586c202367e38326adb1b77",
  "product-narrative": "96ac78895ad6f5fcc3b02623d464877e0681bd5431e7750c494fd6af94de960d",
  "product-playtest": "9f8c472ae3816b6e268b93fdb0ade5197d2f1ee2d95c6fb31560fe88b280d81a"
});
export function inspectProductSkillDrafts(registry,projectKey){
 const entries=registry.list(projectKey);
 return Object.entries(manifest).map(([id,digest])=>{
  const row=entries.find(s=>s.id===id&&s.version===productDraftVersion);
  return {id,version:productDraftVersion,status:!row?'missing':row.digest!==digest?'conflict':row.active?'approved':'pending_review'};
 });
}
export async function stageProductSkillDrafts({registry,projectKey,readDraft}){
 if(typeof readDraft!=='function')throw Error('product_draft_source_required');
 const drafts=[];
 for(const [id,digest] of Object.entries(manifest)){
  const content=await readDraft({id,revision:productDraftVersion,path:'skills/'+id+'/SKILL.md'});
  if(typeof content!=='string'||createHash('sha256').update(content).digest('hex')!==digest)throw Error('product_draft_source_mismatch');
  drafts.push({id,content,version:productDraftVersion});
 }
 const saved=registry.registerBatch(projectKey,drafts);
 return {added:saved.added,activatedByImport:0,items:inspectProductSkillDrafts(registry,projectKey)};
}

export function approveClassicProductSkills(registry,projectKey){
 const selected=['product-game-design','product-level-design','product-balance'];
 const approved=registry.approvePinnedDrafts(projectKey,selected.map(id=>({id,version:productDraftVersion,digest:manifest[id]})));
 return {...approved,selected,items:inspectProductSkillDrafts(registry,projectKey)};
}

// Explicit project-only activation uses the vetted immutable bundle, not arbitrary skill versions.
export const productSkillIds=Object.freeze(Object.keys(manifest));
export function approveGameProductSkills(registry,projectKey){
 return registry.approvePinnedDrafts(projectKey,productSkillIds.map(id=>({id,version:productDraftVersion,digest:manifest[id]})));
}
export function gameProductRecruitmentReady(registry,projectKey,profile){
 return profile?.projectKey===projectKey&&profile.role==='product'&&Array.isArray(profile.requestedCapabilities)&&profile.requestedCapabilities.length===0&&
  Array.isArray(profile.skills)&&profile.skills.length===productSkillIds.length&&productSkillIds.every(id=>profile.skills.includes(id))&&
  inspectProductSkillDrafts(registry,projectKey).every(item=>item.status==='approved');
}

export function productSkillSource({id,version,digest}={}){
 return version===productDraftVersion&&Object.hasOwn(manifest,id)&&manifest[id]===digest
  ?{type:'pinned-product-draft',path:'skills/'+id+'/SKILL.md',revision:version}:null;
}
