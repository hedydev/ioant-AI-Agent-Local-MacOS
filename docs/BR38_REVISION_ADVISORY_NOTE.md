# BR-38: scoped revision advisory note

A validated Leader's bounded revision-patch reply may include a short
explanatory note in addition to its structured task amendments. Rejecting
every otherwise valid patch for this inert field causes redundant model
turns without improving review quality.

- Accept only the original exact `operationId`, `kind`, `items` schema
  plus an optional string `note` of at most 4,000 characters.
- Persist the trimmed note as `advisoryNote` in the existing operation
  outcome. It is plain audit prose, not a command, task modification,
  approval, grant, or execution authorization.
- All existing authenticated native receipt, operation/generation/plan
  digest, scope, roster, dependency, protected-pending and proposed version
  checks remain unchanged. All other root fields or invalid note types and
  lengths remain rejected. No old operation is reopened or relabeled.
- The regression includes a valid explanatory note, invalid non-string note,
  overlong note and unexpected approval field; no rejection creates a draft
  or releases work.
- Verification: 39 focused plan-review/Lead tests passed.
