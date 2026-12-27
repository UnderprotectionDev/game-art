// @vitest-environment jsdom

import type { GenerationJob, JobNotice } from "@gameartcraft/contracts";
import { jobSchema } from "@gameartcraft/contracts";
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/jobs.json";
import { createJobNotifier } from "../src/main/ipc/job-notice";
import {
  changedSince,
  draftFromRequest,
} from "../src/renderer/features/generation/ui/forms/use-generation-form";
import type { Draft } from "../src/renderer/features/generation/ui/forms/use-generation-form";
import { useJobFinish } from "../src/renderer/features/jobs/ui/job-finish";

const finished = jobSchema.parse(examples.job);
type Status = GenerationJob["slots"][number]["status"];

function job(statuses: Status[], extra: Partial<GenerationJob> = {}) {
  const [slot] = finished.slots;
  if (slot === undefined) {
    throw new Error("Expected a finished slot");
  }
  return {
    ...finished,
    ...extra,
    slots: statuses.map((status, index) => ({
      ...slot,
      id: crypto.randomUUID(),
      ordinal: index + 1,
      status,
      attempts: status === "succeeded" ? slot.attempts : [],
    })),
  };
}

const none: ReadonlySet<string> = new Set();
const projectId = crypto.randomUUID();

function watch(approved = none) {
  const notify = vi.fn<(notice: JobNotice) => void>();
  const view = renderHook(
    ({ jobs }: { jobs: GenerationJob[] | undefined }) => {
      useJobFinish(projectId, jobs, approved, none, notify);
    },
    { initialProps: { jobs: undefined as GenerationJob[] | undefined } }
  );
  return {
    notify,
    show: (...jobs: GenerationJob[]) => {
      view.rerender({ jobs });
    },
  };
}

describe("job finish notice", () => {
  afterEach(cleanup);

  it("reports a job once, when its last slot ends", () => {
    const { notify, show } = watch();
    show(job(["running", "waiting"]));
    show(job(["succeeded", "waiting"]));
    expect(notify).not.toHaveBeenCalled();
    show(job(["succeeded", "succeeded"]));
    show(job(["succeeded", "succeeded"]));
    expect(notify).toHaveBeenCalledOnce();
    expect(notify.mock.calls[0]?.[0]).toMatchObject({
      jobId: finished.id,
      title: "2 images ready to review",
    });
  });

  it("stays quiet about jobs that were already done and cancelled jobs", () => {
    const { notify, show } = watch();
    show(job(["succeeded"]));
    show(job(["succeeded"]));
    show(job(["succeeded", "running"]));
    show(job(["succeeded", "cancelled"]));
    show(job(["running"], { cancelRequested: true }));
    show(job(["unknown"]));
    expect(notify).not.toHaveBeenCalled();
  });

  it.each([
    [["succeeded", "failed"], false, "1 of 2 images ready to review"],
    [["failed"], false, "Generation finished without an image"],
    [["unknown"], false, "Generation outcome unknown"],
    [["succeeded", "waiting"], true, "Generation paused · 1 of 2 ready"],
  ] as [Status[], boolean, string][])(
    "says how %j ended",
    (statuses, paused, title) => {
      const { notify, show } = watch();
      show(job(statuses.map(() => "running")));
      show(job(statuses, { paused }));
      expect(notify.mock.calls[0]?.[0].title).toBe(title);
    }
  );

  it("reports a job that started and ended between two reads", () => {
    const { notify, show } = watch();
    show();
    show(job(["succeeded"]));
    show(job(["succeeded"]));
    expect(notify).toHaveBeenCalledOnce();
  });

  it("does not ask for a review that is already done", () => {
    const done = job(["succeeded"]);
    const id = done.slots[0]?.attempts[0]?.candidate?.resultId ?? "";
    const { notify, show } = watch(new Set([id]));
    show(job(["running"]));
    show(done);
    expect(notify.mock.calls[0]?.[0].title).toBe("Generation finished");
  });

  it("shows a banner only in the background and opens the job on click", () => {
    let focused = true;
    const listeners = new Map<string, () => void>();
    const show = vi.fn<() => void>();
    const open = vi.fn<(job: { projectId: string; jobId: string }) => void>();
    const create = vi.fn<(notice: JobNotice) => object>();
    const notify = createJobNotifier({
      focused: () => focused,
      create: (notice) => {
        create(notice);
        return {
          show,
          on: (event: string, listener: () => void) => {
            listeners.set(event, listener);
          },
        };
      },
      open,
    });
    const notice = {
      projectId,
      jobId: finished.id,
      title: "1 image ready",
      body: "Hero",
    };
    expect(notify(notice)).toBeFalsy();
    focused = false;
    expect(notify({ ...notice, jobId: "../elsewhere" })).toBeFalsy();
    expect(create).not.toHaveBeenCalled();
    notify(notice);
    expect(show).toHaveBeenCalledOnce();
    listeners.get("click")?.();
    expect(open).toHaveBeenCalledExactlyOnceWith({
      projectId,
      jobId: finished.id,
    });
  });

  it("recovers when the notification service fails", () => {
    const show = vi.fn<() => void>().mockImplementationOnce(() => {
      throw new Error("Notification service unavailable");
    });
    const listeners = new Map<string, () => void>();
    const notify = createJobNotifier({
      focused: () => false,
      create: () => ({
        show,
        on: (event: string, listener: () => void) =>
          listeners.set(event, listener),
      }),
      open: vi.fn<() => void>(),
    });
    const notice = {
      projectId,
      jobId: finished.id,
      title: "Ready",
      body: "Hero",
    };
    expect(notify(notice)).toBeFalsy();
    expect(notify(notice)).toBeTruthy();
    expect(listeners.has("failed")).toBeTruthy();
  });
});

