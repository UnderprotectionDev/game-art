// @vitest-environment jsdom
import type {
  CodexDiagnosis,
  Project,
  StyleProfile,
  contract,
} from "@gameartcraft/contracts";
import { jobSchema } from "@gameartcraft/contracts";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/jobs.json";
import paletteExamples from "../../../packages/contracts/tests/fixtures/palettes.json";
import profileExamples from "../../../packages/contracts/tests/fixtures/style-profile.json";
import { JobQueue } from "../src/renderer/features/jobs/ui/job-queue";

const emptyEditing = createTanstackQueryUtils({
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
  listPalettes: async () => await Promise.resolve([]),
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
      preview:
        vi.fn<ContractRouterClient<typeof contract>["jobs"]["preview"]>(),
      list: async () => await Promise.resolve([]),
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

describe("Job Queue", () => {
  afterEach(cleanup);

  it("lists native limits and local preparation separately without selectable native parameters", async () => {
    const { view } = generationQueue();
    render(view(verifiedDiagnosis));
    await screen.findByRole("heading", { name: "Stage" });
    const details = screen.getByRole("button", { name: "Capability details" });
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
    fireEvent.click(screen.getByRole("button", { name: "Capability details" }));
    const controls = await screen.findByRole("dialog", {
      name: "Before you spend",
    });
    await waitFor(() => {
      expect(button).toHaveProperty("disabled", false);
    });
    const scenarios: [CodexDiagnosis | undefined, string, boolean][] = [
      [
        { ...verifiedDiagnosis, imageToolStatus: "unknown" },
        "First generation will verify the image tool.",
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
        "Session capability not verified. Check AI Connection.",
        true,
      ],
      [
        { ...verifiedDiagnosis, status: "apiKeySession" },
        "Session capability not verified. Check AI Connection.",
        true,
      ],
      [
        undefined,
        "Session capability not verified. Check AI Connection.",
        true,
      ],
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
      listPalettes: async () => await Promise.resolve([palette, independent]),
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
      listPalettes: async () => await Promise.resolve([palette]),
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
            }
          : null,
      });
      const client: Pick<ContractRouterClient<typeof contract>, "jobs"> = {
        jobs: {
          cancel:
            vi.fn<ContractRouterClient<typeof contract>["jobs"]["cancel"]>(),
          usageLimit: async () => await Promise.resolve({ state: "available" }),
          recheckUsageLimit:
            vi.fn<
              ContractRouterClient<typeof contract>["jobs"]["recheckUsageLimit"]
            >(),
          continueAfterLimit:
            vi.fn<
              ContractRouterClient<
                typeof contract
              >["jobs"]["continueAfterLimit"]
            >(),
          start:
            vi.fn<ContractRouterClient<typeof contract>["jobs"]["start"]>(),
          retry:
            vi.fn<ContractRouterClient<typeof contract>["jobs"]["retry"]>(),
          referencePreview: async () =>
            await Promise.resolve("data:image/png;base64,fixture"),
          preview: vi
            .fn<ContractRouterClient<typeof contract>["jobs"]["preview"]>()
            .mockResolvedValue("data:image/png;base64,AAAA"),
          list: async () => await Promise.resolve([job]),
        },
      };
      render(
        <QueryClientProvider client={new QueryClient()}>
          <JobQueue
            view="jobs"
            jobs={createTanstackQueryUtils(client).jobs}
            styles={emptyStyles}
            editing={emptyEditing}
            projectId="77777777-7777-4777-8777-777777777777"
            diagnosis={undefined}
          />
        </QueryClientProvider>
      );
      await expect(
        screen.findByText("Verified candidate / waiting for turn")
      ).resolves.toBeTruthy();

      await expect(
        screen.findByText("1/1 candidates ready · 0/1 successful")
      ).resolves.toBeTruthy();
      const alert = screen.queryByRole("alert");
      expect({
        jobVisible: screen.queryByText(job.id) !== null,
        slotCorrelated:
          alert?.textContent.includes(examples.retryInput.slotId) ?? false,
        attemptCorrelated:
          alert?.textContent.includes(examples.retryInput.attemptId) ?? false,
        canCancel:
          screen.queryByRole("button", { name: "Cancel job" }) !== null,
        canRetry:
          screen.queryByRole("button", { name: /Retry slot/u }) !== null,
      }).toStrictEqual({
        jobVisible: true,
        slotCorrelated: failed,
        attemptCorrelated: failed,
        canCancel: true,
        canRetry: false,
      });
    }
  );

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
    const client: Pick<ContractRouterClient<typeof contract>, "jobs"> = {
      jobs: {
        cancel:
          vi.fn<ContractRouterClient<typeof contract>["jobs"]["cancel"]>(),
        usageLimit: async () => await Promise.resolve({ state: "available" }),
        recheckUsageLimit:
          vi.fn<
            ContractRouterClient<typeof contract>["jobs"]["recheckUsageLimit"]
          >(),
        continueAfterLimit:
          vi.fn<
            ContractRouterClient<typeof contract>["jobs"]["continueAfterLimit"]
          >(),
        start: vi.fn<ContractRouterClient<typeof contract>["jobs"]["start"]>(),
        retry,
        referencePreview: async () =>
          await Promise.resolve("data:image/png;base64,fixture"),
        preview: vi
          .fn<ContractRouterClient<typeof contract>["jobs"]["preview"]>()
          .mockResolvedValue("data:image/png;base64,AAAA"),
        list,
      },
    };
    render(
      <QueryClientProvider client={new QueryClient()}>
        <JobQueue
          view="jobs"
          jobs={createTanstackQueryUtils(client).jobs}
          styles={emptyStyles}
          editing={emptyEditing}
          projectId={examples.retryInput.projectId}
          diagnosis={verifiedDiagnosis}
        />
      </QueryClientProvider>
    );
    const retryButton = await screen.findByRole("button", {
      name: "Retry slot 1",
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
    await expect(
      screen.findByText("Running", { exact: true })
    ).resolves.toBeTruthy();
    expect(screen.queryByRole("button", { name: "Retry slot 1" })).toBeNull();
    expect(
      screen.getByText(/Attempt 44444444-4444-4444-8444-444444444444/u)
    ).toBeTruthy();
    expect(screen.getByText(/Candidate available for review/u)).toBeTruthy();
  });

  it("requests cancellation for the current job without hiding its verified result", async () => {
    const job = jobSchema.parse(examples.job);
    const requested = { ...job, cancelRequested: true };
    const cancel = vi
      .fn<ContractRouterClient<typeof contract>["jobs"]["cancel"]>()
      .mockResolvedValue(requested);
    const client: Pick<ContractRouterClient<typeof contract>, "jobs"> = {
      jobs: {
        cancel,
        usageLimit: async () => await Promise.resolve({ state: "available" }),
        recheckUsageLimit:
          vi.fn<
            ContractRouterClient<typeof contract>["jobs"]["recheckUsageLimit"]
          >(),
        continueAfterLimit:
          vi.fn<
            ContractRouterClient<typeof contract>["jobs"]["continueAfterLimit"]
          >(),
        retry: vi.fn<ContractRouterClient<typeof contract>["jobs"]["retry"]>(),
        start: vi.fn<ContractRouterClient<typeof contract>["jobs"]["start"]>(),
        referencePreview: async () =>
          await Promise.resolve("data:image/png;base64,fixture"),
        preview: vi
          .fn<ContractRouterClient<typeof contract>["jobs"]["preview"]>()
          .mockResolvedValue("data:image/png;base64,AAAA"),
        list: vi
          .fn<ContractRouterClient<typeof contract>["jobs"]["list"]>()
          .mockResolvedValueOnce([job])
          .mockResolvedValue([requested]),
      },
    };
    render(
      <QueryClientProvider client={new QueryClient()}>
        <JobQueue
          view="jobs"
          jobs={createTanstackQueryUtils(client).jobs}
          styles={emptyStyles}
          editing={emptyEditing}
          projectId={examples.cancel.projectId}
          diagnosis={undefined}
        />
      </QueryClientProvider>
    );
    const button = await screen.findByRole("button", { name: "Cancel job" });
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    await screen.findByRole("button", { name: "Cancellation requested…" });
    expect(cancel).toHaveBeenCalledWith(examples.cancel, expect.anything());
    expect(
      screen.getByText("Verified candidate / waiting for turn")
    ).toBeTruthy();
  });

  it.each([
    ["succeeded", "completed", true, false, "Succeeded"],
    [
      "candidateTurnIncomplete",
      "failed",
      true,
      false,
      "Candidate available / turn incomplete",
    ],
    ["failed", "completed", false, false, "Turn completed / PNG unavailable"],
    ["failed", "completed", false, true, "Turn completed / invalid PNG"],
    ["failed", "failed", false, false, "Failed"],
    ["unknown", "unknown", false, false, "Unknown outcome"],
    [
      "preparationFailed",
      "completed",
      true,
      false,
      "Source saved / preparation incomplete",
    ],
  ] as const)(
    "shows %s independently of the artifact (%s)",
    async (status, terminal, hasCandidate, artifactInvalid, label) => {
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
      const client: Pick<ContractRouterClient<typeof contract>, "jobs"> = {
        jobs: {
          cancel:
            vi.fn<ContractRouterClient<typeof contract>["jobs"]["cancel"]>(),
          usageLimit: async () => await Promise.resolve({ state: "available" }),
          recheckUsageLimit:
            vi.fn<
              ContractRouterClient<typeof contract>["jobs"]["recheckUsageLimit"]
            >(),
          continueAfterLimit:
            vi.fn<
              ContractRouterClient<
                typeof contract
              >["jobs"]["continueAfterLimit"]
            >(),
          start:
            vi.fn<ContractRouterClient<typeof contract>["jobs"]["start"]>(),
          retry:
            vi.fn<ContractRouterClient<typeof contract>["jobs"]["retry"]>(),
          referencePreview: async () =>
            await Promise.resolve("data:image/png;base64,fixture"),
          preview: vi
            .fn<ContractRouterClient<typeof contract>["jobs"]["preview"]>()
            .mockResolvedValue("data:image/png;base64,AAAA"),
          list: async () => await Promise.resolve([job]),
        },
      };
      render(
        <QueryClientProvider client={new QueryClient()}>
          <JobQueue
            view="jobs"
            jobs={createTanstackQueryUtils(client).jobs}
            styles={emptyStyles}
            editing={emptyEditing}
            projectId="77777777-7777-4777-8777-777777777777"
            diagnosis={undefined}
          />
        </QueryClientProvider>
      );
      await expect(
        screen.findByText(label, { exact: true })
      ).resolves.toBeTruthy();
      await expect(
        screen.findByText(
          `${job.verifiedCount}/1 candidates ready · ${job.succeededCount}/1 successful`
        )
      ).resolves.toBeTruthy();
      await waitFor(() => {
        expect({
          candidatePreview: screen.queryAllByText(
            /Candidate available for review/u
          ).length,
          lockIntent: screen.queryAllByText("Ember 16 · Palette Lock requested")
            .length,
          processingLimit: screen.queryAllByText(
            "Palette Lock processing budget exceeded; Source retained"
          ).length,
          verifiedLock: screen.queryByText("Palette Lock verified"),
          sourcePreview: screen.queryAllByRole("img", {
            name: "Verified Source",
          }).length,
          retryHidden:
            screen.queryByRole("button", { name: /Retry slot/u }) === null,
        }).toStrictEqual({
          candidatePreview: hasCandidate && !sourceOnly ? 1 : 0,
          lockIntent: sourceOnly ? 1 : 0,
          processingLimit: sourceOnly ? 1 : 0,
          verifiedLock: null,
          sourcePreview: sourceOnly ? 1 : 0,
          retryHidden: !job.slots[0]?.retryEligible,
        });
      });
    }
  );
});
