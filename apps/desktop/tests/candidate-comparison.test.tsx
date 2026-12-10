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
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import jobsFixture from "../../../packages/contracts/tests/fixtures/jobs.json";
import examples from "../../../packages/contracts/tests/fixtures/pixel-grid.json";
import { CandidateComparison } from "../src/renderer/features/jobs/ui/candidate-comparison";
import { JobQueue } from "../src/renderer/features/jobs/ui/job-queue";

type Client = ContractRouterClient<typeof contract>;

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
      job.slots[0],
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
      succeededCount: 1,
    });
    const start = vi.fn<Client["jobs"]["start"]>();
    const previewPixelGrid = vi
      .fn<Client["editing"]["previewPixelGrid"]>()
      .mockImplementation(async (input) => {
        const saved =
          input.resultId === candidate.resultId ? candidate : second;
        return await Promise.resolve({
          inputCandidate: saved,
          source: { ...examples.inspection.source, sourceId: saved.sourceId },
          settings: {
            ...examples.result.settings,
            fit: "pad",
            inputResultId: saved.resultId,
            detectedGrid:
              input.resultId === candidate.resultId
                ? null
                : { pitchX: 2, pitchY: 2, phaseX: 0, phaseY: 0 },
          },
          targetSha256: examples.previewMetadata.targetSha256,
          hasTransparency: true,
          gridDetectionSkipped: false,
          sourcePng: "data:image/png;base64,source",
          targetPng: "data:image/png;base64,target",
        });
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
          jobs={utils.jobs}
          styles={utils.styles}
          editing={utils.editing}
          projectId={job.request.projectId}
          diagnosis={undefined}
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
    expect(select.getAttribute("aria-pressed")).toBe("true");
    expect(
      within(first)
        .getByRole("button", { name: "Select Candidate" })
        .getAttribute("aria-pressed")
    ).toBe("false");
    expect(start).not.toHaveBeenCalled();
  });

  it("does not render or select a stale response, and exposes a retryable local failure", async () => {
    const user = userEvent.setup();
    const parsed = gridPreviewResultSchema.parse({
      Ok: {
        ...examples.previewMetadata,
        sourcePng: "data:image/png;base64,source",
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
