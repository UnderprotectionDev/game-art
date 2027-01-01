// @vitest-environment jsdom
import type {
  ClipPreview,
  CodexDiagnosis,
  Project,
  StyleProfile,
  contract,
} from "@gameartcraft/contracts";
import { gridPreviewResultSchema, jobSchema } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/jobs.json";
import motion from "../../../packages/contracts/tests/fixtures/motion-generation.json";
import paletteExamples from "../../../packages/contracts/tests/fixtures/palettes.json";
import gridExamples from "../../../packages/contracts/tests/fixtures/pixel-grid.json";
import profileExamples from "../../../packages/contracts/tests/fixtures/style-profile.json";
import { CandidateApproval } from "../src/renderer/features/candidates/ui/candidate-approval";
import { hasActiveJobs } from "../src/renderer/features/jobs/ui/job-queries";
import { JobQueue } from "../src/renderer/features/jobs/ui/job-queue";

const emptyEditing = createTanstackQueryUtils({
  inspectPixelGrid:
    vi.fn<
      ContractRouterClient<typeof contract>["editing"]["inspectPixelGrid"]
    >(),
  previewGridTarget:
    vi.fn<
      ContractRouterClient<typeof contract>["editing"]["previewGridTarget"]
    >(),
  previewPixelGrid:
    vi.fn<
      ContractRouterClient<typeof contract>["editing"]["previewPixelGrid"]
    >(),
});

const emptyStyles = createTanstackQueryUtils<
  Pick<
    ContractRouterClient<typeof contract>["styles"],
    "getStyleProfile" | "listPalettes"
  >
>({
  getStyleProfile: async () => await Promise.resolve(null),
  listPalettes: async () =>
    await Promise.resolve({ palettes: [], damaged: [] }),
});

const verifiedDiagnosis: CodexDiagnosis = {
  diagnosticId: "11111111-1111-4111-8111-111111111111",
  canSignIn: false,
  capabilityCheckFailed: false,
  status: "chatgptSession",
  executable: "/fixture/codex",
  version: "0.174.0",
  imageGenerationCapability: true,
  imageToolStatus: "verified",
};

function generationQueue(
  generationRecords: Project["generationRecords"] = [],
  referencePreview: ContractRouterClient<
    typeof contract
  >["jobs"]["referencePreview"] = async () =>
    await Promise.resolve("data:image/png;base64,fixture"),
  styles = emptyStyles
) {
  const start = vi.fn<ContractRouterClient<typeof contract>["jobs"]["start"]>();
  const client: Pick<ContractRouterClient<typeof contract>, "jobs"> = {
    jobs: {
      cancel: vi.fn<ContractRouterClient<typeof contract>["jobs"]["cancel"]>(),
      usageLimit: async () => await Promise.resolve({ state: "available" }),
      recheckUsageLimit:
        vi.fn<
          ContractRouterClient<typeof contract>["jobs"]["recheckUsageLimit"]
        >(),
      continueAfterLimit:
        vi.fn<
          ContractRouterClient<typeof contract>["jobs"]["continueAfterLimit"]
        >(),
      start,
      retry: vi.fn<ContractRouterClient<typeof contract>["jobs"]["retry"]>(),
      referencePreview,
      clipPreview: vi.fn<JobsClient["clipPreview"]>(),
      editClipReview: vi.fn<JobsClient["editClipReview"]>(),
      preview:
        vi.fn<ContractRouterClient<typeof contract>["jobs"]["preview"]>(),
      list: async () => await Promise.resolve([]),
      journal: async () =>
        await Promise.resolve({ state: "available", damagedJobIds: [] }),
      setJournalAside:
        vi.fn<
          ContractRouterClient<typeof contract>["jobs"]["setJournalAside"]
        >(),
    },
  };
  const utils = createTanstackQueryUtils(client);
  const queryClient = new QueryClient();
  const view = (diagnosis: CodexDiagnosis | undefined) => (
    <QueryClientProvider client={queryClient}>
      <JobQueue
        view="generate"
        jobs={utils.jobs}
        styles={styles}
        editing={emptyEditing}
        projectId="77777777-7777-4777-8777-777777777777"
        diagnosis={diagnosis}
        generationRecords={generationRecords}
      />
    </QueryClientProvider>
  );
  return { start, view };
}

type JobsClient = ContractRouterClient<typeof contract>["jobs"];

function renderJobs(
  overrides: Partial<JobsClient>,
  projectId = "77777777-7777-4777-8777-777777777777",
  diagnosis?: CodexDiagnosis,
  editing = emptyEditing,
  options?: Pick<
    Parameters<typeof JobQueue>[0],
    | "reviewRequest"
    | "openReference"
    | "generationRecords"
    | "renderCandidateApproval"
    | "renderCandidateTools"
  > & { view?: "generate" }
) {
  const client: Pick<ContractRouterClient<typeof contract>, "jobs"> = {
    jobs: {
      cancel: vi.fn<JobsClient["cancel"]>(),
      usageLimit: async () => await Promise.resolve({ state: "available" }),
      recheckUsageLimit: vi.fn<JobsClient["recheckUsageLimit"]>(),
      continueAfterLimit: vi.fn<JobsClient["continueAfterLimit"]>(),
      start: vi.fn<JobsClient["start"]>(),
      retry: vi.fn<JobsClient["retry"]>(),
      referencePreview: async () =>
        await Promise.resolve("data:image/png;base64,fixture"),
      clipPreview: vi.fn<JobsClient["clipPreview"]>(),
      editClipReview: vi.fn<JobsClient["editClipReview"]>(),
      preview: vi
        .fn<JobsClient["preview"]>()
        .mockResolvedValue("data:image/png;base64,AAAA"),
      list: async () => await Promise.resolve([]),
      journal: async () =>
        await Promise.resolve({ state: "available", damagedJobIds: [] }),
      setJournalAside: vi.fn<JobsClient["setJournalAside"]>(),
      ...overrides,
    },
  };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <JobQueue
        view="jobs"
        jobs={createTanstackQueryUtils(client).jobs}
        styles={emptyStyles}
        editing={editing}
        projectId={projectId}
        diagnosis={diagnosis}
        {...options}
      />
    </QueryClientProvider>
  );
}

async function openJob() {
  const rail = await screen.findByRole("navigation", {
    name: "Generation jobs",
  });
  const [row] = await within(rail).findAllByRole("button", {
    name: /J-2222/u,
  });
  if (row === undefined) {
    throw new Error("Expected a job row");
  }
  fireEvent.click(row);
}

async function focusedName(value: string) {
  await waitFor(() => {
    expect(document.activeElement).toBe(screen.getByDisplayValue(value));
  });
}

