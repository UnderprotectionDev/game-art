// @vitest-environment jsdom
import { jobSchema } from "@gameartcraft/contracts";
import type {
  ClipAsset,
  ClipPreview,
  ClipTarget,
  CodexDiagnosis,
  GenerationJob,
  Project,
  contract,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/jobs.json";
import motion from "../../../packages/contracts/tests/fixtures/motion-generation.json";
import { JobQueue } from "../src/renderer/features/jobs/ui/job-queue";
import type { JobOpenRequest } from "../src/renderer/features/jobs/ui/job-view-model";
import { clipIds, paperClip } from "./clip-editor-fake";

type Client = ContractRouterClient<typeof contract>;
type JobsClient = Client["jobs"];
type Slot = GenerationJob["slots"][number];

const { projectId } = motion.request;
const clipJob = motion.previewInput.jobId;
const clipResult = motion.previewInput.resultId;
const redrawId = "99999999-9999-4999-8999-999999999999";
const prompt = "Lower the shield";

const verified: CodexDiagnosis = {
  diagnosticId: "11111111-1111-4111-8111-111111111111",
  canSignIn: false,
  capabilityCheckFailed: false,
  status: "chatgptSession",
  executable: "/fixture/codex",
  version: "0.174.0",
  imageGenerationCapability: true,
  imageToolStatus: "verified",
};

const savedClip: Project["generationRecords"] = [
  {
    resultId: clipResult,
    sourceId: clipResult,
    imagePath: "assets/clip/source.png",
    recordPath: "assets/clip/source.generation.json",
    clip: { jobId: clipJob, title: "Walk" },
  },
];

function clipPreview(change: Partial<ClipPreview> = {}): ClipPreview {
  return {
    size: 64,
    poses: [0, 1, 2, 3].map((index) => ({
      png: `data:image/png;base64,pose${index + 1}`,
      groundRow: 54,
    })),
    playbackCells: [0, 0, 1, 1, 2, 2, 3, 3],
    plays: "loop",
    sheet: "data:image/png;base64,sheet",
    referenceRevisionId: motion.request.referenceRevisionId,
    paletteId: null,
    keyframes: [false, false, false, false],
    problems: [false, false, false, false],
    appliedResults: [null, null, null, null],
    rejectedResults: [null, null, null, null],
    replacement: null,
    ...change,
  };
}

const terminals = new Map<Slot["status"], "failed" | "completed">([
  ["failed", "failed"],
  ["succeeded", "completed"],
]);

/** A redraw of pose 2 (F3–F4) of the saved clip. */
function redraw(status: Slot["status"], change: Partial<GenerationJob> = {}) {
  const [slot] = examples.job.slots;
  const [attempt] = slot?.attempts ?? [];
  const live = status === "running" || status === "waiting";
  const done = status === "succeeded";
  return jobSchema.parse({
    ...examples.job,
    id: redrawId,
    request: {
      ...motion.request,
      prompt,
      motion: {
        replacement: { clipJobId: clipJob, clipResultId: clipResult, pose: 1 },
      },
    },
    verifiedCount: done ? 1 : 0,
    succeededCount: done ? 1 : 0,
    canCancel: live,
    slots: [
      {
        ...slot,
        status,
        retryEligible: status === "failed" || status === "unknown",
        attempts: [
          {
            ...attempt,
            candidate: done ? attempt?.candidate : null,
            terminal: terminals.get(status) ?? null,
            artifactInvalid: false,
          },
        ],
      },
    ],
    ...change,
  });
}

function renderReview({
  clip = clipPreview(),
  jobs = [],
  client = {},
  request,
  view = "jobs",
  records = savedClip,
  diagnosis = verified,
  openJob,
  setAside,
  clips,
  clipClient,
  openComposer,
  changeSetAside,
  openClip,
  approveClip,
  openClipGodot,
  compareClips,
  queries = new QueryClient(),
}: {
  queries?: QueryClient;
  clips?: Client["clips"]["list"];
  clipClient?: Partial<Client["clips"]>;
  openComposer?: () => void;
  changeSetAside?: (resultIds: string[], setAside: boolean) => void;
  openClip?: (target: ClipTarget) => void;
  approveClip?: (target: ClipTarget) => void;
  openClipGodot?: (target: ClipTarget) => void;
  compareClips?: (targets: readonly ClipTarget[]) => void;
  clip?: ClipPreview;
  jobs?: GenerationJob[];
  client?: Partial<JobsClient>;
  request?: JobOpenRequest;
  view?: "jobs" | "generate";
  records?: Project["generationRecords"];
  diagnosis?: CodexDiagnosis;
  openJob?: (jobId: string, mode?: JobOpenRequest["mode"]) => void;
  setAside?: ReadonlySet<string>;
}) {
  const fallback: Pick<Client, "clips" | "jobs"> & {
    styles: Pick<Client["styles"], "getStyleProfile" | "listPalettes">;
    editing: Pick<
      Client["editing"],
      "previewGridTarget" | "previewPixelGrid" | "inspectPixelGrid"
    >;
  } = {
    clips: {
      list:
        clips ?? (async () => await Promise.resolve({ clips: [], damaged: 0 })),
      open: vi.fn<Client["clips"]["open"]>(),
      edit: vi.fn<Client["clips"]["edit"]>(),
      approve: vi.fn<Client["clips"]["approve"]>(),
      spriteSheet: vi.fn<Client["clips"]["spriteSheet"]>(),
      ...clipClient,
    },
    jobs: {
      cancel: vi.fn<JobsClient["cancel"]>(),
      usageLimit: async () => await Promise.resolve({ state: "available" }),
      recheckUsageLimit: vi.fn<JobsClient["recheckUsageLimit"]>(),
      continueAfterLimit: vi.fn<JobsClient["continueAfterLimit"]>(),
      start: vi.fn<JobsClient["start"]>(),
      retry: vi.fn<JobsClient["retry"]>(),
      referencePreview: async () =>
        await Promise.resolve("data:image/png;base64,knight"),
      clipPreview: async () => await Promise.resolve(clip),
      editClipReview: vi.fn<JobsClient["editClipReview"]>(),
      preview: async () => await Promise.resolve("data:image/png;base64,AAAA"),
      list: async () => await Promise.resolve(jobs),
      journal: async () =>
        await Promise.resolve({ state: "available", damagedJobIds: [] }),
      setJournalAside: vi.fn<JobsClient["setJournalAside"]>(),
      ...client,
    },
    styles: {
      getStyleProfile: async () => await Promise.resolve(null),
      listPalettes: async () =>
        await Promise.resolve({ palettes: [], damaged: [] }),
    },
    editing: {
      previewGridTarget: vi.fn<Client["editing"]["previewGridTarget"]>(),
      previewPixelGrid: vi.fn<Client["editing"]["previewPixelGrid"]>(),
      inspectPixelGrid: vi.fn<Client["editing"]["inspectPixelGrid"]>(),
    },
  };
  const utils = createTanstackQueryUtils(fallback);
  render(
    <QueryClientProvider client={queries}>
      <JobQueue
        view={view}
        clips={utils.clips}
        openClip={openClip}
        approveClip={approveClip}
        openClipGodot={openClipGodot}
        compareClips={compareClips}
        jobs={utils.jobs}
        styles={utils.styles}
        editing={utils.editing}
        projectId={projectId}
        diagnosis={diagnosis}
        generationRecords={records}
        reviewRequest={request}
        openJob={openJob}
        openComposer={openComposer}
        changeSetAside={changeSetAside}
        setAside={setAside}
      />
    </QueryClientProvider>
  );
  return utils;
}

async function openSavedClip() {
  fireEvent.click(
    await screen.findByRole("button", { name: "Review saved clip Walk" })
  );
  return await screen.findByRole("complementary", { name: "Frame inspector" });
}

/** Holds the playback clock and returns the way to let it run for some ms. */
function holdClock() {
  let frames: FrameRequestCallback[] = [];
  let now = 0;
  vi.stubGlobal("requestAnimationFrame", (step: FrameRequestCallback) =>
    frames.push(step)
  );
  vi.stubGlobal("cancelAnimationFrame", () => {
    frames = [];
  });
  return (ms: number) => {
    act(() => {
      for (const elapsed of [0, ms]) {
        now += elapsed;
        for (const step of frames.splice(0)) {
          step(now);
        }
      }
    });
  };
}

function shownCell() {
  return screen.getByText(/^\d \/ 8$/u).textContent;
}

function pressButton(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function onionPose() {
  return screen.getByRole<HTMLImageElement>("img", {
    name: "Previous pose overlay",
  }).src;
}

describe("Clip review", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("plays in its own timing, at a chosen frame rate, and starts again at its end", async () => {
    const run = holdClock();
    renderReview({});
    const inspector = await openSavedClip();
    const seen = [shownCell()];
    // 80 ms for each frame, as the approved clip and Godot play it.
    run(250);
    seen.push(shownCell());
    // A new rate keeps the frame; 12 fps then takes 83 ms for each.
    pressButton("12");
    seen.push(shownCell());
    for (const ms of [130, 400]) {
      run(ms);
      seen.push(shownCell());
    }
    expect(seen).toStrictEqual(["1 / 8", "4 / 8", "4 / 8", "5 / 8", "2 / 8"]);
    expect(
      within(inspector).getByRole("button", { name: "Inspect current frame" })
    ).toBeTruthy();
  });

  it("stops on the last frame without a loop and plays again from the first", async () => {
    const run = holdClock();
    renderReview({});
    await openSavedClip();
    fireEvent.click(screen.getByRole("switch", { name: "Loop" }));
    run(2000);
    expect(shownCell()).toBe("8 / 8");
    expect(
      screen
        .getByRole("button", { name: "Inspect playback frame 8" })
        .getAttribute("aria-pressed")
    ).toBe("false");
    expect(
      screen.getByRole("button", { name: "Inspect current frame" })
    ).toBeTruthy();
    pressButton("Play clip");
    expect(shownCell()).toBe("1 / 8");
    pressButton("Next playback frame");
    run(500);
    expect(shownCell()).toBe("2 / 8");
  });

  it("follows a running redraw on the frame it belongs to", async () => {
    renderReview({
      jobs: [redraw("running")],
      request: { jobId: redrawId, mode: "review" },
    });
    const inspector = await screen.findByRole("complementary", {
      name: "Frame inspector",
    });
    expect(
      screen.getByRole("heading", { name: "Walk · redrawing F3–F4" })
    ).toBeTruthy();
    expect(within(inspector).getByText("Drawing F3–F4")).toBeTruthy();
    expect(within(inspector).getByText(`“${prompt}”`)).toBeTruthy();
    expect(
      within(inspector).getByRole("button", { name: "Cancel redraw" })
    ).toBeTruthy();
    const strip = screen.getByRole("list", { name: "Playback frames" });
    expect(
      within(strip)
        .getAllByRole("listitem")
        .map((item) => item.dataset.state)
    ).toStrictEqual([
      "ready",
      "ready",
      "drawing",
      "drawing",
      "ready",
      "ready",
      "ready",
      "ready",
    ]);
  });

  it("shows how long a redraw has been running once its start is recorded", async () => {
    const running = redraw("running");
    const [slot] = running.slots;
    const [attempt] = slot?.attempts ?? [];
    renderReview({
      jobs: [
        jobSchema.parse({
          ...running,
          slots: [
            {
              ...slot,
              attempts: [{ ...attempt, startedAt: Date.now() - 38_500 }],
            },
          ],
        }),
      ],
      request: { jobId: redrawId, mode: "review" },
    });
    await screen.findByText(/^0:3[89]$/u);
    expect(screen.getByText(/^started \d{2}:\d{2}$/u)).toBeTruthy();
  });

  it("keeps a failed redraw on its frame with a retry and the old description", async () => {
    const retry = vi
      .fn<JobsClient["retry"]>()
      .mockResolvedValue(redraw("running"));
    renderReview({
      clip: clipPreview({ problems: [false, true, false, false] }),
      jobs: [redraw("failed")],
      client: { retry },
    });
    const inspector = await openSavedClip();
    expect(within(inspector).getByText("F3–F4 was not redrawn")).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Walk · F3–F4 redraw failed" })
    ).toBeTruthy();
    fireEvent.click(
      within(inspector).getByRole("button", { name: "Edit description" })
    );
    expect(
      within(inspector).getByRole<HTMLTextAreaElement>("textbox", {
        name: "Description for F3–F4",
      }).value
    ).toBe(prompt);
    fireEvent.click(
      within(inspector).getByRole("button", { name: /Back to the failed/u })
    );
    fireEvent.click(
      within(inspector).getByRole("button", {
        name: "Try again · 1 AI request",
      })
    );
    await waitFor(() => {
      expect(retry).toHaveBeenCalledOnce();
    });
    expect(retry.mock.calls[0]?.[0].jobId).toBe(redrawId);
  });

  it("says an unconfirmed request may have been counted and offers no second one", async () => {
    renderReview({
      clip: clipPreview({ problems: [false, true, false, false] }),
      jobs: [redraw("unknown")],
    });
    const inspector = await openSavedClip();
    expect(
      within(inspector).getByText(/earlier request may have been counted/u)
    ).toBeTruthy();
    expect(
      within(inspector).queryByRole("button", { name: "Edit description" })
    ).toBeNull();
  });

  it("steps through missing and marked frames and can keep a marked one", async () => {
    const clip = clipPreview({ problems: [false, false, true, false] });
    clip.poses[1] = null;
    const editClipReview = vi
      .fn<JobsClient["editClipReview"]>()
      .mockResolvedValue({
        ...clip,
        problems: [false, false, false, false],
      });
    renderReview({ clip, client: { editClipReview } });
    const inspector = await openSavedClip();
    expect(within(inspector).getByText("1 of 2")).toBeTruthy();
    expect(within(inspector).getByText("F3–F4 has no drawing")).toBeTruthy();
    expect(
      within(inspector).queryByRole("radio", { name: /Keep F3–F4/u })
    ).toBeNull();
    fireEvent.click(
      within(inspector).getByRole("button", { name: "Next problem" })
    );
    expect(within(inspector).getByText("You marked F5–F6")).toBeTruthy();
    fireEvent.click(
      within(inspector).getByRole("radio", { name: "Keep F5–F6 as it is" })
    );
    fireEvent.click(
      within(inspector).getByRole("button", { name: "Keep F5–F6 as it is" })
    );
    await waitFor(() => {
      expect(within(inspector).queryByText("You marked F5–F6")).toBeNull();
    });
    expect(editClipReview.mock.calls[0]?.[0].action).toStrictEqual({
      type: "setProblem",
      pose: 2,
      marked: false,
    });
  });

  it("marks and keeps a frame without AI, then asks for the clip's approval", async () => {
    let clip = clipPreview();
    renderReview({
      clip,
      diagnosis: { ...verified, status: "missingExecutable" },
      openClip: vi.fn<(target: ClipTarget) => void>(),
      approveClip: vi.fn<(target: ClipTarget) => void>(),
      client: {
        editClipReview: async ({ action }) => {
          const marked = action.type === "setProblem" && action.marked;
          clip = clipPreview({ problems: [false, marked, false, false] });
          return await Promise.resolve(clip);
        },
      },
    });
    const inspector = await openSavedClip();
    pressButton("Inspect pose 2");
    fireEvent.click(
      within(inspector).getByRole("radio", { name: "Mark F3–F4 as a problem" })
    );
    pressButton("Mark F3–F4 as a problem");
    // Redrawing is not possible, so keeping the frame is chosen already.
    fireEvent.click(
      await within(inspector).findByRole("button", {
        name: "Keep F3–F4 as it is",
      })
    );
    await expect(
      within(inspector).findByRole("button", { name: "Approve clip…" })
    ).resolves.toBeTruthy();
    pressButton("Inspect pose 3");
    expect(
      within(inspector).queryByRole("button", { name: "Approve clip…" })
    ).toBeNull();
    pressButton("‹ Whole clip");
    expect(
      within(inspector).getByRole("button", { name: "Approve clip…" })
    ).toBeTruthy();
  });

  it("has an open clip editor read its pictures again after a change", async () => {
    const queries = new QueryClient();
    const clip = clipPreview({ problems: [false, true, false, false] });
    const utils = renderReview({
      queries,
      clip,
      client: {
        editClipReview: async () => await Promise.resolve(clipPreview()),
      },
    });
    const opened = utils.clips.open.queryKey({
      input: { projectId, target: saved },
    });
    queries.setQueryData(opened, paperClip().open());
    const inspector = await openSavedClip();
    fireEvent.click(
      within(inspector).getByRole("radio", { name: "Keep F3–F4 as it is" })
    );
    fireEvent.click(
      within(inspector).getByRole("button", { name: "Keep F3–F4 as it is" })
    );
    await waitFor(() => {
      expect(queries.getQueryState(opened)?.isInvalidated).toBeTruthy();
    });
  });

  it("marks the frame before it sends one redraw request", async () => {
    const calls: string[] = [];
    const clip = clipPreview();
    const start = vi.fn<JobsClient["start"]>(async () => {
      calls.push("start");
      return await Promise.resolve(redraw("running"));
    });
    renderReview({
      clip,
      client: {
        start,
        editClipReview: async ({ action }) => {
          calls.push(action.type);
          return await Promise.resolve({
            ...clip,
            problems: [false, true, false, false],
          });
        },
      },
    });
    const inspector = await openSavedClip();
    fireEvent.click(screen.getByRole("button", { name: "Inspect pose 2" }));
    fireEvent.change(
      within(inspector).getByRole("textbox", { name: "Description for F3–F4" }),
      {
        target: { value: prompt },
      }
    );
    fireEvent.click(
      within(inspector).getByRole("button", {
        name: "Redraw F3–F4 · 1 AI request",
      })
    );
    await waitFor(() => {
      expect(calls).toStrictEqual(["setProblem", "start"]);
    });
    expect(start.mock.calls[0]?.[0]).toMatchObject({
      candidateCount: 1,
      prompt,
      motion: { replacement: { pose: 1 } },
    });
  });

  it("accepts a new frame only after both approvals and can go back to its text", async () => {
    const clip = clipPreview({ problems: [false, true, false, false] });
    const editClipReview = vi
      .fn<JobsClient["editClipReview"]>()
      .mockResolvedValue(clip);
    renderReview({
      jobs: [redraw("succeeded")],
      client: {
        editClipReview,
        clipPreview: async ({ replacement }) =>
          await Promise.resolve(
            replacement
              ? {
                  ...clip,
                  replacement: {
                    pose: 1,
                    generated: {
                      png: "data:image/png;base64,new",
                      groundRow: 54,
                    },
                    headCore: null,
                  },
                }
              : clip
          ),
      },
    });
    const inspector = await openSavedClip();
    const accept = await within(inspector).findByRole("button", {
      name: "Accept F3–F4′",
    });
    const frame = screen.getByRole("button", { name: "Inspect pose 2" });
    expect(frame.querySelector("img")?.src).toBe("data:image/png;base64,new");
    fireEvent.click(
      within(inspector).getByRole("button", { name: "Edit and retry" })
    );
    expect(
      within(inspector).getByRole<HTMLTextAreaElement>("textbox", {
        name: "Description for F3–F4",
      }).value
    ).toBe(prompt);
    fireEvent.click(
      within(inspector).getByRole("button", { name: /Back to the new/u })
    );
    expect(accept.isConnected).toBeFalsy();
    const again = await within(inspector).findByRole("button", {
      name: "Accept F3–F4′",
    });
    fireEvent.click(
      within(inspector).getByRole("checkbox", { name: "Approve motion pose" })
    );
    expect(again.hasAttribute("disabled")).toBeTruthy();
    fireEvent.click(
      within(inspector).getByRole("checkbox", {
        name: "Approve character identity",
      })
    );
    await waitFor(() => {
      expect(again.hasAttribute("disabled")).toBeFalsy();
    });
    fireEvent.click(again);
    await waitFor(() => {
      expect(editClipReview.mock.calls[0]?.[0].action.type).toBe(
        "applyReplacement"
      );
    });
  });

  it("keeps the open frame and its text when playback stops", async () => {
    const clip = clipPreview({ plays: "once", playbackCells: [0, 1, 2, 3] });
    clip.poses[1] = null;
    renderReview({ clip });
    const inspector = await openSavedClip();
    const description = within(inspector).getByRole<HTMLTextAreaElement>(
      "textbox",
      {
        name: "Description for F2",
      }
    );
    fireEvent.change(description, { target: { value: prompt } });
    await screen.findByLabelText("Play clip", {}, { timeout: 10_000 });
    expect(screen.getByText("4 / 4")).toBeTruthy();
    expect(description.isConnected).toBeTruthy();
    expect(description.value).toBe(prompt);
    fireEvent.click(
      screen.getByRole("button", { name: "Previous playback frame" })
    );
    expect(
      within(inspector).queryByRole("textbox", {
        name: "Description for F3",
      })
    ).toBeTruthy();
  }, 15_000);

  it("overlays the last different pose in Onion", async () => {
    renderReview({});
    await openSavedClip();
    fireEvent.click(
      screen.getByRole("button", { name: "Inspect playback frame 4" })
    );
    fireEvent.click(screen.getByRole("button", { name: "Onion" }));
    expect(onionPose()).toBe("data:image/png;base64,pose1");
    fireEvent.click(
      screen.getByRole("button", { name: "Inspect playback frame 2" })
    );
    expect(onionPose()).toBe("data:image/png;base64,pose4");
  });

  it.each([
    ["a refused", new ORPCError("USAGE_LIMIT_REACHED"), false],
    ["an unconfirmed", new Error("connection lost"), true],
  ])(
    "shows %s request after an earlier failed redraw and keeps its text",
    async (_, error, locked) => {
      const clip = clipPreview();
      const start = vi.fn<JobsClient["start"]>().mockRejectedValue(error);
      renderReview({
        clip,
        jobs: [redraw("failed")],
        client: {
          start,
          editClipReview: async () =>
            await Promise.resolve({
              ...clip,
              problems: [false, true, false, false],
            }),
        },
      });
      const inspector = await openSavedClip();
      fireEvent.click(screen.getByRole("button", { name: "Inspect pose 2" }));
      const description = within(inspector).getByRole<HTMLTextAreaElement>(
        "textbox",
        {
          name: "Description for F3–F4",
        }
      );
      fireEvent.change(description, { target: { value: "Raise the shield" } });
      fireEvent.click(
        within(inspector).getByRole("button", {
          name: "Redraw F3–F4 · 1 AI request",
        })
      );
      await within(inspector).findByRole("alert");
      within(inspector).getByText("You marked F3–F4");
      expect(description.isConnected).toBeTruthy();
      expect(description.disabled).toBe(locked);
      if (!locked) {
        fireEvent.change(description, { target: { value: "Shorter" } });
      }
      fireEvent.click(
        within(inspector).getByRole("button", {
          name: locked ? "Confirm pose request" : "Redraw F3–F4 · 1 AI request",
        })
      );
      await waitFor(() => {
        expect(start).toHaveBeenCalledTimes(2);
      });
      const [first, second] = start.mock.calls.map(([input]) => input);
      expect(second?.prompt).toBe(locked ? "Raise the shield" : "Shorter");
      expect(second?.requestId === first?.requestId).toBe(locked);
    }
  );

  it("does not offer a set aside image for approval", async () => {
    const draft = jobSchema.parse(examples.job);
    renderReview({
      view: "generate",
      records: [],
      jobs: [draft],
      setAside: new Set(
        draft.slots.flatMap(({ attempts }) =>
          attempts.flatMap(({ candidate }) => candidate?.resultId ?? [])
        )
      ),
    });
    fireEvent.click(screen.getByRole("button", { name: "Animation" }));
    await screen.findByText("This project has no approved image yet");
    // The job list has loaded once the text mode shows its prompts.
    fireEvent.click(screen.getByRole("button", { name: "Image" }));
    await screen.findByRole("button", { name: /Recent prompts/u });
    fireEvent.click(screen.getByRole("button", { name: "Animation" }));
    expect(
      screen.queryByRole("button", { name: /^Review .* draft$/u })
    ).toBeNull();
  });

  it("leaves motion descriptions out of the recent image prompts", async () => {
    renderReview({
      view: "generate",
      jobs: [redraw("succeeded"), jobSchema.parse(examples.job)],
    });
    fireEvent.click(
      await screen.findByRole("button", { name: /Recent prompts/u })
    );
    await screen.findByRole("menuitem", { name: examples.job.request.prompt });
    expect(screen.queryByRole("menuitem", { name: prompt })).toBeNull();
  });

  it("names what stops a new clip and keeps the motions usable", async () => {
    const openJob =
      vi.fn<(jobId: string, mode?: JobOpenRequest["mode"]) => void>();
    const draft = jobSchema.parse(examples.job);
    renderReview({
      view: "generate",
      records: [],
      jobs: [draft],
      diagnosis: { ...verified, status: "noSession" },
      openJob,
    });
    fireEvent.click(screen.getByRole("button", { name: "Animation" }));
    expect(screen.getByText("Codex is not ready")).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Generate Walk · AI unavailable" })
        .hasAttribute("disabled")
    ).toBeTruthy();
    fireEvent.click(
      await screen.findByRole("button", { name: /^Review .* draft$/u })
    );
    expect(openJob).toHaveBeenCalledWith(draft.id, "review");
    fireEvent.click(screen.getByRole("button", { name: "Jump" }));
    const plan = screen.getByRole("region", { name: "Planned playback" });
    expect(within(plan).getAllByRole("listitem")).toHaveLength(6);
    expect(
      screen.getByRole("button", { name: "Generate Jump · AI unavailable" })
    ).toBeTruthy();
  });
});

