// @vitest-environment jsdom
import type { GridPreview, contract } from "@gameartcraft/contracts";
import {
  applyPixelGridInputSchema,
  gridPreviewResultSchema,
  jobSchema,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
} from "@tanstack/react-query";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import jobsFixture from "../../../packages/contracts/tests/fixtures/jobs.json";
import examples from "../../../packages/contracts/tests/fixtures/pixel-grid.json";
import { CandidateComparison } from "../src/renderer/features/candidates/ui/candidate-comparison";
import { JobQueue } from "../src/renderer/features/jobs/ui/job-queue";

type Client = ContractRouterClient<typeof contract>;

function mockCanvas() {
  // Canvas decoding is covered by the hidden packaged Electron test.
  const context = {
    clearRect: vi.fn<() => void>(),
    drawImage: vi.fn<() => void>(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- jsdom only supplies the viewer drawing boundary.
    context as unknown as CanvasRenderingContext2D
  );
  vi.stubGlobal(
    "Image",
    class LoadedImage extends EventTarget {
      naturalWidth = 2;
      naturalHeight = 2;
      private value = "";
      get src() {
        return this.value;
      }
      set src(value: string) {
        this.value = value;
        if (value.endsWith("target")) {
          this.naturalWidth = 32;
          this.naturalHeight = 32;
        }
        this.dispatchEvent(new Event("load"));
      }
    }
  );
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {
    /* no frame delivered */
  });
}

