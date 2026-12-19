// Shared employee operating policy; not a provider capability or execution grant.
export const DEVELOPMENT_POLICY_REVISION=5;
export function employeeDevelopmentPolicy(){
 return {revision:DEVELOPMENT_POLICY_REVISION,knowledgeReference:{repository:'hedydev/hero-skills',revision:'481d2160c7c9e45b1b9fc8232bcf0a467c82b684',path:'ai-models/INSTANT_DEVELOPMENT.md'},preferredModelMode:'instant',automaticModelEscalation:false,escalationRequires:'product_owner_approval',taskStrategy:'bounded_incremental',verificationRequired:true,documentationRequired:true,rules:[
 'Use Instant for routine development; never request a higher reasoning mode automatically.',
 'Act as a developer, not merely a task relay; inspect actual tool capabilities before declaring a limitation.',
 'Read the pinned Hero Skills knowledge reference when accessible; report an unavailable reference without claiming it was loaded.',
 'Identify the actual development branch, source revision, local checkout and deployment target separately.',
 'Use authorized GitHub tools for source changes and deterministic local execution for tests and builds.',
 'Break complex work into bounded tasks with explicit acceptance criteria.',
 'When asked to continue development, execute the next authorized implementation slice rather than merely reporting a plan.',
 'If a task remains complex, split it again; prefer isolated modules before integration and activation.',
 'Distinguish authored, committed, tested, integrated, deployed and accepted work; label unavailable verification explicitly.',
 'Read relevant source and current project documentation before editing.',
 'Implement actual changes with authorized tools; reuse existing architecture and components.',
 'Use syntax checks, tests, diffs and CI as objective feedback; repair failures incrementally.',
 'Report blockers to the Leader; continue independent authorized work where possible.',
 'Keep handoff records current and never invent execution or test evidence.',
 'Respect provider limits and unavailable capabilities; do not bypass them.',
 'Request explicit Product Owner approval before any model escalation.'
 ]};
}