/** A finished Walk of its own, drawn from the same character. */
function finishedWalk(jobId: string, resultId: string) {
  const job = redraw("succeeded");
  return jobSchema.parse({
    ...job,
    id: jobId,
    request: { ...motion.request, motion: "walk" },
    slots: job.slots.map((slot) => ({
      ...slot,
      attempts: slot.attempts.map((attempt) => ({
        ...attempt,
        candidate: attempt.candidate && { ...attempt.candidate, resultId },
      })),
    })),
  });
}

const saved = {
  kind: "candidate",
  jobId: clipJob,
  resultId: clipResult,
} as const satisfies ClipTarget;

/** The saved clip once approved, with a working edit since. */
const march: ClipAsset = {
  assetId: "a08a08a0-6666-4666-8666-666666666666",
  name: "Knight march",
  origin: {
    jobId: clipJob,
    resultId: clipResult,
    referenceRevisionId: motion.request.referenceRevisionId,
  },
  separate: false,
  edited: true,
  editUnreadable: false,
  approvedResultIds: [],
  active: {
    revisionId: "77777777-7777-4777-8777-777777777777",
    number: 1,
    frames: 8,
    lengthMs: 640,
  },
};

describe("Ways into the clip editor", () => {
  afterEach(cleanup);

  it("continues to the clip editor once every frame is decided", async () => {
    const openClip = vi.fn<(target: ClipTarget) => void>();
    const approveClip = vi.fn<(target: ClipTarget) => void>();
    renderReview({
      openClip,
      approveClip,
      openClipGodot: vi.fn<(target: ClipTarget) => void>(),
    });
    const inspector = await openSavedClip();
    expect(
      within(inspector).queryByRole("button", { name: "Deliver to Godot…" })
    ).toBeNull();
    fireEvent.click(
      within(inspector).getByRole("button", { name: "Approve clip…" })
    );
    expect(approveClip).toHaveBeenCalledExactlyOnceWith(saved);
    fireEvent.click(
      within(inspector).getByRole("button", { name: "Continue to clip edit" })
    );
    expect(openClip).toHaveBeenCalledWith(saved);
    fireEvent.click(screen.getByRole("button", { name: "Inspect pose 2" }));
    fireEvent.click(
      within(inspector).getByRole("button", { name: "Continue to clip edit" })
    );
    expect(openClip).toHaveBeenCalledTimes(2);
  });

  it("waits while a frame is still marked", async () => {
    renderReview({
      openClip: vi.fn<(target: ClipTarget) => void>(),
      clip: clipPreview({ problems: [false, true, false, false] }),
    });
    const inspector = await openSavedClip();
    expect(
      within(inspector)
        .getByRole("button", { name: "Continue to clip edit" })
        .hasAttribute("disabled")
    ).toBeTruthy();
    expect(within(inspector).getByText(/Decide F3–F4 first\.$/u)).toBeTruthy();
  });

  it("says that a clip is approved and opens the approved one", async () => {
    const openClip = vi.fn<(target: ClipTarget) => void>();
    const openClipGodot = vi.fn<(target: ClipTarget) => void>();
    renderReview({
      openClip,
      openClipGodot,
      clips: async () => await Promise.resolve({ clips: [march], damaged: 0 }),
      records: savedClip.map((record) => ({
        ...record,
        clip: record.clip && {
          ...record.clip,
          referenceRevisionId: march.origin.referenceRevisionId,
        },
      })),
      // Its Job left the journal; the Project still keeps the clip.
      request: { jobId: clipJob, mode: "review" },
    });
    const inspector = await screen.findByRole("complementary", {
      name: "Frame inspector",
    });
    await expect(
      screen.findByText(
        /^Approved as A-[0-9A-F]{4}\/R1, edited since\. This shows the generated frames/u
      )
    ).resolves.toBeTruthy();
    const rail = screen.getByRole("region", { name: "Animations" });
    expect(
      within(rail).getByRole("button", { name: /Knight march.*R1$/u })
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: /^Open A-[0-9A-F]{4}\/R1$/u })
    );
    fireEvent.click(
      within(inspector).getByRole("button", { name: "Edit clip" })
    );
    const target = { kind: "asset", assetId: march.assetId };
    expect(openClip.mock.calls).toStrictEqual([[target], [target]]);
    fireEvent.click(
      within(inspector).getByRole("button", { name: "Deliver to Godot…" })
    );
    expect(openClipGodot).toHaveBeenCalledExactlyOnceWith(target);
  });

  it("lists approved clips with their Revision and says what can't be read", async () => {
    const openClip = vi.fn<(target: ClipTarget) => void>();
    const heavy = {
      ...march,
      assetId: "b09b09b0-6666-4666-8666-666666666666",
      name: "Heavy walk",
      separate: true,
      edited: false,
      editUnreadable: false,
      approvedResultIds: [],
    };
    renderReview({
      openClip,
      clips: async () =>
        await Promise.resolve({ clips: [march, heavy], damaged: 1 }),
    });
    const list = await screen.findByRole("region", { name: "Saved clips" });
    await within(list).findByText(
      /^A-.*\/R1 · 8 frames play · 640 ms · edited since$/u
    );
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(within(list).getByText("Knight march")).toBeTruthy();
    expect(within(list).getByRole("alert").textContent).toMatch(
      /^1 approved clip can’t be read/u
    );
    fireEvent.click(
      within(list).getByRole("button", { name: /^Edit clip Heavy walk/u })
    );
    expect(openClip).toHaveBeenCalledWith({
      kind: "asset",
      assetId: heavy.assetId,
    });
  });

  it("compares up to three finished walks, this one first", async () => {
    const compareClips = vi.fn<(targets: readonly ClipTarget[]) => void>();
    const others = [1, 2, 3].map((digit) => ({
      kind: "candidate" as const,
      jobId: `${digit}0000000-aaaa-4aaa-8aaa-aaaaaaaaaaaa`,
      resultId: `${digit}0000000-bbbb-4bbb-8bbb-bbbbbbbbbbbb`,
    }));
    renderReview({
      compareClips,
      jobs: [
        redraw("succeeded"),
        finishedWalk(clipJob, clipResult),
        ...others.map(({ jobId, resultId }) => finishedWalk(jobId, resultId)),
      ],
    });
    await openSavedClip();
    fireEvent.click(screen.getByRole("button", { name: "Compare loops" }));
    expect(compareClips).toHaveBeenCalledWith([saved, ...others.slice(0, 2)]);
  });

  it("offers no comparison for a clip without a match", async () => {
    renderReview({
      compareClips: vi.fn<(targets: readonly ClipTarget[]) => void>(),
      jobs: [redraw("succeeded"), finishedWalk(clipJob, clipResult)],
    });
    await openSavedClip();
    expect(screen.queryByRole("button", { name: "Compare loops" })).toBeNull();
  });
});

