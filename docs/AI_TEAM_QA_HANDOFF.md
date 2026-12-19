# AI Team: developer self-checks and independent QA

Do not equate developer unit/script checks, Lead review and independent QA. They
are separate evidence streams. In interface planning, QA designs acceptance
and regression cases with the Lead and developers. After a runnable build
exists, the Lead hands over the exact commit/build, environment, run instructions,
developer evidence, agreed cases, and known gaps. QA may run granted read-only
inspections and approved test commands; this does not grant repository writes
or deployment.

For the Snake Lab, Dev A covers movement, food, collisions and scoring in unit
checks; Dev B covers input, rendering and game loop in module checks. QA uses
black-box cases for desktop/mobile and keyboard/touch flows, and authorized
white-box checks for scheduler, state, and input boundaries. A reproducible
issue includes preconditions, steps, expected versus actual, exact candidate and
evidence. Retest the issue on a new candidate, then run related regressions.

The QA contract accepts a current, authenticated QA actor independent of the
authors, and checks that receipts match the exact build and required cases.
Developer evidence cannot satisfy a QA case. Failed, blocked and not-run cases
never constitute a pass; a pass itself does not authorize release. This module
is not a substitute for a live QA runner or a project-specific handoff workflow.

Staffing draft for this Lab: one independent QA, to join before interfaces are
frozen. No DevOps request or deployment in this phase. Owner approval, verified
binding and role acknowledgement are prerequisites to assigning QA work.
