# 33 Color match of one direction

When the walk of one direction came out with the wrong colors, the app changes them to the colors of the approved directions. It works on the computer, without Codex, and saves a new candidate to review.

## Open and match

Open the character card, go to **Animations** and pick a direction. **Match colors** on the right opens the page. **Back to walk** (named after the action), **Animations** in the rail or Escape leaves it.

- The left clip is the walk as it is, the right clip shows the proposed colors. One player moves both.
- Each group on the right shows its colors before and after. The name field is free, for example "Cloak".
- With several groups, each has a checkbox. A group starts unchecked when the approved walks use its color too, but far less of it.
- **Local Seed** picks another mix of the same colors. The page says so when every number gives the same result.
- **Save as new candidate** opens the review. The clip, its Revisions and the other directions keep their files. After a failed save the same button tries that save again and can't make a second candidate.

## Journey

[direction-colors.verify.ts](../journeys/direction-colors.verify.ts) runs hidden compiled Electron. The project comes from the ignored Rust test `write_the_teal_walk_project`, so the first run also compiles the core tests.

| Evidence | Check |
| --- | --- |
| `teal-walk`, `named-cloak`, `playing` | North-west Walk is teal, seven approved walks are blue. |
| `two-groups`, `two-groups-picked`, `nothing-picked` | North-west Run has a purple group and a teal group that starts unchecked. |
| `nothing-differs`, `no-other-direction` | East Walk needs no change. Idle has no other approved direction. |
| `save-failed`, `narrow` | A locked folder keeps the page open with an error, also at 1000 × 700. |
| `in-review` and file hashes | Four new pictures without teal. Every earlier file keeps its bytes. Codex gets no request. |

## Gotchas

- A saved match keeps the Job id of the clip it came from. Its own id is the result id.
- The Library shelf draws only the cards in sight. Sort by **Name** before you look for the character.
- Compare with Paper file 15, the color match screen, at 1440 × 900.