describe("Candidate comparison", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("compares only available pixel-art Candidates offline and selects their exact result by keyboard", async () => {
    onlineManager.setOnline(false);
    const user = userEvent.setup();
    mockCanvas();
    const job = jobSchema.parse(jobsFixture.job);
    const candidate = job.slots[0]?.attempts[0]?.candidate;
    if (!candidate) {
      throw new Error("Fixture missing Candidate");
    }
    const second = {
      ...candidate,
      resultId: "88888888-8888-4888-8888-888888888888",
    };
    const slots = [
      {
        ...job.slots[0],
        status: "succeeded",
        attempts: [{ ...job.slots[0]?.attempts[0], terminal: "completed" }],
      },
      {
        id: "99999999-9999-4999-8999-999999999999",
        ordinal: 2,
        status: "succeeded",
        retryEligible: false,
        attempts: [
          {
            ...job.slots[0]?.attempts[0],
            id: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",
            candidate: second,
            terminal: "completed",
          },
        ],
      },
      {
        id: "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb",
        ordinal: 3,
        status: "waiting",
        retryEligible: false,
        attempts: [],
      },
    ];
    const listing = jobSchema.parse({
      ...job,
      slots,
      verifiedCount: 2,
      succeededCount: 2,
    });
    const start = vi.fn<Client["jobs"]["start"]>();
    const adjusted = Promise.withResolvers<GridPreview>();
    const previewPixelGrid = vi
      .fn<Client["editing"]["previewPixelGrid"]>()
      .mockImplementation(async (input) => {
        const saved =
          input.resultId === candidate.resultId ? candidate : second;
        const prepared: GridPreview = {
          inputCandidate: saved,
          source: { ...examples.inspection.source, sourceId: saved.sourceId },
          settings: {
            ...examples.result.settings,
            fit: "pad",
            inputResultId: saved.resultId,
            manualGrid: input.manualGrid,
            detectedGrid:
              input.resultId === candidate.resultId
                ? null
                : { pitchX: 2, pitchY: 2, phaseX: 0, phaseY: 0 },
          },
          targetSha256: examples.previewMetadata.targetSha256,
          hasTransparency: true,
          gridDetectionSkipped: false,
          inputPng: "data:image/png;base64,source",
          targetPng: "data:image/png;base64,target",
        };
        if (input.manualGrid) {
          return await adjusted.promise;
        }
        return prepared;
      });
    const utils = createTanstackQueryUtils({
      jobs: {
        start,
        cancel: vi.fn<Client["jobs"]["cancel"]>(),
        retry: vi.fn<Client["jobs"]["retry"]>(),
        referencePreview: vi.fn<Client["jobs"]["referencePreview"]>(),
        preview: vi
          .fn<Client["jobs"]["preview"]>()
          .mockResolvedValue("data:image/png;base64,source"),
        usageLimit: vi
          .fn<Client["jobs"]["usageLimit"]>()
          .mockResolvedValue({ state: "available" }),
        recheckUsageLimit: vi.fn<Client["jobs"]["recheckUsageLimit"]>(),
        continueAfterLimit: vi.fn<Client["jobs"]["continueAfterLimit"]>(),
        list: vi.fn<Client["jobs"]["list"]>().mockResolvedValue([listing]),
      },
      styles: {
        getStyleProfile: vi
          .fn<Client["styles"]["getStyleProfile"]>()
          .mockResolvedValue(null),
        listPalettes: vi
          .fn<Client["styles"]["listPalettes"]>()
          .mockResolvedValue([]),
      },
      editing: { previewPixelGrid },
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <JobQueue
          view="jobs"
          jobs={utils.jobs}
          styles={utils.styles}
          editing={utils.editing}
          projectId={job.request.projectId}
          diagnosis={undefined}
          renderCandidateTools={(_, __, selection) =>
            selection && (
              <output>
                Editor input: {selection.preview.targetSha256} ·{" "}
                {selection.preview.settings.manualGrid?.phaseX ?? "automatic"}
              </output>
            )
          }
        />
      </QueryClientProvider>
    );
    await user.click(
      await screen.findByRole("button", { name: "Compare at target size" })
    );
    const first = await screen.findByRole("region", {
      name: `Candidate review — ${candidate.resultId}`,
    });
    const secondCard = await screen.findByRole("region", {
      name: `Candidate review — ${second.resultId}`,
    });
    await within(first).findByText(/Grid uncertain/u);
    await within(first).findByRole("img", { name: "Original Source" });
    expect({
      actual:
        within(first).queryByRole("img", {
          name: "Prepared preview at 1:1",
        }) !== null,
      enlarged:
        within(first).queryByRole("img", {
          name: "Enlarged prepared preview",
        }) !== null,
      cards: screen.queryAllByRole("region", { name: /Candidate review —/u })
        .length,
    }).toStrictEqual({ actual: true, enlarged: true, cards: 2 });
    const select = within(secondCard).getByRole("button", {
      name: "Select Candidate",
    });
    select.focus();
    await user.keyboard(" ");
    expect({
      second: select.getAttribute("aria-pressed"),
      first: within(first)
        .getByRole("button", { name: "Select Candidate" })
        .getAttribute("aria-pressed"),
    }).toStrictEqual({ second: "true", first: "false" });
    await user.click(
      within(first).getByRole("button", { name: "Select Candidate" })
    );
    await user.click(
      within(first).getByRole("checkbox", { name: "Manual grid" })
    );
    const pitch = within(first).getByRole("spinbutton", {
      name: "Grid pitch X",
    });
    await user.clear(pitch);
    const invalidPitchDisabled = within(first)
      .getByRole("button", { name: "Update local preview" })
      .hasAttribute("disabled");
    await user.type(pitch, "2");
    const phase = within(first).getByRole("spinbutton", {
      name: "Grid phase X",
    });
    await user.clear(phase);
    await user.type(phase, "0.5");
    await user.click(
      within(first).getByRole("button", { name: "Update local preview" })
    );
    await within(first).findByText("Preparing target preview…");
    const pendingState = {
      image: within(first).queryByRole("img", {
        name: "Prepared preview at 1:1",
      }),
      editor: within(first).queryByText(/Editor input:/u),
    };
    await user.click(select);
    const selectionWhilePending = select.getAttribute("aria-pressed");
    const adjustedHash = "a".repeat(64);
    adjusted.resolve({
      inputCandidate: candidate,
      source: { ...examples.inspection.source, sourceId: candidate.sourceId },
      settings: {
        ...examples.result.settings,
        fit: "pad",
        inputResultId: candidate.resultId,
        detectedGrid: null,
        manualGrid: { pitchX: 2, pitchY: 1, phaseX: 0.5, phaseY: 0 },
      },
      targetSha256: adjustedHash,
      hasTransparency: true,
      gridDetectionSkipped: false,
      inputPng: "data:image/png;base64,source",
      targetPng: "data:image/png;base64,target",
    });
    await within(first).findByText(/Manual grid: X 2, Y 1 px; phase X 0.5/u);
    expect({
      invalidPitchDisabled,
      pendingState,
      selectionWhilePending,
      lateFirstEditor: within(first).queryByText(/Editor input:/u),
      secondStillSelected: select.getAttribute("aria-pressed"),
    }).toStrictEqual({
      invalidPitchDisabled: true,
      pendingState: { image: null, editor: null },
      selectionWhilePending: "true",
      lateFirstEditor: null,
      secondStillSelected: "true",
    });
    await user.click(
      within(first).getByRole("button", { name: "Select Candidate" })
    );
    await within(first).findByText(`Editor input: ${adjustedHash} · 0.5`);
    expect(previewPixelGrid).toHaveBeenCalledWith(
      expect.objectContaining({
        resultId: candidate.resultId,
        manualGrid: { pitchX: 2, pitchY: 1, phaseX: 0.5, phaseY: 0 },
      }),
      expect.anything()
    );
    expect(start).not.toHaveBeenCalled();
  });

  it("keeps failed adjustments unselected and cannot attach a late retry to another attempt or reopened review", async () => {
    mockCanvas();
    const user = userEvent.setup();
    const candidate = jobSchema.parse(jobsFixture.job).slots[0]?.attempts[0]
      ?.candidate;
    if (!candidate) {
      throw new Error("Missing Candidate fixture");
    }
    const request = applyPixelGridInputSchema.parse({
      ...examples.input,
      resultId: candidate.resultId,
    });
    const automatic: GridPreview = {
      ...examples.previewMetadata,
      inputCandidate: candidate,
      source: { ...examples.inspection.source, sourceId: candidate.sourceId },
      settings: {
        ...examples.result.settings,
        fit: "pad",
        inputResultId: candidate.resultId,
        detectedGrid: null,
      },
      inputPng: "data:image/png;base64,source",
      targetPng: "data:image/png;base64,target",
    };
    const late = Promise.withResolvers<GridPreview>();
    const previewPixelGrid = vi
      .fn<Client["editing"]["previewPixelGrid"]>()
      .mockResolvedValueOnce(automatic)
      .mockRejectedValueOnce(new ORPCError("ARTIFACT_UNAVAILABLE"))
      .mockImplementationOnce(async () => await late.promise)
      .mockResolvedValue(automatic);
    const editing = createTanstackQueryUtils({ previewPixelGrid });
    const client = new QueryClient();
    const select = vi.fn<(identity: string) => void>();
    const view = (selected: string | null, context: string) => (
      <QueryClientProvider client={client}>
        <CandidateComparison
          editing={editing}
          candidate={candidate}
          request={request}
          context={context}
          selected={selected}
          onSelect={select}
          renderSelected={() => <output>Editor input ready</output>}
        />
      </QueryClientProvider>
    );
    const mounted = render(view(null, "attempt-a"));
    await user.click(
      await screen.findByRole("button", { name: "Select Candidate" })
    );
    const selected = select.mock.calls[0]?.[0];
    if (!selected) {
      throw new Error("Candidate was not selected");
    }
    mounted.rerender(view(selected, "attempt-a"));
    await user.click(screen.getByRole("checkbox", { name: "Manual grid" }));
    await user.click(
      screen.getByRole("button", { name: "Update local preview" })
    );
    await screen.findByText(
      "The saved Source or result is unavailable. Check the project files."
    );
    expect({
      prepared: screen.queryByRole("img", { name: "Prepared preview at 1:1" }),
      editor: screen.queryByText("Editor input ready"),
      select: screen.queryByRole("button", { name: "Select Candidate" }),
    }).toStrictEqual({ prepared: null, editor: null, select: null });
    await user.click(
      screen.getByRole("button", { name: "Retry local preview" })
    );
    await screen.findByText("Preparing target preview…");
    mounted.rerender(view(selected, "attempt-b"));
    await screen.findByText(/Grid uncertain/u);
    const otherAttempt = screen
      .getByRole("button", { name: "Select Candidate" })
      .getAttribute("aria-pressed");
    mounted.unmount();
    render(view(selected, "attempt-a"));
    await screen.findByText(/Grid uncertain/u);
    await act(async () => {
      late.resolve({
        ...automatic,
        settings: {
          ...automatic.settings,
          manualGrid: { pitchX: 1, pitchY: 1, phaseX: 0, phaseY: 0 },
        },
      });
      await late.promise;
    });
    expect({
      otherAttempt,
      reopened: screen
        .getByRole("button", { name: "Select Candidate" })
        .getAttribute("aria-pressed"),
      manual: screen.queryByText(/Manual grid applied/u),
      editor: screen.queryByText("Editor input ready"),
    }).toStrictEqual({
      otherAttempt: "false",
      reopened: "false",
      manual: null,
      editor: null,
    });
  });

  it("does not render or select a stale response, and exposes a retryable local failure", async () => {
    const user = userEvent.setup();
    const parsed = gridPreviewResultSchema.parse({
      Ok: {
        ...examples.previewMetadata,
        inputPng: "data:image/png;base64,source",
        targetPng: "data:image/png;base64,target",
      },
    });
    if (!("Ok" in parsed)) {
      throw new Error("Invalid preview fixture");
    }
    const old = parsed.Ok;
    const candidate = {
      ...old.inputCandidate,
      resultId: jobsFixture.job.slots[0]?.attempts[0]?.candidate.resultId ?? "",
    };
    const pending = Promise.withResolvers<GridPreview>();
    const previewPixelGrid = vi
      .fn<Client["editing"]["previewPixelGrid"]>()
      .mockImplementationOnce(async () => await pending.promise)
      .mockRejectedValueOnce(new ORPCError("ARTIFACT_UNAVAILABLE"));
    const editing = createTanstackQueryUtils({ previewPixelGrid });
    const select = vi.fn<(identity: string) => void>();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <CandidateComparison
          editing={editing}
          candidate={candidate}
          request={applyPixelGridInputSchema.parse({
            ...examples.input,
            resultId: candidate.resultId,
          })}
          selected={null}
          onSelect={select}
        />
      </QueryClientProvider>
    );
    await screen.findByText("Preparing target preview…");
    pending.resolve(old);
    await screen.findByText(
      "Target preview unavailable or Candidate identity changed."
    );
    expect(
      screen.queryByRole("button", { name: "Select Candidate" })
    ).toBeNull();
    await user.click(
      screen.getByRole("button", { name: "Retry local preview" })
    );
    await screen.findByText(
      "The saved Source or result is unavailable. Check the project files."
    );
    expect({
      canSelect: screen.queryByRole("button", { name: "Select Candidate" }),
      drawings: screen.queryAllByRole("img").length,
      selected: select.mock.calls.length,
    }).toStrictEqual({ canSelect: null, drawings: 0, selected: 0 });
  });
});