const reskinFrame = {
  assetId: clipIds.assetId,
  revisionId: clipIds.revisionId,
  frame: 3,
};

function renderReskin(
  actions: Pick<
    Parameters<typeof renderReview>[0],
    "openComposer" | "changeSetAside"
  > = {}
) {
  const original = finishedWalk(clipJob, clipResult);
  const job = {
    ...original,
    request: {
      ...original.request,
      motion: {
        clip: {
          preset: "custom" as const,
          name: "Goblin walk",
          frames: 8 as const,
          plays: "loop" as const,
          reskin: { frame: reskinFrame, send: "both" as const },
        },
      },
    },
  };
  const source = paperClip({ name: "Knight walk" }).open();
  const candidate = paperClip({
    name: "Goblin walk",
    approved: false,
    target: saved,
  }).open();
  const approve = vi.fn<Client["clips"]["approve"]>().mockResolvedValue({
    ...candidate.document,
    target: { kind: "asset", assetId: "88000000-0000-4000-8000-000000000000" },
    base: {
      ...candidate.document.base,
      revision: {
        revisionId: "99000000-0000-4000-8000-000000000000",
        number: 1,
      },
    },
  });
  renderReview({
    ...actions,
    jobs: [job],
    records: [],
    request: { mode: "review", jobId: clipJob },
    clipClient: {
      open: vi
        .fn<Client["clips"]["open"]>()
        .mockImplementation(
          async ({ target }) =>
            await Promise.resolve(target.kind === "asset" ? source : candidate)
        ),
      approve,
    },
  });
  return { approve };
}

