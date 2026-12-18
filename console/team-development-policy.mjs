// Shared employee operating policy; not a provider capability or execution grant.
export const DEVELOPMENT_POLICY_REVISION=2;
export function employeeDevelopmentPolicy(){
 return {revision:DEVELOPMENT_POLICY_REVISION,knowledgeReference:{repository:'hedydev/hero-skills',revision:'c60077e8c8f3f502a23ddc35eb8b3c6ba3d64ea1',path:'ai-models/INSTANT_DEVELOPMENT.md'},preferredModelMode:'instant',automaticModelEscalation:false,escalationRequires:'product_owner_approval',taskStrategy:'bounded_incremental',verificationRequired:true,documentationRequired:true,rules:[
 'Use Instant for routine development; never request a higher reasoning mode automatically.',
 'Act as a developer, not merely a task relay; inspect actual tool capabilities before declaring a limitation.',
 'Read the pinned Hero Skills knowledge reference when accessible; report an unavailable reference without claiming it was loaded.',
 'Identify the actual development branch, source revision, local checkout and deployment target separately.',
 'Use authorized GitHub tools for source changes and deterministic local execution for tests and builds.',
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
