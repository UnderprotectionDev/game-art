# Background Generation Jobs and Retries

Spec [05-generation-jobs](../../../../docs/specs/mvp-01-single-image-production/05-generation-jobs/spec.md) · Journeys [generation.verify.ts](../journeys/generation.verify.ts), [job-journal.verify.ts](../journeys/job-journal.verify.ts), [usage-limit-accounts.verify.ts](../journeys/usage-limit-accounts.verify.ts), [unsent-slots.verify.ts](../journeys/unsent-slots.verify.ts)

## Sub-features

- Background progress and numbered slots for a four-Candidate job.
- In **Jobs overview**, a newly ready Candidate appears after the existing cards so the focused card stays put. Reopening the overview shows the newest job first.
- While a job is drawn, the activity button in the title bar shows that job and opens it. Otherwise it shows what waits for review and opens the newest one. The **Jobs** tab keeps the review count either way.
- A job opened from another screen puts the keyboard on the review heading, past the job list. In a window up to 1400 × 820 the review shows two Candidates to a page, each with its Source beside the result. A job with one Candidate opens as **Review C-…** and shows its Source beside the result at any size.
- The line next to **Jobs** counts every job that waits for a decision or a review: **3 need you**. The tab counts the Candidates in them. A failed slot stops counting once another Candidate of the job is approved and none is left to review, or a newer job drew the same direction.
- Retry of one failed slot in the same job, including a provider interruption before a PNG arrives.
- The same request again. While it is still drawing, **Generate** steps back to a secondary button and the hint says that pressing again sends more requests. Once its results wait for a decision, **Review candidates** is the main action and the hint says the same.
- A limit. The notice says how many waiting Candidates **Continue** sends. Cancelling names the slots that are never sent. An interrupted job with finished pictures counts them as **N to review** in the rail.
- Cancellation that preserves completed Candidates after the project reopens.
- Reopening a project with a missing Job Source keeps healthy Candidates and Revision export available.
- A damaged, newer or inaccessible job journal turns off generation only. A damaged journal can be set aside after confirmation.
- A PNG that arrives while the journal is locked shows as a Candidate. The app saves the job by itself later and sends no new request until then.
- A full image limit stays with its account. Another account can generate after **Recheck usage limit** and **Continue generation**.
- A job with decided candidates opens on the first one that still waits for a decision.
- Closing the project keeps the slots that were never sent. They wait for **Continue** after it opens again.
- Slots that were never sent wait without an error. One **Continue** sends them all, also when another process already reopened the usage limit.
- One damaged job row is reported and left unchanged while the other jobs work.
- A system notification reports a finished or paused job while the user is in another app. Clicking it opens the job. A cancelled job stays silent.

## How to get to it (user POV)

Submit **Generate 4 candidates** and open **Jobs**. While a slot is drawing, switch to **Art Direction** and use the activity button to return to the job. Select a failed **Slot 4** and choose **Retry S4 · 1 new AI request**. For an active job, use **Cancel job** and confirm in the job dialog.

When the job journal can't be read, **Generate** and **Jobs** show **Generation is off** with the reason. For a damaged journal, choose **Set journal aside…**, read the warning about unknown results and confirm with **Set aside**. The notice then names the kept file in the app data folder. When only some job rows are damaged, the notice counts them and **Show job IDs** lists them.

## Driving it with Playwright (verify-gameartcraft)

Launch with fake Codex. Hold request 2 with `plan(2, "pending")` to capture progress, then release it and interrupt request 4 with `plan(4, "interrupted")`. Check **Attempt 2** in the slot inspector and compare the three earlier `assets/<id>/source.png` and `source.generation.json` files before and after retry. In a fresh job, cancel during request 2 and reopen the project to verify the first Candidate, cancelled status and unsent slots.

For damaged Source recovery, close a project with a completed job and remove its first Source PNG from the test project. Reopen the same folder and check **PNG error** in Jobs while a healthy Candidate is still visible. In Library, select a healthy approved Revision and choose **Export PNG…**. Compare the saved PNG, Generation Records and fake Codex request count.

For a damaged journal, write garbage to `user-data/jobs.sqlite3` under a `scratchRoot()` and launch with `launchApp({ root })`. Create a project, import, approve and export, then close the project and quit. Relaunch on the same root, set the journal aside, compare the kept file with the garbage bytes and generate once. For a damaged row, end the first session with `close({ keepRoot: true })`, shorten one `snapshot` with `node:sqlite`, relaunch and compare the stored row after quitting.

For a locked journal, hold request 1 with `plan(1, "pending")` in a two-Candidate job. Open `jobs.sqlite3` with `node:sqlite`, run `BEGIN IMMEDIATE` and release request 1. Check the Candidate, the notice and the request count, then close the connection and wait for **2 to review**.

For two accounts, write an email to `codex-home/account`, end request 1 with `plan(1, "image-limit")` and keep the root. Change the email, relaunch, then recheck and continue from **AI Connection**. Change it back and use the connection **Recheck** to see the first limit again.

For a lost connection, hold request 1 with `plan(1, "pending")` in a four-Candidate job, write another email to `codex-home/account` and release request 1. Check **3 slots were not sent** and the disabled **Continue · send 3 requests**. Restore the email, use **Recheck** in **AI Connection**, then choose **Continue** once and check four requests in total.

## Gotchas

With an unreadable journal, **Close Project** can't check for active jobs, so it asks first. Confirm with **Stop jobs and close**. Another screen that opens a job moves the focus to the job's heading.

The unsent-slots journey also reopens a paused job, turns **Enable Codex** off and back on, and checks that **Continue** is gone and the provider request count has held steady.

A slot can show **Drawing…** before fake Codex receives the request. Poll `codex-home/count` before releasing or cancelling it.

Open Jobs after reopening a project. Active lists running jobs, jobs that need a decision, and finished jobs with candidates to review. It also keeps the selected job visible and counts that row. All includes completed and cancelled jobs. Review lists jobs with unapproved candidates. Check that each card opens its own slot.

After cancellation, select **Running** and check why the selected job is outside that filter. Open its preserved Candidate in Editor, switch to Library and return to **Jobs** to resume editing with the same draft. The editor’s **Jobs** breadcrumb returns to job review and asks before leaving an unsaved draft. **Jobs overview** returns to the overview.

Hidden runs never show a real notification, and no user path reaches one, so journeys do not cover it. `apps/desktop/tests/job-notice.e2e.test.ts` records what the window sends and stands in for the click; `apps/desktop/tests/job-finish.test.tsx` covers the focus rule and the wording.
