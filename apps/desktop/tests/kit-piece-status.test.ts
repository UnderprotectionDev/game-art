import { jobSchema } from "@gameartcraft/contracts";
import type { GenerationJob } from "@gameartcraft/contracts";
import { describe, expect, it } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/jobs.json";
import { unfinishedPiece } from "../src/renderer/features/ui-kits/ui/kit-layout";

type Status = GenerationJob["slots"][number]["status"];

function job(
  statuses: Status[],
  { canCancel = false, paused = false } = {}
): GenerationJob {
  const parsed = jobSchema.parse(examples.job);
  const [slot] = parsed.slots;
  return {
    ...parsed,
    canCancel,
    paused,
    slots: statuses.flatMap((status) =>
      slot === undefined ? [] : [{ ...slot, status }]
    ),
  };
}

describe("Kit piece without a picture", () => {
  it("says what stops a piece instead of only naming its job", () => {
    expect(unfinishedPiece(job(["running"], { canCancel: true })).status).toBe(
      "Drawing"
    );
    expect(
      unfinishedPiece(job(["waiting"], { canCancel: true, paused: true }))
        .status
    ).toBe("Not sent yet");
    expect(unfinishedPiece(job(["cancelled", "failed"]))).toStrictEqual({
      status: "Failed · can be retried",
      tone: "failed",
    });
    expect(unfinishedPiece(job(["unknown"])).status).toBe("Outcome unknown");
    expect(unfinishedPiece(job(["cancelled"])).status).toBe("Cancelled");
  });
});
