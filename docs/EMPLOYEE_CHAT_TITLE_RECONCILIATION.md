# Employee chat title reconciliation

The registry reserves a deterministic `desired_title`; neither registry
enrollment nor onboarding acknowledgement proves that ChatGPT applied that
title. Employee details now use the same read-only ChatDock Project scan that
verifies the binding. Exact account, Project, Chat ID, member and generation
must match. A matching title is displayed as confirmed; a different one is
shown separately from the plan; missing title or incomplete evidence is
unverified. Display does not affect onboarding or dispatch eligibility.

There is no automatic rename here. The current provider PATCH checks the
title it just read, but does not accept a caller-supplied precondition backed
by the original creation evidence; its receipt also does not attest account
and Project. Calling it based on the planned title could overwrite a user's
later edit. Open the already verified Chat and rename it manually if desired,
then reopen the employee details to verify; the read-only check is cached for
five seconds. Do not retry any uncertain rename or guess by title.

A future automatic operation needs provider support for an explicit,
enforceable expected-title precondition from the creation receipt and a
scope-attested readback, plus a stable operation ID and reconciliation for
uncertain submissions. Existing bindings remain read-only by default.
