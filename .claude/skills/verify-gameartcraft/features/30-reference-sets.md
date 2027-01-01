# 30 Reference Sets

In the Library sidebar, **New Reference Set** names a set. **Add image** takes Assets, Candidates or **PNG from disk…**, and each card has a purpose: Character, Pose or Style. A PNG added this way reads "Not an Asset". **Use in Generate** opens Generate with the set and the cursor in the prompt.

Generate shows what will go to Codex. One request sends at most two pictures. **Swap for…** on the shelf swaps a picture or adds one more. With three picked, Generate is off until one of the **Keep** pairs is chosen. When the connection reports a one-image capacity, Generate asks which one goes, and **What's sent** lists the rest under "Stays on this device".

In Jobs, **Sent images** shows each sent file beside what Codex confirmed. The inspector asks about the character and the pose (`Y` / `N`). **Approve new Asset** opens only after every answer is Yes.

## Journey

Run [reference-sets.verify.ts](../journeys/reference-sets.verify.ts). It uses the fake Codex and restarts the app once.

| Evidence | Check |
| --- | --- |
| `reference-set` | Four pictures with purposes, one from disk. `reference-sets/` holds one file with their hashes, and no new `revision-` folder appears. The set is there after a restart. |
| `over-capacity` | Three pictures turn Generate off and the fake receives no request. |
| `sent-and-confirmed` | The record holds two files with role and hash. The fake confirms one, so the other reads "No answer from Codex". |
| `answered-no`, `both-answers-yes` | A No keeps approval off. Two Yes answers let the Candidate become an Asset. |
| `capacity-after-partial-report` | The next request can still send both pictures after the fake confirms one. The one-image choice is covered by the mocked diagnosis in `generate-references.test.tsx`. |

## Gotchas

- The fake reports nothing about its images unless `images-<n>` in its home says `all`, `some`, `none`, `unknown` or `absent`.
- Tool input reports record usage for review. The connection diagnosis supplies the capacity.
