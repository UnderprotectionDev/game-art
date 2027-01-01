# AI prompt edit

**AI edit…** in the Library opens the form with the cursor in **What should change?**.

Spec folder `docs/specs/mvp-01-single-image-production/19-ai-prompt-edit/` · Journey `journeys/prompt-edit.verify.ts`.

## Sub-features

- Use the active approved Revision as an AI edit reference.
- Review a separate Candidate and verify the previous Revision and export are preserved while approval is pending.

## How to get to it (user POV)

Select an approved Asset in **Library** and choose **AI edit…**. Verify **Source Revision**, fill **Prompt**, and choose **Generate 1 edit**. Open the job in **Jobs** and choose **Review C-…**.

## Driving it with Playwright (verify-gameartcraft)

- Launch with fake Codex and replay the archived 1254 × 1254 knight PNG. Export the original Revision before submitting the edit.
- Confirm the new Candidate can be reviewed. Its `assets/<source-id>/source.png` matches the fake output and `source.generation.json` records the prompt, output hash and reference Revision. Compare the original Revision and earlier delivery byte for byte. Open the same Candidate in Jobs and in **Library → Candidates → Prepare at 32×32**. Check the 32 × 32 preview and the named source Revision in Editor and Approval.

## Gotchas

An edit starts with the Style Profile off. **Use <name>** in **Draft request** turns it on. Its rules and palette are sent and its own picture stays behind, because the edited Revision is the one picture of the request.

Wait for **1 to review** before opening the Candidate. This run proves the app's local workflow with the fake provider. The real-provider visual acceptance remains in ticket 21.03.
