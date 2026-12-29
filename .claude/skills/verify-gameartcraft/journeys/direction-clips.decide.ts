/*
 * Decides every direction view and clip that waits in a closed app's project,
 * for a journey that starts after their review. It is its own process, as a
 * core serves one app: bun direction-clips.decide.ts <root> <assetId> [facing
 * of the walk to reject] [note].
 */
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";

import { loadCore } from "../../../../apps/desktop/src/worker/native";

const [root = "", assetId = "", refused, note = ""] = process.argv.slice(2);

function ok<T>(result: { Ok: T } | { Err: unknown }) {
  if ("Err" in result) {
    throw new Error(JSON.stringify(result.Err));
  }
  return result.Ok;
}

const core = loadCore(
  resolve(import.meta.dirname, "../../../../crates/node"),
  resolve(root, "user-data")
);
const { id: projectId } = ok(await core.openProject(resolve(root, "project")));
// The jobs are read once after a start, and they hold the pictures of a clip.
ok(await core.listJobs(projectId));
const { views, plan } = ok(await core.characterViews({ projectId, assetId }));
const answers = {
  facing: true,
  camera: true,
  equipment: (plan?.equipment ?? []).map(() => true as const),
} as const;
for (const view of views) {
  if (view.state === "inReview") {
    const { resultId } = view;
    // oxlint-disable-next-line no-await-in-loop -- one decision after another
    const { sha256 } = ok(await core.viewPreview({ projectId, resultId }));
    ok(
      // oxlint-disable-next-line no-await-in-loop -- one decision after another
      await core.approveView({
        projectId,
        resultId,
        expectedSha256: sha256,
        answers,
      })
    );
  }
}
const { actions } = ok(await core.characterClips({ projectId, assetId }));
for (const { action, clips } of actions) {
  for (const { facing, pending } of clips) {
    if (pending?.state === "inReview") {
      const { jobId, resultId } = pending;
      const clip = { projectId, jobId, resultId };
      if (action === "Walk" && facing === refused) {
        ok(
          // oxlint-disable-next-line no-await-in-loop -- one decision after another
          await core.rejectDirectionClip({
            ...clip,
            rejection: { reason: { kind: "equipment", index: 0 }, note },
          })
        );
      } else {
        const target = { kind: "candidate", jobId, resultId } as const;
        // oxlint-disable-next-line no-await-in-loop -- one decision after another
        const opened = ok(await core.openClip({ projectId, target }));
        ok(
          // oxlint-disable-next-line no-await-in-loop -- one decision after another
          await core.approveDirectionClip({
            ...clip,
            version: opened.document.version,
            answers,
            operationId: randomUUID(),
          })
        );
      }
    }
  }
}
ok(await core.closeProject());
process.exit(0);
