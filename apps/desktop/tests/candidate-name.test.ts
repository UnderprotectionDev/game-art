import type { GenerationJob } from "@gameartcraft/contracts";
import { assetNameSchema, jobSchema } from "@gameartcraft/contracts";
import { describe, expect, it } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/jobs.json";
import {
  candidateName,
  jobCounts,
  nextUnapprovedSlot,
} from "../src/renderer/features/jobs/ui/job-view-model";

const base = jobSchema.parse(examples.job);

function named(prompt: string, ordinal = 4) {
  return candidateName(
    { ...base, request: { ...base.request, prompt } },
    { ordinal }
  );
}

function jobOf(
  count: number,
  change: (ordinal: number) => { preparation?: "failed" } = () => ({})
) {
  const [slot] = base.slots;
  const attempt = slot?.attempts[0];
  if (slot === undefined || !attempt?.candidate) {
    throw new Error("Expected a candidate fixture");
  }
  const { candidate } = attempt;
  return {
    ...base,
    slots: Array.from({ length: count }, (_, index) => ({
      ...slot,
      id: `slot-${index + 1}`,
      ordinal: index + 1,
      attempts: [
        {
          ...attempt,
          ...change(index + 1),
          candidate: { ...candidate, resultId: `result-${index + 1}` },
        },
      ],
    })),
  };
}

function nextOrdinal(
  job: ReturnType<typeof jobOf>,
  ordinal: number,
  approved: number[] = []
) {
  const slot = job.slots[ordinal - 1];
  if (slot === undefined) {
    throw new Error("Missing slot");
  }
  return nextUnapprovedSlot(
    job,
    slot,
    new Set(approved.map((entry) => `result-${entry}`))
  )?.ordinal;
}

describe("Candidate names", () => {
  it("adds the slot number to the prompt's title", () => {
    expect(named("Lantern knight, facing left", 1)).toBe("Lantern knight 1");
    expect(named("Asas", 4)).toBe("Asas 4");
    expect(named("Tab\there")).toBe("Tab here 4");
  });

  it("shortens a long title at a word and keeps the number", () => {
    const name = named("brave little knight with a lantern ".repeat(6));
    expect(name).toMatch(
      /^brave little .*(?:brave|little|knight|with|a|lantern) 4$/u
    );
    expect(assetNameSchema.parse(name)).toBe(name);
  });

  it("never splits a grapheme and always passes the name rule", () => {
    for (const prompt of ["👩‍🚀".repeat(60), "x".repeat(200), "\u0001\u0002"]) {
      const name = named(prompt);
      expect(assetNameSchema.parse(name)).toBe(name);
      expect(name.endsWith(" 4")).toBeTruthy();
    }
    expect(named("👩‍🚀".repeat(60))).toMatch(/^(?:👩‍🚀)+ 4$/u);
  });
});

describe("Next Candidate", () => {
  it("wraps around, skips approved slots and ends when none remain", () => {
    const job = jobOf(4);
    expect(nextOrdinal(job, 1)).toBe(2);
    expect(nextOrdinal(job, 1, [2, 3])).toBe(4);
    expect(nextOrdinal(job, 4, [2, 4])).toBe(1);
    expect(nextOrdinal(job, 3, [1, 2, 4])).toBeUndefined();
  });

  it("skips slots whose approval cannot open", () => {
    expect(
      nextOrdinal(
        jobOf(3, (ordinal) => (ordinal === 2 ? { preparation: "failed" } : {})),
        1
      )
    ).toBe(3);
    const job = jobOf(2);
    // Approving one AI Edit supersedes the Source of its siblings.
    expect(
      nextOrdinal(
        { ...job, request: { ...job.request, editRevisionId: job.id } },
        1
      )
    ).toBeUndefined();
    // The HD Target Size differs from the Candidate's own size.
    expect(
      nextOrdinal(
        {
          ...job,
          request: {
            ...job.request,
            settings: {
              artType: "hd",
              targetSize: { width: 512, height: 512 },
              grid: "none",
              transparentBackground: true,
            },
          },
        },
        1
      )
    ).toBeUndefined();
  });
});

const ordinals = (slots: { ordinal: number }[]) =>
  slots.map(({ ordinal }) => ordinal);

describe("Job counts", () => {
  it("counts a set aside Candidate as neither approved nor to review", () => {
    const { approved, setAside, unapproved } = jobCounts(
      jobOf(4),
      new Set(["result-1", "result-2"]),
      // An approval wins over an earlier decision to set the result aside.
      new Set(["result-2", "result-3"])
    );
    expect(ordinals(approved)).toStrictEqual([1, 2]);
    expect(ordinals(setAside)).toStrictEqual([3]);
    expect(ordinals(unapproved)).toStrictEqual([4]);
  });

  it("counts a clip to approve, and leaves a redrawn pose to its clip's review", () => {
    const job = jobOf(1);
    const counts = (motion: GenerationJob["request"]["motion"]) =>
      jobCounts({ ...job, request: { ...job.request, motion } }, new Set());
    expect(ordinals(counts("walk").unapproved)).toStrictEqual([1]);
    const redraw = counts({
      replacement: { clipJobId: job.id, clipResultId: job.id, pose: 1 },
    });
    expect(ordinals(redraw.candidates)).toStrictEqual([1]);
    expect(redraw.unapproved).toStrictEqual([]);
  });
});
