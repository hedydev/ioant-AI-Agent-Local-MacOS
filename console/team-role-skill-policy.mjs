/** Update only a role's skill set, preserving responsibility and capability declarations. */
export function updateRoleSkills({roleProfiles,skills,projectKey,role,expectedRevision,skillIds}){
 const old=roleProfiles.get(projectKey,role);
 if(!old)throw Error('role_profile_missing');
 if(!Number.isSafeInteger(expectedRevision)||old.revision!==expectedRevision)throw Error('stale_role_profile');
 if(!Array.isArray(skillIds)||skillIds.length>100||skillIds.some(id=>typeof id!=='string'||!/^[a-zA-Z0-9_.:-]{1,128}$/.test(id))||new Set(skillIds).size!==skillIds.length)
  throw Error('invalid_role_skills');
 const existing=new Set(old.skills);
 // Legacy unavailable entries can be retained or removed, but not newly selected.
 for(const id of skillIds)if(!existing.has(id)&&!skills.resolve({projectKey,id}))throw Error('skill_not_active');
 if(skillIds.length===existing.size&&skillIds.every(id=>existing.has(id)))return old;
 return roleProfiles.save(projectKey,role,{expectedRevision,responsibilities:old.responsibilities,requestedCapabilities:old.requestedCapabilities,skills:skillIds});
}