describe("reuse request", () => {
  const settings = {
    artType: "pixelArt" as const,
    targetSize: { width: 48, height: 48 },
    grid: "auto" as const,
    transparentBackground: false,
  };
  const direction = {
    customTarget: true,
    customProfileTarget: true,
    settings: { ...settings, transparentBackground: true },
    profileSettings: settings,
    paletteId: crypto.randomUUID(),
    paletteLock: true,
  };
  const draft: Draft = {
    mode: "text",
    prompt: "Unsent",
    editPrompt: "Unsent edit",
    motion: "walk",
    walkPrompt: "",
    motionPrompt: "",
    candidateCount: 1,
    referenceRevisionId: crypto.randomUUID(),
    direction,
    editDirection: direction,
  };

  it("restores the whole request and drops leftovers of the old draft", () => {
    const paletteId = crypto.randomUUID();
    const next = draftFromRequest(draft, {
      ...finished.request,
      prompt: "Old knight",
      candidateCount: 3,
      settings,
      referenceRevisionId: undefined,
      editRevisionId: undefined,
      styleProfileId: undefined,
      paletteId,
      paletteLock: undefined,
    });
    expect(next).toMatchObject({
      mode: "text",
      prompt: "Old knight",
      candidateCount: 3,
      editPrompt: "Unsent edit",
      direction: { settings, paletteId, customTarget: false },
    });
    expect(next.referenceRevisionId).toBeUndefined();
    expect(next.direction.paletteLock).toBeUndefined();
  });

  it("restores an AI edit with its own settings, not the Revision's", () => {
    const editRevisionId = crypto.randomUUID();
    const next = draftFromRequest(draft, {
      ...finished.request,
      prompt: "Blue sword",
      settings: null,
      referenceRevisionId: undefined,
      editRevisionId,
    });
    expect(next).toMatchObject({
      mode: "edit",
      prompt: "Unsent",
      editPrompt: "Blue sword",
      editRevisionId,
      editSettingsFor: editRevisionId,
      editDirection: { settings: direction.settings },
    });
  });

  it("names a palette whose colors changed since the job", () => {
    const palette = {
      id: crypto.randomUUID(),
      name: "Forest",
      colors: ["#102030"],
    };
    const sent = {
      ...finished,
      artDirection: { profile: null, palette, paletteLock: true },
    };
    const now = (change: object) =>
      changedSince(sent, { profile: null, palette: { ...palette, ...change } });
    expect(now({ name: "Deep forest" })).toStrictEqual([]);
    expect(now({ colors: ["#405060"] })).toStrictEqual(["Forest"]);
    expect(now({ id: crypto.randomUUID(), colors: ["#405060"] })).toStrictEqual(
      []
    );
  });
});