describe("Reskin review", () => {
  afterEach(cleanup);

  it("scrubs both clips together and keeps the frame when changing comparison mode", async () => {
    renderReskin();
    const sourceFrames = await screen.findByRole("list", {
      name: "Source motion frames",
    });
    const resultFrames = screen.getByRole("list", { name: "Reskin frames" });
    const sourceFrame = within(sourceFrames).getByRole("button", {
      name: "Frame 3",
    });
    const resultFrame = within(resultFrames).getByRole("button", {
      name: "Frame 3",
    });
    fireEvent.click(sourceFrame);
    expect(sourceFrame.getAttribute("aria-pressed")).toBe("true");
    expect(resultFrame.getAttribute("aria-pressed")).toBe("true");
    screen.getByRole("img", { name: "Source motion frame 3" });
    screen.getByRole("img", { name: "Reskin frame 3" });
    fireEvent.click(screen.getByRole("button", { name: "Overlay" }));
    expect(resultFrame.getAttribute("aria-pressed")).toBe("true");
    screen.getByRole("img", { name: "Overlay of source and reskin frames" });
  });

  it("sets aside a mismatched clip and opens Generate after choosing a reason", async () => {
    const openComposer = vi.fn<() => void>();
    const changeSetAside =
      vi.fn<(resultIds: string[], setAside: boolean) => void>();
    const { approve } = renderReskin({ openComposer, changeSetAside });
    const motionCheck = await screen.findByRole("group", {
      name: /^Does it step like/u,
    });
    fireEvent.click(within(motionCheck).getByRole("button", { name: "No" }));
    const redo = screen.getByRole<HTMLButtonElement>("button", {
      name: "Reject and redo in Generate",
    });
    expect(redo.disabled).toBeTruthy();
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Steps are too small" })
    );
    expect(redo.disabled).toBeFalsy();
    fireEvent.click(redo);
    expect(changeSetAside).toHaveBeenCalledWith([clipResult], true);
    expect(openComposer).toHaveBeenCalledOnce();
    expect(approve).not.toHaveBeenCalled();
  });

  it("requires independent identity and motion approvals before saving a new clip", async () => {
    const { approve } = renderReskin();
    const inspector = await screen.findByRole("complementary", {
      name: "Reskin review",
    });
    const identity = within(inspector).getByRole("group", {
      name: /^Is this still/u,
    });
    const motionCheck = within(inspector).getByRole("group", {
      name: /^Does it step like/u,
    });
    const save = within(inspector).getByRole<HTMLButtonElement>("button", {
      name: /Approve new.*clip/u,
    });
    expect(save.disabled).toBeTruthy();
    fireEvent.click(within(identity).getByRole("button", { name: "Yes" }));
    expect(save.disabled).toBeTruthy();
    fireEvent.click(within(motionCheck).getByRole("button", { name: "Yes" }));
    expect(save.disabled).toBeFalsy();
    fireEvent.click(save);
    await within(inspector).findByText("Approved clip");
    expect(approve.mock.calls[0]?.[0]).toMatchObject({
      target: saved,
      as: { kind: "asset", name: "Goblin walk" },
      reskinReview: { identityApproved: true, motionApproved: true },
    });
  });
});
