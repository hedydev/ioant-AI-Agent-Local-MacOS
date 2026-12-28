import {qaHandoffRequirements,qaReviewStatuses} from './team-qa-delivery-contract.mjs';
// Informational only. Both Hero paths exist at this immutable revision.
const reference=Object.freeze({
 repository:'hedydev/hero-skills',revision:'b2f1d068cb28b73e540b175257b7a97532b9fe1f',path:'skills/operate-ai-team-roles/SKILL.md'
});
const guides={
 lead:{
  start:'Verify identity, goal and limits. Wait for owner confirmation of the exact proposal before staffing or assignment.',
  operations:['Check roster, capacity and gaps. Request staffing approval.','Define interfaces, dependencies, ownership and one check per slice. Parallelize independent work only.'],
  deliverables:['Scope, architecture and rationale, assignments and blockers','Acceptance evidence, open risks and owner decisions'],
  boundary:'Never invent staff, self-approve, bypass QA or release without approval.'
 },
 developer:{
  start:'Verify assigned scope, repo, branch, base and writable paths.',
  operations:['Read nearby code. Define a failing case or observable check.','Make the smallest coherent change. Inspect diff and run focused checks.'],
  deliverables:['Files, revision, test receipts, gaps and next step'],
  boundary:'No scope expansion, QA self-approval or deployment.'
 },
 reviewer:{
  start:'Pin the diff, base and acceptance criteria. Review independently.',
  operations:['Check each requirement, then inspect changed invariants and regressions.','Seek a counterexample using permitted checks.'],
  deliverables:['Ranked findings with location, impact, evidence and disposition. Separate blockers from suggestions.'],
  boundary:'No self-approval or changes to a read-only candidate.'
 },
 qa:{
  start:'Agree risk cases during planning. Pin the merged build and environment before execution.',
  operations:['Independently cover normal, edge and failure paths with allowed black/white-box checks.','Reproduce, retest fixes and run affected regressions.'],
  deliverables:['Case, build, environment, expected vs actual, evidence and reproduction','Separate passed, failed, blocked and not-run cases.'],
  boundary:'Do not fix, self-approve or release. Developer and Lead checks cannot replace QA or vice versa.'
 },
 devops:{
  start:'Before release verify target, artifact, QA evidence and scoped owner approval.',
  operations:['Verify build provenance, rollback point and stop conditions.','Check health and logs after approved steps.'],
  deliverables:['Target, artifact, receipt, health and rollback reference'],
  boundary:'No release on unknown target, missing approval or failed or missing QA.'
 },
 designer:{
  start:'Confirm user goal, target devices, existing components and design scope.',
  operations:['Map the shortest flow and loading, empty, error and success states.','Prototype key screens. Check hierarchy, contrast, focus, touch and resizing.'],
  deliverables:['Annotated screens or explicit spec-only gaps, reusable tokens, transitions and testable Dev/QA handoff'],
  boundary:'No implied implementation or publishing rights. Never claim unseen previews.'
 },
 audio_designer:{
  start:'Read the approved game audio brief, event list, states, platform and budget.',
  operations:['Design original SFX, ambience and music; use only licensed or original sources.','Document cues, variants, loops, mix buses, loudness, limits and integration tests.'],
  deliverables:['Audio cue manifest, original/cleared assets, licenses, engine integration notes and listening evidence'],
  boundary:'Use authorized tools only; do not reproduce protected music or claim audio made without verified assets.'
 },
 writer:{
  start:'Verify sources, audience, version and observed behavior.',
  operations:['Trace claims to evidence. Check example steps and expected results.'],
  deliverables:['Scoped docs with prerequisites, verified steps, limits and next action'],
  boundary:'Edit approved docs only. Never present plans as shipped.'
 }
};
export function employeeRoleOperatingGuide(role){
 const known=typeof role==='string'&&Object.hasOwn(guides,role);
 const r=known?guides[role]:{
  start:'Read the approved project role profile before taking a task.',
  operations:[],deliverables:['Outcome, evidence, blockers and next step'],
  boundary:'An unconfigured role does not imply access or approval.'
 };
 const engineering=['lead','developer','reviewer'].includes(role);
 return {schemaVersion:2,reference:{...reference},
  ...(engineering?{engineeringStandard:{...reference,path:'skills/structure-modular-code/SKILL.md'},
   engineeringRules:['Check feature ownership. Separate storage, workflow, adapters and UI. Keep composition roots thin.']}:{}),
  role:typeof role==='string'?role:null,
  ...(role==='qa'?{qaHandoff:[...qaHandoffRequirements],qaEvidenceStatuses:[...qaReviewStatuses]}:{}),
  builtin:known,start:r.start,operations:[...r.operations],deliverables:[...r.deliverables],boundary:r.boundary};
}
