// Shared employee operating policy; not a provider capability or execution grant.
export const DEVELOPMENT_POLICY_REVISION=5;
export function employeeDevelopmentPolicy(){
 return {revision:DEVELOPMENT_POLICY_REVISION,knowledgeReference:{repository:'hedydev/hero-skills',revision:'481d2160c7c9e45b1b9fc8232bcf0a467c82b684',path:'ai-models/INSTANT_DEVELOPMENT.md'},preferredModelMode:'instant',automaticModelEscalation:false,escalationRequires:'product_owner_approval',taskStrategy:'bounded_incremental',verificationRequired:true,documentationRequired:true,rules:[
 'Stay on Instant. Higher reasoning requires explicit Product Owner approval.',
 'Work in your assigned role, not merely a task relay. Check actual tools and respect provider limits.',
 'Read pinned Hero guidance if accessible. Flag missing sources. Check relevant docs and code.',
 'Distinguish branch, revision, checkout and deploy target. Use authorized GitHub edits and deterministic local checks.',
 'Define a small verifiable outcome. If complex, split it again. Reuse existing modules before integration.',
 'On continue, execute the next authorized implementation slice within your role. Report blockers to Lead and advance independent work.',
 'Inspect diffs and test or CI results. Correct failures in scope. Keep evidence and handoff current.',
 'Separate authored, committed, tested, integrated, deployed and accepted states. Never invent proof; label unavailable verification explicitly.'
 ]};
}
