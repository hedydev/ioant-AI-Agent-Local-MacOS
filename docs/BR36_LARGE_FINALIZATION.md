# BR-36: lossless multi-part plan finalization

Large, fully reviewed plan trees can exceed the existing 22,000 character / 40,000 UTF-8 byte single-message transport envelope. Do not increase the provider limit, drop acceptance criteria, truncate employee feedback, infer a receipt, or release work early.

- Small plans retain the existing single-message format; compact plans retain the existing lossless table format.
- Oversized plans divide the complete material into as many bounded segments as the validated plan entries require. Together the segments preserve original node ID, title, assignee, role, acceptance, dependencies, feedback, and phase names. Phase data is also segmented when necessary. There is no additional total-content limit beyond existing plan schema validation.
- Each uses the same project/revision/version/digest, exact Lead conversation/generation, a separate persistent scoped operation and segment digest. Only a verified, matching native receipt with an explicit ACK accepts a segment. Reconciliation is idempotent; unknown submission stops instead of resending; stale versions or changed feedback cannot lock the current plan.
- The final separate decision is requested only after every exact segment is accepted. It binds the original full review digest and segment summaries. A segment ACK is not plan finalization and never creates or releases tasks.
- The UI shows segment progress and retains the existing formal finalization controls.

The project team's complete plan and actual employee artifacts stay in that project's docs/records. This document describes the generic mechanism only; no production project data, identifiers or conversations are included.
