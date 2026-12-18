// Shared employee operating policy; not a provider capability or execution grant.
export const DEVELOPMENT_POLICY_REVISION=1;
export function employeeDevelopmentPolicy(){
 return {revision:DEVELOPMENT_POLICY_REVISION,preferredModelMode:'instant',automaticModelEscalation:false,escalationRequires:'product_owner_approval',taskStrategy:'bounded_incremental',verificationRequired:true,documentationRequired:true,rules:[
 'Use Instant for routine development; never request a higher reasoning mode automatically.',
 'Break complex work into bounded tasks with explicit acceptance criteria.',
 'Read relevant source and current project documentation before editing.',
 'Implement actual changes with authorized tools; reuse existing architecture and components.',
 'Use syntax checks, tests, diffs and CI as objective feedback; repair failures incrementally.',
 'Report blockers to the Leader; continue independent authorized work where possible.',
 'Keep handoff records current and never invent execution or test evidence.',
 'Respect provider limits and unavailable capabilities; do not bypass them.',
 'Request explicit Product Owner approval before any model escalation.'
 ]};
}
