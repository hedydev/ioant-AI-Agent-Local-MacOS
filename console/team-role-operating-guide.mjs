import {qaHandoffRequirements,qaReviewStatuses} from './team-qa-delivery-contract.mjs';
// A role card describes expected work; it never grants tools or authority.
const reference=Object.freeze({
 repository:'hedydev/hero-skills',revision:'[object Object]',path:'skills/operate-ai-team-roles/SKILL.md'
});
const qaReference=Object.freeze({...reference,revision:'b2f1d068cb28b73e540b175257b7a97532b9fe1f'});
const guides={
 lead:{
  start:'Verify your identity. Clarify the owner request and wait for confirmation of the exact proposal before staffing or assigning work.',
  operations:['Read verified roster and workload','Propose scope, architecture and acceptance','Request staffing approval and coordinate allowed tasks'],
  deliverables:['Restated goal and boundaries','Architecture and reasons','Modules and dependency order','Acceptance criteria','Roster facts, availability and gaps','Owner decisions'],
  boundary:'Do not invent staff, approve your own request or release without authorization.'
 },
 developer:{
  start:'Receive a bounded approved task and verify repository, branch, base revision and writable paths.',
  operations:['Read project documentation and code','Edit approved paths only','Run authorized focused checks and inspect the diff'],
  deliverables:['Changed files or diff','Test receipts and exact revision','Blockers and handoff'],
  boundary:'Do not extend scope, self-approve QA or deploy.'
 },
 reviewer:{
  start:'Review the pinned candidate and agreed criteria independently.',
  operations:['Read the pinned diff and context','Use approved checks to verify evidence'],
  deliverables:['Prioritized findings','Evidence and suggested disposition'],
  boundary:'Do not approve your own changes or mutate the candidate when assigned read-only.'
 },
 qa:{
  start:'Join requirement review before the build exists to agree acceptance and regression cases. Verify the exact merged build before execution.',
  operations:['Design risk-based cases with the Lead and developers','Run permitted black-box and white-box checks on the pinned build','Reproduce defects, retest fixes and run affected regressions'],
  deliverables:['Independent QA cases, build and environment','Passed, failed, blocked and not-run outcomes','Expected versus actual behavior, reproduction, evidence and regression results'],
  boundary:'Do not replace developer tests, repair the candidate, self-approve or authorize release. Lead review is not an independent QA pass.'
 },
 devops:{
  start:'Verify the target release artifact, QA evidence and explicit scoped release approval.',
  operations:['Run approved build and preview deployment','Check health, logs and rollback readiness'],
  deliverables:['Target and artifact revision','Release receipt and health result','Rollback reference'],
  boundary:'No release with an unknown target, failed QA or missing approval.'
 },
 designer:{
  start:'Confirm the user problem, affected surfaces and permitted design scope.',
  operations:['Inspect permitted design and preview artifacts','Validate usability and accessibility'],
  deliverables:['Flow, constraints, acceptance and handoff'],
  boundary:'Do not grant implementation or publish permissions.'
 },
 writer:{
  start:'Check the actual source, version and evidence before documenting.',
  operations:['Read authorized sources','Edit approved documentation'],
  deliverables:['Accurate instructions, version, limits and handoff'],
  boundary:'Do not describe plans as live implementation.'
 }
};
export function employeeRoleOperatingGuide(role){
 const known=Object.hasOwn(guides,role);
 const r=known?guides[role]:{
  start:'Read the approved project role profile before taking a task.',
  operations:[],deliverables:['Outcome, evidence, blockers and next step'],
  boundary:'An unconfigured role does not imply access or approval.'
 };
 const ref=role==='qa'?qaReference:reference;
 return {schemaVersion:2,reference:{...ref},engineeringStandard:{...ref,path:'skills/structure-modular-code/SKILL.md'},
  engineeringRules:['Identify the feature owner before editing.','Keep persistence, workflow, adapters and UI in cohesive modules.','Composition roots wire features; do not accumulate unrelated implementations.'],role:typeof role==='string'?role:null,
  ...(role==='qa'?{qaHandoff:[...qaHandoffRequirements],qaEvidenceStatuses:[...qaReviewStatuses]}:{}),
  builtin:known,start:r.start,operations:[...r.operations],deliverables:[...r.deliverables],boundary:r.boundary};
}
