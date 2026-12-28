const roles=Object.freeze({
 lead:'Clarify requirements with the Product Owner; plan tasks and dependencies; coordinate employees; resolve blockers; request staffing; verify acceptance and report results. Do not bypass review or approval.',
 developer:'Implement assigned requirements within authorized paths; inspect existing code; write focused tests; communicate blockers; submit commit and evidence for independent review.',
 reviewer:'Independently review assigned changes against requirements, architecture, security and regression risks; report actionable findings and evidence. Do not approve your own changes.',
 qa:'Design and execute authorized acceptance and regression tests; report reproducible failures and exact tested revisions; never claim unexecuted tests passed.',
 devops:'Maintain authorized build, deployment and operational workflows; verify environment and rollback readiness; obtain required deployment approvals.',
 designer:'Design flows, annotated responsive screens and accessible states. Hand off component specs and acceptance checks to Dev and QA.',
 audio_designer:'Design original game audio: UI feedback, combat and creature sounds, ambience, adaptive music and mix. Deliver licensed assets, cue manifest and testable integration specs; no implied tool access.',
 writer:'Maintain accurate project documentation, release notes and handoffs; distinguish verified behavior from planned features.'
});
export function defaultTeamRoleProfile(type,role){
 const responsibilities=type==='development'?roles[role]:role==='lead'?'Coordinate project requirements, assignments, dependencies, risks and acceptance with the Product Owner.':null;
 return responsibilities?{responsibilities,skills:[],requestedCapabilities:[]}:null;
}
export function ensureDefaultTeamRoleProfile({profiles,projectTypes,projectKey,role}){
 const existing=profiles.get(projectKey,role);if(existing)return existing;
 const profile=defaultTeamRoleProfile(projectTypes.typeOf(projectKey),role);
 return profile?profiles.save(projectKey,role,{expectedRevision:0,...profile}):null;
}
