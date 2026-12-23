# Black Relay: provider write-admission and creation receipt reconciliation

Released 2026-12-23 16:18 CST. Source e5224b3; GitHub release/ai-team-desktop verified at that source. Local HTTP and existing Tailnet HTTPS both returned 200.

- A healthy connection no longer implies write eligibility. Scoped, read-only admission observation displays reconciliation-required separately. A selected replacement node that reports a guard or busy state is rejected before removing the old binding or reserving a new creation.
- A provider lookup returning 404 is persisted as receipt_not_observed; original request is retained and cannot be re-created or treated as not submitted. The UI can recheck the original receipt; routine polling is bounded. Positive exact receipts are separately validated.
- Synthetic isolated live read-only check: M1 connection verified, write admission reconciliation_required; i7 eligible for the exact sample. Original BR02 request remained uncertain and unchanged. No repeat POST. No Provider restart, ledger change or protection bypass.
- All 2097 baseline non-browser cases passed, two existing cases skipped. The 13 initially failed for missing test environment configuration; recovered browser and bridge checks passed (15 of 17 on first properly configured pass, two missing executable settings corrected; final 3/3 repeat including new desktop/mobile write-block UI test). Targeted scope/receipt tests 15/15. Actual isolated receipt and live node signals checked separately.
- Formal BR console cutover backed up each SQLite DB and verified unchanged existing employee IDs, generations, sessions, and creation/work-chat receipt rows. Formal application served new assets, M1 protected writing status remained visible, node connectivity verified. No production messages sent.
- BR02 real replacement and BR04 native screenshot recipient reading remain incomplete due to uncertain old request. Do not retry or clear the protection without reliable independent proof.

This is a console service change; it does not change native Mac/iOS app binaries.
