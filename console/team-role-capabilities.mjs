// Descriptive role capabilities never confer permissions by themselves.
export function resolveRoleCapabilities({profile,projectKey,role,projectAllowed,taskAllowed,sessionAllowed}={}){
 const valid=a=>Array.isArray(a)&&a.length<=1000&&a.every(v=>typeof v==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(v));
 if(!profile||profile.projectKey!==projectKey||profile.role!==role||![profile.requestedCapabilities,projectAllowed,taskAllowed,sessionAllowed].every(valid))return [];
 const p=new Set(projectAllowed),t=new Set(taskAllowed),s=new Set(sessionAllowed);
 return [...new Set(profile.requestedCapabilities)].filter(v=>p.has(v)&&t.has(v)&&s.has(v)).sort();
}
