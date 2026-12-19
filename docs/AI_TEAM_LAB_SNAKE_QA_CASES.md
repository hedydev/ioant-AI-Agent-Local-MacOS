# Snake Lab: independent QA draft

This is a planning artifact. No candidate exists at drafting time and no case
has run. Do not include developer self-checks in independent QA results.

| ID | Surface | Expected result |
| --- | --- | --- |
| QA-01 | Keyboard and touch at desktop/mobile widths | Both paths use the same direction interface; play-area touches do not accidentally scroll the page. |
| QA-02 | Rapid opposing inputs during one tick | No illegal reversal or double movement. |
| QA-03 | Food and scoring | Eating grows the snake one cell and scores once; food never overlaps the body. |
| QA-04 | Wall and self collision | Match the agreed boundary rule; game-over stops the loop and preserves the final score. |
| QA-05 | Pause, resume, repeated restart | Paused state does not advance; resume or restart never creates multiple timers. |
| QA-06 | Full board | Reach a defined end state without an infinite food-placement loop. |
| QA-07 | Game ends then starts again | Score, direction, timers, food and snake positions reset consistently. |
| QA-08 | White-box review if authorized | Inspect the shared input/state contract and timer lifecycle; test only the pinned candidate. |

Before execution, C confirms exact build/commit, preview entry, environment and
run steps, known gaps, developer test receipts, and the expected wall behavior.
QA records version, environment, outcome, and reproducible evidence. After a
fix QA retests the defect and runs adjacent cases. No case is a pass until
independently executed; no QA pass grants deployment.