function factValues(list: HTMLElement) {
  return within(list)
    .getAllByRole("listitem")
    .map((item) => item.querySelector("strong")?.textContent ?? "");
}

function unsentJob(paused = true) {
  return jobSchema.parse({
    ...examples.job,
    slots: [1, 2, 3].map((ordinal) => ({
      id: crypto.randomUUID(),
      ordinal,
      status: "waiting",
      retryEligible: false,
      attempts: [],
    })),
    verifiedCount: 0,
    paused,
  });
}

const continueName = "Continue · send 3 requests";

describe("Job Queue", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("reviews a saved motion candidate offline and inspects a pose by keyboard", async () => {
    onlineManager.setOnline(false);
    const clip: ClipPreview = {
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
    };
    const clipPreview = vi
      .fn<JobsClient["clipPreview"]>()
      .mockResolvedValue(clip);
    const editClipReview = vi
      .fn<JobsClient["editClipReview"]>()
      .mockResolvedValue({
        ...clip,
        keyframes: [false, false, true, false],
      });
    renderJobs(
      {
        clipPreview,
        editClipReview,
      },
      motion.request.projectId,
      verifiedDiagnosis,
      emptyEditing,
      {
        generationRecords: [
          {
            resultId: motion.previewInput.resultId,
            sourceId: motion.previewInput.resultId,
            imagePath: "assets/clip/source.png",
            recordPath: "assets/clip/source.generation.json",
            clip: { jobId: motion.previewInput.jobId, title: "Walk" },
          },
        ],
      }
    );
    const saved = screen.getByRole("button", {
      name: "Review saved clip Walk",
    });
    saved.focus();
    await userEvent.keyboard("{Enter}");
    const candidate = await screen.findByRole("region", {
      name: "Clip candidate review",
    });
    await expect(
      within(candidate).findByText("4 source poses · 8 playback cells")
    ).resolves.toBeTruthy();
    const sheet = within(candidate).getByRole("button", {
      name: "Source sheet",
    });
    sheet.focus();
    await userEvent.keyboard("{Enter}");
    expect(
      within(candidate).getByRole("img", {
        name: "Source sheet with four cell boundaries",
      })
    ).toBeTruthy();
    const thirdPose = within(candidate).getByRole("button", {
      name: "Inspect pose 3",
    });
    thirdPose.focus();
    await userEvent.keyboard("{Enter}");
    expect(
      within(candidate).getByRole("img", { name: "Playback pose 3" })
    ).toBeTruthy();
    expect(
      within(candidate).getByRole("button", { name: "Play clip" })
    ).toBeTruthy();
    const keyframe = within(candidate).getByRole("button", {
      name: "Set as keyframe",
    });
    keyframe.focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => {
      expect(keyframe.getAttribute("aria-pressed")).toBe("true");
    });
    expect(editClipReview.mock.calls[0]?.[0].action).toStrictEqual({
      type: "setKeyframe",
      pose: 2,
      selected: true,
    });
  });

  it("shows a clip's real steps while drawing and confirms before cancelling", async () => {
    const revisionId = motion.request.referenceRevisionId;
    const [slot] = examples.job.slots;
    const [attempt] = slot?.attempts ?? [];
    const drawingJob = (cancelRequested: boolean) =>
      jobSchema.parse({
        ...examples.job,
        request: motion.request,
        verifiedCount: 0,
        succeededCount: 0,
        canCancel: true,
        cancelRequested,
        slots: [
          {
            ...slot,
            status: "running",
            attempts: [
              {
                ...attempt,
                candidate: null,
                terminal: null,
                artifactInvalid: false,
              },
            ],
          },
        ],
      });
    let job = drawingJob(false);
    const cancel = vi.fn<JobsClient["cancel"]>(async () => {
      job = drawingJob(true);
      return await Promise.resolve(job);
    });
    const openReference = vi.fn<(id: string) => void>();
    renderJobs(
      { list: async () => await Promise.resolve([job]), cancel },
      motion.request.projectId,
      verifiedDiagnosis,
      emptyEditing,
      {
        reviewRequest: { jobId: job.id, mode: "review" },
        openReference,
        generationRecords: [
          {
            resultId: "44444444-4444-4444-8444-444444444444",
            sourceId: "44444444-4444-4444-8444-444444444444",
            imagePath: "assets/knight/revision.png",
            recordPath: "assets/knight/revision.json",
            assetName: "Knight",
            activeRevision: true,
            approvedRevision: {
              assetId: "a1111111-1111-4111-8111-111111111111",
              revisionId,
              sourceId: "44444444-4444-4444-8444-444444444444",
              sha256: "a".repeat(64),
            },
            revisionResult: {
              resultId: "44444444-4444-4444-8444-444444444444",
              sourceId: "44444444-4444-4444-8444-444444444444",
              imagePath: "assets/knight/revision.png",
              recordPath: "assets/knight/revision.json",
              hasAlpha: true,
              width: 64,
              height: 64,
              sha256: "a".repeat(64),
            },
          },
        ],
      }
    );
    const drawing = await screen.findByRole("region", {
      name: "Drawing the clip",
    });
    const steps = within(drawing).getByRole("list", {
      name: "Clip generation steps",
    });
    const shown = () => ({
      progress: within(drawing)
        .getByRole("progressbar")
        .getAttribute("aria-valuenow"),
      steps: within(steps)
        .getAllByRole("listitem")
        .slice(0, 2)
        .map((item) => [item.textContent, item.getAttribute("aria-current")]),
    });
    expect(shown()).toStrictEqual({
      progress: "1",
      steps: [
        ["Sent Knight A-A111/R1 and Walkdone", null],
        ["Drawing the sprite sheetnow", "step"],
      ],
    });
    fireEvent.click(screen.getByRole("button", { name: "Overview" }));
    expect(openReference).toHaveBeenCalledWith(revisionId);

    fireEvent.click(within(drawing).getByRole("button", { name: "Cancel" }));
    expect(cancel).not.toHaveBeenCalled();
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Cancel J-2222",
      })
    );
    await expect(
      within(drawing).findByRole("progressbar", { name: "Cancelling" })
    ).resolves.toBeTruthy();
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("shows the rejected sheet and explains why it has no playback", async () => {
    const job = jobSchema.parse({
      ...examples.job,
      request: motion.request,
      canCancel: false,
      succeededCount: 1,
      slots: examples.job.slots.map((slot) => ({
        ...slot,
        status: "succeeded",
        attempts: slot.attempts.map((attempt) => ({
          ...attempt,
          terminal: "completed",
        })),
      })),
    });
    renderJobs(
      {
        list: async () => await Promise.resolve([job]),
        clipPreview: vi
          .fn<JobsClient["clipPreview"]>()
          .mockRejectedValue(new ORPCError("CLIP_SHEET_INVALID")),
      },
      motion.request.projectId,
      verifiedDiagnosis,
      emptyEditing,
      { reviewRequest: { jobId: job.id, mode: "review" } }
    );
    const review = await screen.findByRole("region", {
      name: "Clip candidate review",
    });
    const alert = await within(review).findByRole("alert");
    expect(alert.textContent).toContain(
      "The sheet could not be split into four complete poses."
    );
    await expect(
      within(review).findByRole("img", {
        name: "Source sheet with four cell boundaries",
      })
    ).resolves.toBeTruthy();
    expect(
      within(review).queryByRole("button", { name: "Pause clip" })
    ).toBeNull();
    expect(screen.getByText("Can’t use")).toBeTruthy();
  });

  it("continues every unsent slot of a paused job with one click", async () => {
    let job = unsentJob();
    const resume = vi.fn<JobsClient["continueAfterLimit"]>(async () => {
      job = unsentJob(false);
      return await Promise.resolve({ state: "available" });
    });
    renderJobs(
      {
        list: async () => await Promise.resolve([job]),
        continueAfterLimit: resume,
      },
      undefined,
      verifiedDiagnosis
    );
    await screen.findByText("3 slots were not sent");
    expect(
      screen.getByText("Waiting in J-2222. No AI request was used.")
    ).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: continueName }));
    await screen.findByText("3 queued");
    expect(screen.queryByText("3 slots were not sent")).toBeNull();
    expect(resume).toHaveBeenCalledOnce();
    expect(resume.mock.calls[0]?.[0]).toStrictEqual({
      projectId: "77777777-7777-4777-8777-777777777777",
    });
  });

  it("describes a paused job as waiting, not queued", async () => {
    renderJobs(
      { list: async () => await Promise.resolve([unsentJob()]) },
      undefined,
      verifiedDiagnosis
    );
    await screen.findByText("3 waiting");
    await openJob();
    expect(screen.getByText("3 slots were not sent")).toBeDefined();
    expect(screen.getByRole("button", { name: continueName })).toBeDefined();
    expect(
      screen.getByText(
        "Not sent. Choose Continue to send it. No AI request used so far."
      )
    ).toBeDefined();
    expect(screen.getAllByText("Waiting · not sent")).toHaveLength(3);
    expect(screen.queryByText(/queued/iu)).toBeNull();
  });

  it("says a paused job was not sent on the Generate stage", async () => {
    renderJobs(
      { list: async () => await Promise.resolve([unsentJob()]) },
      undefined,
      verifiedDiagnosis,
      emptyEditing,
      { view: "generate" }
    );
    await screen.findByText("Open Jobs and choose Continue to send.");
    expect(screen.getByText("3 slots not sent")).toBeDefined();
    expect(screen.getAllByText("not sent")).toHaveLength(3);
    expect(screen.queryByText("Waiting for first candidate")).toBeNull();
  });

  it("offers no Continue for slots that are still queued", async () => {
    renderJobs(
      { list: async () => await Promise.resolve([unsentJob(false)]) },
      undefined,
      verifiedDiagnosis
    );
    await screen.findByText("3 queued");
    expect(screen.queryByRole("region", { name: "Job notice" })).toBeNull();
    await openJob();
    expect(screen.queryByRole("region", { name: "Job notice" })).toBeNull();
  });

  it("asks for a connection recheck before unsent slots can continue", async () => {
    renderJobs({ list: async () => await Promise.resolve([unsentJob()]) });
    await screen.findByText(
      "Waiting in J-2222. No AI request was used. Recheck the AI Connection first."
    );
    expect(screen.getByRole("button", { name: continueName })).toHaveProperty(
      "disabled",
      true
    );
  });

  it("shows only the usage limit while it blocks unsent slots", async () => {
    renderJobs(
      {
        list: async () => await Promise.resolve([unsentJob()]),
        usageLimit: async () =>
          await Promise.resolve({ state: "blocked", resetsAt: null }),
      },
      undefined,
      verifiedDiagnosis
    );
    await screen.findByText("AI usage limit reached");
    await openJob();
    expect(screen.getByRole("button", { name: "Recheck" })).toBeDefined();
    expect(screen.queryByText(/were not sent/u)).toBeNull();
    expect(screen.queryByRole("button", { name: continueName })).toBeNull();
  });

  it("reports a failed Continue and hides it once usage can't be read", async () => {
    let readable = true;
    renderJobs(
      {
        list: async () => await Promise.resolve([unsentJob()]),
        usageLimit: async () => {
          if (!readable) {
            throw new Error("unreadable");
          }
          return await Promise.resolve({ state: "available" });
        },
        continueAfterLimit: vi
          .fn<JobsClient["continueAfterLimit"]>()
          .mockRejectedValue(new Error("refused")),
      },
      undefined,
      verifiedDiagnosis
    );
    const button = await screen.findByRole("button", { name: continueName });
    fireEvent.click(button);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Could not verify usage limit status.");
    await waitFor(() => {
      expect(button).toHaveProperty("disabled", false);
    });
    readable = false;
    fireEvent.click(button);
    await waitFor(() => {
      expect(screen.queryByText("3 slots were not sent")).toBeNull();
    });
  });

  it("keeps saved jobs available while reporting that AI requests require a connection", async () => {
    onlineManager.setOnline(false);
    const job = jobSchema.parse(examples.job);
    renderJobs(
      { list: async () => await Promise.resolve([job]) },
      job.request.projectId,
      verifiedDiagnosis
    );
    const requests = await screen.findByRole("region", { name: "AI requests" });
    expect(requests.textContent).toContain("sent from this device");
    expect(
      within(requests).queryByText("AI is available. No usage limit reported.")
    ).toBeNull();
    await openJob();
    expect(
      screen.getAllByText(
        "Offline. Generation and AI Edit require a connection."
      ).length
    ).toBeGreaterThan(0);
  });

  it("lists native limits and local preparation separately without selectable native parameters", async () => {
    const { view } = generationQueue();
    render(view(verifiedDiagnosis));
    await screen.findByRole("heading", { name: "Stage" });
    const details = screen.getByRole("button", { name: "What's sent" });
    expect(details).toHaveProperty("ariaExpanded", "false");
    fireEvent.click(details);
    const capabilities = await screen.findByRole("dialog", {
      name: "Before you spend",
    });
    const descriptions = [
      "Native controls unavailable",
      "Quality",
      "Exact source size",
      "Mask",
      "Partial images",
      "Seed",
      "Target Size",
      "32 × 32",
      "Alpha cleanup",
      "Reference image",
    ];
    expect({
      missing: descriptions.filter(
        (label) => !capabilities.textContent.includes(label)
      ),
      selectableNativeControls: screen.queryAllByLabelText(
        /Quality|Exact source size|Mask|Partial images|AI seed/u
      ).length,
    }).toStrictEqual({ missing: [], selectableNativeControls: 0 });
  });

  it("distinguishes matrix support from first-turn and current session evidence", async () => {
    const { start, view } = generationQueue();
    const { rerender } = render(
      view({ ...verifiedDiagnosis, imageToolStatus: "unknown" })
    );
    await screen.findByRole("heading", { name: "Stage" });
    const prompt = screen.getByRole("textbox", { name: "Prompt" });
    fireEvent.change(prompt, { target: { value: "Knight" } });
    const button = screen.getByRole<HTMLButtonElement>("button", {
      name: /^Generate 4 candidates$/u,
    });
    fireEvent.click(screen.getByRole("button", { name: "What's sent" }));
    const controls = await screen.findByRole("dialog", {
      name: "Before you spend",
    });
    await waitFor(() => {
      expect(button).toHaveProperty("disabled", false);
    });
    const scenarios: [CodexDiagnosis | undefined, string, boolean][] = [
      [
        { ...verifiedDiagnosis, imageToolStatus: "unknown" },
        "The first request of each session also checks the image tool.",
        false,
      ],
      [
        verifiedDiagnosis,
        "Image tool verified in this session. Individual turns may still fail.",
        false,
      ],
      [
        { ...verifiedDiagnosis, imageToolStatus: "unavailable" },
        "Image generation unavailable in this session.",
        true,
      ],
      [
        { ...verifiedDiagnosis, imageGenerationCapability: false },
        "Image generation unavailable in this session.",
        true,
      ],
      [
        {
          ...verifiedDiagnosis,
          capabilityCheckFailed: true,
          imageGenerationCapability: null,
        },
        "Codex is not ready. Check AI Connection.",
        true,
      ],
      [
        { ...verifiedDiagnosis, status: "apiKeySession" },
        "Codex is not ready. Check AI Connection.",
        true,
      ],
      [undefined, "Codex is not ready. Check AI Connection.", true],
    ];
    for (const [diagnosis, message, disabled] of scenarios) {
      rerender(view(diagnosis));
      expect(within(controls).getByText(message)).toBeTruthy();
      expect(button.disabled).toBe(disabled);
    }
    expect(prompt).toHaveProperty("value", "Knight");
    expect(start).not.toHaveBeenCalled();
  });

  it("selects Alevli explicitly, blocks conflicting inputs, and restores independent HD, Reference and Palette when Off", async () => {
    const palette = {
      ...paletteExamples.palette,
      id: profileExamples.styleProfile.paletteId,
    };
    const independent = {
      ...palette,
      id: paletteExamples.palette.id,
      name: "Independent",
    };
    const profile: StyleProfile = {
      ...profileExamples.styleProfile,
      artType: "pixelArt",
    };
    const styles = createTanstackQueryUtils<
      Pick<
        ContractRouterClient<typeof contract>["styles"],
        "getStyleProfile" | "listPalettes"
      >
    >({
      getStyleProfile: async () => await Promise.resolve(profile),
      listPalettes: async () =>
        await Promise.resolve({
          palettes: [palette, independent],
          damaged: [],
        }),
    });
    const { start, view } = generationQueue(
      [
        {
          resultId: "c44f290b-d0ab-492a-a2fa-1153cc773bcf",
          sourceId: profileExamples.styleProfile.reference.sourceId,
          imagePath: "assets/knight/revision.png",
          recordPath: "assets/knight/revision.generation.json",
          approvedRevision: profileExamples.styleProfile.reference,
        },
      ],
      undefined,
      styles
    );
    start.mockResolvedValue(jobSchema.parse(examples.job));
    render(view(verifiedDiagnosis));
    await screen.findByRole("option", { name: "Alevli" });
    const choice = screen.getByLabelText<HTMLSelectElement>(
      "Style Profile for this job"
    );
    const initialChoice = choice.value;
    fireEvent.change(screen.getByLabelText("Prompt"), {
      target: { value: "Knight" },
    });
    fireEvent.click(screen.getByRole("button", { name: "HD" }));
    fireEvent.click(screen.getByRole("button", { name: "From reference" }));
    const reference = screen.getByLabelText(
      "Approved Revision Reference (optional)"
    );
    const paletteChoice = screen.getByLabelText(
      "Independent Palette (optional)"
    );
    fireEvent.change(reference, {
      target: { value: profileExamples.styleProfile.reference.revisionId },
    });
    fireEvent.change(paletteChoice, { target: { value: independent.id } });
    fireEvent.change(choice, { target: { value: profile.id } });
    await screen.findByText(/Choose one Reference/u);
    await screen.findByText(/Choose one Palette:/u);
    const generate = screen.getByRole<HTMLButtonElement>("button", {
      name: /^Generate 4 candidates$/u,
    });
    const blocked = generate.disabled;
    fireEvent.change(reference, { target: { value: "" } });
    fireEvent.change(paletteChoice, { target: { value: "" } });
    expect(
      screen.getByLabelText("Approved Revision Reference (optional)")
    ).toHaveProperty("value", "");
    expect(
      screen.queryByLabelText("Independent Palette (optional)")
    ).toBeNull();
    await screen.findByText(/From the Style Profile/u);
    await screen.findByRole("img", { name: "Selected approved Revision" });
    const activeArt = screen.getByRole<HTMLButtonElement>("button", {
      name: "Pixel art",
    });
    expect({
      initialChoice,
      blocked,
      artType: activeArt.getAttribute("aria-pressed"),
      artTypeDisabled: activeArt.disabled,
      locked:
        screen
          .getByRole("switch", { name: "Profile Palette Lock" })
          .getAttribute("aria-checked") === "true",
    }).toStrictEqual({
      initialChoice: "",
      blocked: true,
      artType: "true",
      artTypeDisabled: true,
      locked: true,
    });
    fireEvent.click(generate);
    await waitFor(() => {
      expect(start).toHaveBeenCalledOnce();
    });
    const onInput = start.mock.calls[0]?.[0];
    await waitFor(() => {
      expect(choice).toHaveProperty("disabled", false);
    });
    fireEvent.change(choice, { target: { value: "" } });
    expect({
      artType: screen
        .getByRole("button", { name: "HD" })
        .getAttribute("aria-pressed"),
      rules: screen.queryByText(/Warm outlines/u),
      palette: screen.queryByText(/Profile Palette: Ember/u),
      preview: screen.queryByRole("img", {
        name: "Selected approved Revision",
      }),
    }).toStrictEqual({
      artType: "true",
      rules: null,
      palette: null,
      preview: null,
    });
    fireEvent.change(
      screen.getByLabelText("Approved Revision Reference (optional)"),
      {
        target: { value: profileExamples.styleProfile.reference.revisionId },
      }
    );
    fireEvent.change(screen.getByLabelText("Independent Palette (optional)"), {
      target: { value: independent.id },
    });
    await screen.findByRole("img", { name: "Selected approved Revision" });
    fireEvent.click(
      screen.getByRole("switch", { name: "Independent Palette Lock" })
    );
    fireEvent.click(generate);
    await waitFor(() => {
      expect(
        start.mock.calls.map(([input]) => ({
          profileId: input.styleProfileId,
          reference: input.referenceRevisionId,
          palette: input.paletteId,
          lock: input.paletteLock,
          settings: input.settings,
          differentRequest: input.requestId !== onInput?.requestId,
        }))
      ).toStrictEqual([
        {
          profileId: profile.id,
          reference: undefined,
          palette: undefined,
          lock: undefined,
          settings: {
            artType: "pixelArt",
            targetSize: { width: 32, height: 32 },
            grid: "auto",
            transparentBackground: true,
          },
          differentRequest: false,
        },
        {
          profileId: undefined,
          reference: profileExamples.styleProfile.reference.revisionId,
          palette: independent.id,
          lock: true,
          settings: {
            artType: "hd",
            targetSize: null,
            grid: "none",
            transparentBackground: true,
          },
          differentRequest: true,
        },
      ]);
    });
  });

  it("clears a Pixel art profile's independent Palette Lock when returning to HD", async () => {
    const profile: StyleProfile = {
      ...profileExamples.styleProfile,
      artType: "pixelArt",
      paletteId: null,
      paletteLock: false,
      reference: null,
    };
    const { palette } = paletteExamples;
    const styles = createTanstackQueryUtils<
      Pick<
        ContractRouterClient<typeof contract>["styles"],
        "getStyleProfile" | "listPalettes"
      >
    >({
      getStyleProfile: async () => await Promise.resolve(profile),
      listPalettes: async () =>
        await Promise.resolve({ palettes: [palette], damaged: [] }),
    });
    const { start, view } = generationQueue([], undefined, styles);
    start.mockResolvedValue(jobSchema.parse(examples.job));
    render(view(verifiedDiagnosis));
    await screen.findByRole("option", { name: profile.name });
    fireEvent.click(screen.getByRole("button", { name: "HD" }));
    const choice = screen.getByLabelText("Style Profile for this job");
    fireEvent.change(choice, { target: { value: profile.id } });
    const paletteChoice = screen.getByLabelText(
      "Independent Palette (optional)"
    );
    fireEvent.change(paletteChoice, { target: { value: palette.id } });
    const lock = screen.getByRole("switch", {
      name: "Independent Palette Lock",
    });
    fireEvent.click(lock);
    expect(lock.getAttribute("aria-checked")).toBe("true");
    fireEvent.change(choice, { target: { value: "" } });
    expect(paletteChoice).toHaveProperty("value", "");
    expect(lock.getAttribute("aria-checked")).toBe("false");
    fireEvent.change(screen.getByLabelText("Prompt"), {
      target: { value: "HD knight" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Generate 4 candidates" })
    );
    await waitFor(() => {
      expect(start).toHaveBeenCalledOnce();
    });
    expect(start.mock.calls[0]?.[0]).toMatchObject({
      settings: { artType: "hd" },
    });
    expect(start.mock.calls[0]?.[0]).not.toHaveProperty("paletteLock");
  });

  it("selects only an approved Revision and removes the reference from the next request", async () => {
    const revisionId = "ad5076db-896d-45ba-aa7d-8cf6c54c1f83";
    const approved = {
      resultId: "c44f290b-d0ab-492a-a2fa-1153cc773bcf",
      sourceId: "b85a670f-ae81-4c1d-99e9-51fe8ea47abc",
      imagePath: "assets/knight/revision.png",
      recordPath: "assets/knight/revision.generation.json",
    };
    const { start, view } = generationQueue([
      {
        ...approved,
        approvedRevision: {
          revisionId,
          sourceId: approved.sourceId,
          assetId: "81ca6336-3809-4716-a15d-1eaa75f5fe6b",
          sha256:
            "df3c2d652594b5c0cc3756a99cd20c101a859483fd5881abf5ea04ebcc515d46",
        },
      },
      {
        ...approved,
        resultId: "11111111-1111-4111-8111-111111111111",
        imagePath: "assets/candidate.png",
      },
    ]);
    start.mockRejectedValue(new Error("No acknowledgement"));
    render(view(verifiedDiagnosis));
    await screen.findByRole("heading", { name: "Stage" });
    fireEvent.click(screen.getByRole("button", { name: "From reference" }));
    const select = screen.getByLabelText(
      "Approved Revision Reference (optional)"
    );
    expect(within(select).getAllByRole("option")).toHaveLength(2);
    fireEvent.change(select, { target: { value: revisionId } });
    await screen.findByRole("img", { name: "Selected approved Revision" });
    fireEvent.change(screen.getByLabelText("Prompt"), {
      target: { value: "New pose" },
    });
    const generate = screen.getByRole("button", {
      name: /^Generate 4 candidates$/u,
    });
    fireEvent.click(generate);
    await screen.findByRole("alert");
    expect(start.mock.calls[0]?.[0]).toMatchObject({
      referenceRevisionId: revisionId,
    });
    fireEvent.click(screen.getByRole("button", { name: "Text only" }));
    expect(
      screen.queryByRole("img", { name: "Selected approved Revision" })
    ).toBeNull();
    fireEvent.click(generate);
    await waitFor(() => {
      expect(start).toHaveBeenCalledTimes(2);
    });
    expect(start.mock.calls[1]?.[0]).not.toHaveProperty("referenceRevisionId");
    expect(start.mock.calls[1]?.[0].requestId).not.toBe(
      start.mock.calls[0]?.[0].requestId
    );
  });

  it("blocks both button and form submission until a selected Reference is verified", async () => {
    const revisionId = "ad5076db-896d-45ba-aa7d-8cf6c54c1f83";
    const pending = Promise.withResolvers<string>();
    const { start, view } = generationQueue(
      [
        {
          resultId: "c44f290b-d0ab-492a-a2fa-1153cc773bcf",
          sourceId: "b85a670f-ae81-4c1d-99e9-51fe8ea47abc",
          imagePath: "assets/chest/revision.png",
          recordPath: "assets/chest/revision.generation.json",
          approvedRevision: {
            revisionId,
            sourceId: "b85a670f-ae81-4c1d-99e9-51fe8ea47abc",
            assetId: "81ca6336-3809-4716-a15d-1eaa75f5fe6b",
            sha256:
              "df3c2d652594b5c0cc3756a99cd20c101a859483fd5881abf5ea04ebcc515d46",
          },
        },
      ],
      async () => await pending.promise
    );
    start.mockRejectedValue(new Error("No acknowledgement"));
    render(view(verifiedDiagnosis));
    await screen.findByRole("heading", { name: "Stage" });
    const prompt = screen.getByLabelText("Prompt");
    fireEvent.change(prompt, { target: { value: "Open the chest" } });
    fireEvent.click(screen.getByRole("button", { name: "From reference" }));
    const select = screen.getByLabelText(
      "Approved Revision Reference (optional)"
    );
    const generate = screen.getByRole<HTMLButtonElement>("button", {
      name: /^Generate 4 candidates$/u,
    });
    const initiallyDisabled = generate.disabled;
    fireEvent.change(select, { target: { value: revisionId } });
    await screen.findByText("Loading Reference…");
    const form = prompt.closest("form");
    if (!form) {
      throw new Error("Expected generation form");
    }
    const blockedWhileLoading = generate.disabled;
    fireEvent.submit(form);
    pending.reject(new Error("Revision unavailable"));
    await screen.findByRole("alert");
    const blockedWhenUnavailable = generate.disabled;
    fireEvent.submit(form);
    expect({
      initiallyDisabled,
      blockedWhileLoading,
      blockedWhenUnavailable,
      submissions: start.mock.calls.length,
    }).toStrictEqual({
      initiallyDisabled: true,
      blockedWhileLoading: true,
      blockedWhenUnavailable: true,
      submissions: 0,
    });
    fireEvent.click(screen.getByRole("button", { name: "Text only" }));
    await waitFor(() => {
      expect(generate.disabled).toBeFalsy();
    });
    fireEvent.submit(form);
    await waitFor(() => {
      expect(start).toHaveBeenCalledOnce();
    });
    expect(start.mock.calls[0]?.[0]).not.toHaveProperty("referenceRevisionId");
  });

  it("submits selected local preparation settings and reuses a request ID only for identical inputs", async () => {
    const { start, view } = generationQueue();
    start.mockRejectedValue(new Error("No acknowledgement"));
    render(view(verifiedDiagnosis));
    await screen.findByRole("heading", { name: "Stage" });
    fireEvent.change(screen.getByLabelText("Prompt"), {
      target: { value: "A creature" },
    });
    fireEvent.click(screen.getByRole("button", { name: "W×H" }));
    fireEvent.change(screen.getByLabelText("Target width"), {
      target: { value: "64" },
    });
    const generate = screen.getByRole<HTMLButtonElement>("button", {
      name: /^Generate 4 candidates$/u,
    });
    await waitFor(() => {
      if (generate.disabled) {
        throw new Error("Generation is not ready for submission");
      }
    });
    fireEvent.click(generate);
    await screen.findByRole("alert");
    expect(start.mock.calls[0]?.[0]).toMatchObject({
      prompt: "A creature",
      candidateCount: 4,
      settings: {
        artType: "pixelArt",
        targetSize: { width: 64, height: 32 },
        grid: "auto",
        transparentBackground: true,
      },
    });
    fireEvent.click(generate);
    await waitFor(() => {
      const first = start.mock.calls[0]?.[0];
      expect(start.mock.calls.map(([input]) => input)).toStrictEqual([
        first,
        first,
      ]);
    });
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "HD" }));
    fireEvent.click(generate);
    await waitFor(() => {
      expect({
        calls: start.mock.calls.length,
        usesNewRequestId:
          start.mock.calls[2]?.[0].requestId !==
          start.mock.calls[0]?.[0].requestId,
        settings: start.mock.calls[2]?.[0].settings,
      }).toStrictEqual({
        calls: 3,
        usesNewRequestId: true,
        settings: {
          artType: "hd",
          targetSize: null,
          grid: "none",
          transparentBackground: true,
        },
      });
    });
  });

  it.each([false, true])(
    "shows verified candidate and independent pending terminal without claiming success (persistence failure: %s)",
    async (failed) => {
      const job = jobSchema.parse({
        ...examples.job,
        persistenceFailure: failed
          ? {
              error: "ARTIFACT_UNAVAILABLE",
              slotId: examples.retryInput.slotId,
              attemptId: examples.retryInput.attemptId,
              retrying: false,
            }
          : null,
      });
      renderJobs({ list: async () => await Promise.resolve([job]) });
      await openJob();
      expect(screen.queryByText("1/1 done")).toBeNull();
      expect(screen.getByText("S1 finishing")).toBeDefined();
      const facts = await screen.findByRole("list", { name: "Slot facts" });
      const alert = screen
        .queryAllByRole("alert")
        .find((node) => node.textContent.includes(job.id));
      expect({
        facts: factValues(facts),
        slotCorrelated:
          alert?.textContent.includes(examples.retryInput.slotId) ?? false,
        attemptCorrelated:
          alert?.textContent.includes(examples.retryInput.attemptId) ?? false,
        canCancel:
          screen.queryByRole("button", { name: "Cancel job" }) !== null,
        canRetry: screen.queryByRole("button", { name: /^Retry S/u }) !== null,
      }).toStrictEqual({
        facts: ["Checked · 2 × 2", "Still open", "Pending · review result"],
        slotCorrelated: failed,
        attemptCorrelated: failed,
        canCancel: true,
        canRetry: false,
      });
    }
  );

  it("keeps the Candidate and says that the app retries while the journal is locked", async () => {
    const locked = jobSchema.parse({
      ...examples.job,
      persistenceFailure: {
        error: "JOURNAL_UNAVAILABLE",
        slotId: examples.retryInput.slotId,
        attemptId: examples.retryInput.attemptId,
        retrying: true,
      },
    });
    renderJobs({ list: async () => await Promise.resolve([locked]) });
    await openJob();
    const alert = screen
      .getAllByRole("alert")
      .find((node) => node.textContent.includes(locked.id));
    expect(alert?.textContent).toContain(
      "The job journal can't be saved right now. Checked PNGs are safe in the project."
    );
    expect(alert?.textContent).not.toContain("Cancel the job");
    expect(screen.queryByRole("button", { name: /^Retry S/u })).toBeNull();
    // Fast polling lets the notice go away once the app has saved the job.
    expect(hasActiveJobs([locked], { state: "available" })).toBeTruthy();
  });

  it("opens a requested review on the first unapproved candidate", async () => {
    const original = jobSchema.parse(examples.job);
    const [first] = original.slots;
    const attempt = first?.attempts[0];
    if (first === undefined || !attempt?.candidate) {
      throw new Error("Expected a candidate fixture");
    }
    const approved = attempt.candidate;
    const job = jobSchema.parse({
      ...original,
      request: { ...original.request, candidateCount: 3 },
      slots: [1, 2, 3].map((ordinal) => ({
        ...first,
        id: ordinal === 1 ? first.id : crypto.randomUUID(),
        ordinal,
        status: "succeeded",
        attempts: [
          {
            ...attempt,
            id: ordinal === 1 ? attempt.id : crypto.randomUUID(),
            candidate: {
              ...approved,
              resultId: ordinal === 1 ? approved.resultId : crypto.randomUUID(),
            },
            terminal: "completed",
          },
        ],
      })),
      verifiedCount: 3,
      succeededCount: 3,
      canCancel: false,
    });
    renderJobs(
      { list: async () => await Promise.resolve([job]) },
      job.request.projectId,
      verifiedDiagnosis,
      emptyEditing,
      {
        reviewRequest: { jobId: job.id, mode: "review" },
        generationRecords: [
          {
            ...approved,
            resultId: crypto.randomUUID(),
            approvedCandidateResultId: approved.resultId,
            assetName: "Knight",
          },
        ],
      }
    );
    const review = await screen.findByRole("region", {
      name: "Candidate review",
    });
    expect(
      within(review).getByRole("button", { name: "Compare" })
    ).toHaveProperty("ariaPressed", "true");
    expect(
      within(review).getByRole("button", { name: "Slot 2" })
    ).toHaveProperty("ariaPressed", "true");
    expect(
      within(review).getByRole("button", {
        name: "Slot 1 · Approved · Knight",
      }).textContent
    ).toContain("Approved · Knight");
  });

  it("opens the next unapproved Candidate's approval once, prefilled and focused", async () => {
    const original = jobSchema.parse(examples.job);
    const [first] = original.slots;
    const attempt = first?.attempts[0];
    if (first === undefined || !attempt?.candidate) {
      throw new Error("Expected a candidate fixture");
    }
    const { candidate } = attempt;
    const job = jobSchema.parse({
      ...original,
      request: {
        ...original.request,
        prompt: "Lantern knight, facing left",
        candidateCount: 3,
        settings: {
          artType: "hd",
          targetSize: null,
          grid: "none",
          transparentBackground: true,
        },
      },
      slots: [1, 2, 3].map((ordinal) => ({
        ...first,
        id: crypto.randomUUID(),
        ordinal,
        status: "succeeded",
        attempts: [
          {
            ...attempt,
            id: crypto.randomUUID(),
            candidate: { ...candidate, resultId: crypto.randomUUID() },
            terminal: "completed",
          },
        ],
      })),
      verifiedCount: 3,
      succeededCount: 3,
      canCancel: false,
    });
    const approve = vi
      .fn<ContractRouterClient<typeof contract>["assets"]["approve"]>()
      .mockImplementation(
        async (input) =>
          await Promise.resolve({
            assetId: crypto.randomUUID(),
            revisionId: crypto.randomUUID(),
            candidateResultId: input.resultId,
            revision: { ...candidate, resultId: crypto.randomUUID() },
          })
      );
    const utils = createTanstackQueryUtils({
      assets: { approve },
      projects: {
        current: vi
          .fn<ContractRouterClient<typeof contract>["projects"]["current"]>()
          .mockResolvedValue(null),
      },
    });
    renderJobs(
      { list: async () => await Promise.resolve([job]) },
      job.request.projectId,
      verifiedDiagnosis,
      emptyEditing,
      {
        reviewRequest: { jobId: job.id, mode: "review" },
        generationRecords: [
          {
            ...candidate,
            resultId: crypto.randomUUID(),
            approvedCandidateResultId:
              job.slots[1]?.attempts[0]?.candidate?.resultId,
          },
        ],
        renderCandidateApproval: (
          reviewed,
          _selection,
          incompleteTurn,
          png,
          _reference,
          trigger
        ) => (
          <CandidateApproval
            {...trigger?.context}
            assets={utils.assets}
            projects={utils.projects}
            projectId={job.request.projectId}
            candidate={reviewed}
            png={png}
            incompleteTurn={incompleteTurn}
            triggerLabel={trigger?.label}
          />
        ),
      }
    );
    const user = userEvent.setup();
    // The trigger is disabled until the preview has loaded.
    const keep = await waitFor(() => {
      const button = screen.getByRole("button", { name: /^Keep C-/u });
      expect(button.hasAttribute("disabled")).toBeFalsy();
      return button;
    });
    await user.click(keep);
    await focusedName("Lantern knight 1");
    await user.keyboard("{Enter}");
    const next = await screen.findByRole("button", { name: "Next Candidate" });
    expect(document.activeElement).toBe(next);

    // Slot 2 is already approved, so the job continues with slot 3.
    await user.keyboard("{Enter}");
    await focusedName("Lantern knight 3");
    expect(approve).toHaveBeenCalledOnce();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Slot 1" }));
    await user.click(screen.getByRole("button", { name: "Slot 3" }));
    await screen.findByRole("button", { name: /^Keep C-/u });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("rejects a different Candidate and retries only the local preview", async () => {
    const result = gridPreviewResultSchema.parse({
      Ok: {
        ...gridExamples.previewMetadata,
        inputPng: "data:image/png;base64,AAAA",
        targetPng: "data:image/png;base64,BBBB",
      },
    });
    if (!("Ok" in result)) {
      throw new Error("Expected a grid preview");
    }
    const previewPixelGrid = vi
      .fn<
        ContractRouterClient<typeof contract>["editing"]["previewPixelGrid"]
      >()
      .mockResolvedValue(result.Ok);
    const retry = vi.fn<JobsClient["retry"]>();
    const job = jobSchema.parse(examples.job);
    renderJobs(
      { list: async () => await Promise.resolve([job]), retry },
      examples.retryInput.projectId,
      verifiedDiagnosis,
      createTanstackQueryUtils({
        inspectPixelGrid:
          vi.fn<
            ContractRouterClient<typeof contract>["editing"]["inspectPixelGrid"]
          >(),
        previewGridTarget:
          vi.fn<
            ContractRouterClient<
              typeof contract
            >["editing"]["previewGridTarget"]
          >(),
        previewPixelGrid,
      })
    );
    await openJob();
    fireEvent.click(await screen.findByRole("button", { name: /^Review C-/u }));
    const retryPreview = await screen.findByRole("button", {
      name: "Retry preview",
    });
    expect(screen.queryByRole("region", { name: "Prepared" })).toBeNull();
    const calls = previewPixelGrid.mock.calls.length;
    fireEvent.click(retryPreview);
    await waitFor(() => {
      expect(previewPixelGrid).toHaveBeenCalledTimes(calls + 1);
    });
    expect(retry).not.toHaveBeenCalled();
  });

  it("requests a new attempt only for the eligible slot and keeps the earlier candidate visible", async () => {
    const original = jobSchema.parse(examples.job);
    const [slot] = original.slots;
    if (slot === undefined || slot.attempts[0] === undefined) {
      throw new Error("Fixture must contain one slot and attempt");
    }
    const oldAttempt = { ...slot.attempts[0], terminal: "failed" as const };
    const failed = jobSchema.parse({
      ...original,
      slots: [
        {
          ...slot,
          status: "candidateTurnIncomplete",
          retryEligible: true,
          attempts: [oldAttempt],
        },
      ],
    });
    const pending = jobSchema.parse({
      ...failed,
      slots: [
        {
          ...slot,
          status: "running",
          retryEligible: false,
          attempts: [
            oldAttempt,
            {
              ...oldAttempt,
              id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
              terminal: null,
              candidate: null,
            },
          ],
        },
      ],
    });
    const retry = vi
      .fn<ContractRouterClient<typeof contract>["jobs"]["retry"]>()
      .mockResolvedValue(pending);
    const list = vi
      .fn<ContractRouterClient<typeof contract>["jobs"]["list"]>()
      .mockResolvedValueOnce([failed])
      .mockResolvedValue([pending]);
    renderJobs(
      { retry, list },
      examples.retryInput.projectId,
      verifiedDiagnosis
    );
    await openJob();
    const retryButton = await screen.findByRole("button", {
      name: /^Retry S1/u,
    });
    await waitFor(() => {
      expect(retryButton).toHaveProperty("disabled", false);
    });
    fireEvent.click(retryButton);
    await waitFor(() => {
      expect(retry).toHaveBeenCalledExactlyOnceWith(
        examples.retryInput,
        expect.anything()
      );
    });
    const tray = await screen.findByRole("button", { name: "Slot 1" });
    await waitFor(() => {
      expect(tray.textContent).toContain("Drawing…");
    });
    expect({
      retryHidden: screen.queryByRole("button", { name: /^Retry S1/u }),
      earlierCandidate: screen.queryAllByText(/C-5555/u).length > 0,
    }).toStrictEqual({ retryHidden: null, earlierCandidate: true });
    fireEvent.click(
      screen.getByRole("button", { name: /Review attempt 1 · C-5555/u })
    );
    const review = await screen.findByRole("region", {
      name: "Candidate review",
    });
    expect(review.dataset.resultId).toBe(oldAttempt.candidate?.resultId);
  });

  it("requests cancellation for the current job without hiding its verified result", async () => {
    const job = jobSchema.parse(examples.job);
    const requested = { ...job, cancelRequested: true };
    const cancel = vi
      .fn<ContractRouterClient<typeof contract>["jobs"]["cancel"]>()
      .mockResolvedValue(requested);
    renderJobs(
      {
        cancel,
        list: vi
          .fn<ContractRouterClient<typeof contract>["jobs"]["list"]>()
          .mockResolvedValueOnce([job])
          .mockResolvedValue([requested]),
      },
      examples.cancel.projectId
    );
    await openJob();
    const button = await screen.findByRole("button", { name: "Cancel job" });
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    const confirmation = await screen.findByRole("alertdialog");
    expect(cancel).not.toHaveBeenCalled();
    fireEvent.click(
      within(confirmation).getByRole("button", { name: /^Cancel J-/u })
    );
    await screen.findByRole("button", { name: "Cancelling…" });
    expect(cancel).toHaveBeenCalledWith(examples.cancel, expect.anything());
    expect(screen.getAllByText(/C-5555/u).length).toBeGreaterThan(0);
  });

  it.each([
    ["succeeded", "completed", true, false, ["Checked · 2 × 2", "Completed"]],
    [
      "candidateTurnIncomplete",
      "failed",
      true,
      false,
      ["Checked · 2 × 2", "Failed"],
    ],
    ["failed", "completed", false, false, ["Missing or invalid", "Completed"]],
    ["failed", "completed", false, true, ["Missing or invalid", "Completed"]],
    ["failed", "failed", false, false, ["Not available", "Failed"]],
    ["unknown", "unknown", false, false, ["Not available", "Outcome unknown"]],
    [
      "preparationFailed",
      "completed",
      true,
      false,
      [
        "Checked · 2 × 2",
        "Completed",
        "Processing budget exceeded · Source retained",
      ],
    ],
  ] as const)(
    "shows %s independently of the artifact (%s)",
    async (status, terminal, hasCandidate, artifactInvalid, expected) => {
      const sourceOnly = status === "preparationFailed";
      const original = jobSchema.parse(
        sourceOnly ? examples.styledJob : examples.job
      );
      const [slot] = original.slots;
      if (slot === undefined || slot.attempts[0] === undefined) {
        throw new Error("Fixture must contain one slot and attempt");
      }
      const job = jobSchema.parse({
        ...original,
        slots: [
          {
            ...slot,
            status,
            retryEligible: status !== "succeeded" && !sourceOnly,
            attempts: [
              {
                ...slot.attempts[0],
                terminal,
                candidate: hasCandidate ? slot.attempts[0].candidate : null,
                artifactInvalid,
              },
            ],
          },
        ],
        verifiedCount: hasCandidate && !sourceOnly ? 1 : 0,
        succeededCount: status === "succeeded" ? 1 : 0,
      });
      renderJobs(
        { list: async () => await Promise.resolve([job]) },
        undefined,
        undefined,
        undefined,
        { renderCandidateTools: () => null }
      );
      await openJob();
      await screen.findByRole("region", { name: "Job detail" });
      const inspector = within(
        screen.getByRole("complementary", { name: "Slot inspector" })
      );
      const facts = inspector.getByRole("list", { name: "Slot facts" });
      expect(
        screen.queryAllByRole("button", { name: /1 to review/u }).length > 0
      ).toBe(hasCandidate && !sourceOnly);
      expect({
        facts: factValues(facts).slice(0, expected.length),
        lockIntent:
          screen.queryAllByText(/Ember 16 · Palette Lock/u).length > 0,
        lockExplanation: inspector.queryByText(/Palette Lock did not finish/u)
          ?.textContent,
        openInEditor: inspector.queryByRole<HTMLButtonElement>("button", {
          name: "Open in Editor",
        })?.disabled,
        retryShown:
          screen.queryByRole("button", { name: /^Retry S1/u }) !== null,
      }).toStrictEqual({
        facts: [...expected],
        lockIntent: sourceOnly,
        lockExplanation: sourceOnly
          ? "The original Source is saved, but Palette Lock did not finish. Open in Editor to apply the palette."
          : undefined,
        openInEditor: hasCandidate ? false : undefined,
        retryShown: job.slots[0]?.retryEligible ?? false,
      });
    }
  );
});
