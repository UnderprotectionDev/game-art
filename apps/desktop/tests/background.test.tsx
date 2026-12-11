// @vitest-environment jsdom
import type { contract, BackgroundResult } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
} from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import background from "../../../packages/contracts/tests/fixtures/background.json";
import imported from "../../../packages/contracts/tests/fixtures/png-import.json";
import { BackgroundRemoval } from "../src/renderer/features/editor/ui/background";

type Client = ContractRouterClient<typeof contract>["editing"];

describe("Background removal", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("inspects actual alpha and shows a local chroma-key Candidate while offline", async () => {
    onlineManager.setOnline(false);
    const user = userEvent.setup();
    const { candidate } = imported;
    const result: BackgroundResult = {
      candidate: {
        ...candidate,
        resultId: "44444444-4444-4444-8444-444444444444",
      },
      settings: {
        inputResultId: candidate.resultId,
        method: { chromaKey: { color: [30, 210, 80], tolerance: 0 } },
        profile: "singleObject",
        preservedPath: "assets/pre-threshold.png",
        preservedSha256: candidate.sha256,
      },
      alpha: {
        hasTransparency: true,
        hasPartialAlpha: false,
        hasVisiblePixels: true,
      },
    };
    const listBackgroundResults = vi
      .fn<Client["listBackgroundResults"]>()
      .mockResolvedValue([]);
    const applyBackground = vi
      .fn<Client["applyBackground"]>()
      .mockImplementation(async () => {
        listBackgroundResults.mockResolvedValue([result]);
        return await Promise.resolve(result);
      });
    const queries = createTanstackQueryUtils({
      inspectBackground: vi
        .fn<Client["inspectBackground"]>()
        .mockResolvedValue({
          hasTransparency: false,
          hasPartialAlpha: false,
          hasVisiblePixels: true,
        }),
      applyBackground,
      listBackgroundResults,
      previewAlphaThreshold: vi
        .fn<Client["previewAlphaThreshold"]>()
        .mockResolvedValue({
          width: 32,
          height: 32,
          png: imported.preview.dataUrl,
        }),
      applyAlphaThreshold: vi.fn<Client["applyAlphaThreshold"]>(),
      backgroundPreview: vi
        .fn<Client["backgroundPreview"]>()
        .mockResolvedValue(imported.preview.dataUrl),
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BackgroundRemoval
          editing={queries}
          projectId={imported.input.projectId}
          candidate={candidate}
        />
      </QueryClientProvider>
    );
    await expect(
      screen.findByText("Opaque pixels — no native transparency.")
    ).resolves.toBeTruthy();
    await user.clear(
      screen.getByRole("textbox", { name: "Background color (hex)" })
    );
    await user.type(
      screen.getByRole("textbox", { name: "Background color (hex)" }),
      "#1ed250"
    );
    await user.click(screen.getByRole("button", { name: "Apply Chroma-key" }));
    await expect(
      screen.findByText("Pre-threshold PNG preserved")
    ).resolves.toBeTruthy();
    expect(applyBackground).toHaveBeenCalledWith(
      expect.objectContaining({
        method: { chromaKey: { color: [30, 210, 80], tolerance: 0 } },
      }),
      expect.anything()
    );
  });

  it("previews each cutoff against the saved Candidate and saves only the selected value offline", async () => {
    onlineManager.setOnline(false);
    const user = userEvent.setup();
    const result: BackgroundResult = {
      ...background.result,
      candidate: {
        ...background.result.candidate,
        sourceId: imported.candidate.sourceId,
      },
      settings: {
        ...background.result.settings,
        inputResultId: imported.candidate.resultId,
        method: "nativeAlpha",
        profile: "singleObject",
      },
    };
    const previewAlphaThreshold = vi
      .fn<Client["previewAlphaThreshold"]>()
      .mockResolvedValue({
        width: 32,
        height: 32,
        png: imported.preview.dataUrl,
      });
    const applyAlphaThreshold = vi
      .fn<Client["applyAlphaThreshold"]>()
      .mockResolvedValue(result);
    const queries = createTanstackQueryUtils({
      inspectBackground: vi
        .fn<Client["inspectBackground"]>()
        .mockResolvedValue(result.alpha),
      applyBackground: vi.fn<Client["applyBackground"]>(),
      listBackgroundResults: vi
        .fn<Client["listBackgroundResults"]>()
        .mockResolvedValue([result]),
      backgroundPreview: vi
        .fn<Client["backgroundPreview"]>()
        .mockResolvedValue(imported.preview.dataUrl),
      previewAlphaThreshold,
      applyAlphaThreshold,
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BackgroundRemoval
          editing={queries}
          projectId={imported.input.projectId}
          candidate={imported.candidate}
        />
      </QueryClientProvider>
    );
    const number = await screen.findByRole("spinbutton", {
      name: "Alpha threshold (0–255)",
    });
    await expect(
      screen.findByText("Target Size 32 × 32 px")
    ).resolves.toBeTruthy();
    await user.clear(number);
    await user.type(number, "32");
    expect(
      screen.getByRole("slider", { name: "Alpha threshold slider" })
    ).toHaveProperty("value", "32");
    await vi.waitFor(() => {
      expect(previewAlphaThreshold).toHaveBeenLastCalledWith(
        {
          projectId: imported.input.projectId,
          resultId: result.candidate.resultId,
          threshold: 32,
        },
        expect.anything()
      );
    });
    expect(applyAlphaThreshold).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", { name: "Apply alpha threshold" })
    );
    expect(applyAlphaThreshold).toHaveBeenCalledWith(
      {
        projectId: imported.input.projectId,
        resultId: result.candidate.resultId,
        threshold: 32,
      },
      expect.anything()
    );
  });

  it("restores the approved Revision cutoff and does not offer background reset", async () => {
    const queries = createTanstackQueryUtils({
      inspectBackground: vi
        .fn<Client["inspectBackground"]>()
        .mockResolvedValue({
          ...background.inspection,
          backgroundPrepared: true,
          threshold: 32,
        }),
      applyBackground: vi.fn<Client["applyBackground"]>(),
      listBackgroundResults: vi
        .fn<Client["listBackgroundResults"]>()
        .mockResolvedValue([]),
      backgroundPreview: vi
        .fn<Client["backgroundPreview"]>()
        .mockResolvedValue(imported.preview.dataUrl),
      previewAlphaThreshold: vi
        .fn<Client["previewAlphaThreshold"]>()
        .mockResolvedValue({
          width: 32,
          height: 32,
          png: imported.preview.dataUrl,
        }),
      applyAlphaThreshold: vi.fn<Client["applyAlphaThreshold"]>(),
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BackgroundRemoval
          editing={queries}
          projectId={imported.input.projectId}
          candidate={imported.candidate}
          revision
        />
      </QueryClientProvider>
    );
    const slider = await screen.findByRole("slider", {
      name: "Alpha threshold slider",
    });
    expect(slider).toHaveProperty("value", "32");
    expect(
      screen.queryByRole("button", { name: "Remove Background" })
    ).toBeNull();
  });

  it("shows exactly one preparation form on an approved Revision without a preserved PNG", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    try {
      const queries = createTanstackQueryUtils({
        inspectBackground: vi
          .fn<Client["inspectBackground"]>()
          .mockResolvedValue({
            hasTransparency: true,
            hasPartialAlpha: true,
            hasVisiblePixels: true,
          }),
        applyBackground: vi.fn<Client["applyBackground"]>(),
        listBackgroundResults: vi
          .fn<Client["listBackgroundResults"]>()
          .mockResolvedValue([]),
        backgroundPreview: vi
          .fn<Client["backgroundPreview"]>()
          .mockResolvedValue(imported.preview.dataUrl),
        previewAlphaThreshold: vi
          .fn<Client["previewAlphaThreshold"]>()
          .mockRejectedValue(new ORPCError("ARTIFACT_UNAVAILABLE")),
        applyAlphaThreshold: vi.fn<Client["applyAlphaThreshold"]>(),
      });
      render(
        <QueryClientProvider client={new QueryClient()}>
          <BackgroundRemoval
            editing={queries}
            projectId={imported.input.projectId}
            candidate={imported.candidate}
            revision
          />
        </QueryClientProvider>
      );
      await screen.findByText(
        "No verified pre-threshold PNG for this Revision."
      );
      expect(
        screen.getAllByRole("combobox", { name: "Alpha profile" })
      ).toHaveLength(1);
      expect(
        screen.getAllByRole("button", { name: "Remove Background" })
      ).toHaveLength(1);
      expect(consoleError.mock.calls).not.toStrictEqual(
        expect.arrayContaining([
          expect.arrayContaining([
            expect.stringContaining(
              "Encountered two children with the same key"
            ),
          ]),
        ])
      );
    } finally {
      consoleError.mockRestore();
    }
  });

  it("does not allow binary cutoff for a saved Preserve gradients Candidate", async () => {
    const result: BackgroundResult = {
      ...background.result,
      candidate: {
        ...background.result.candidate,
        sourceId: imported.candidate.sourceId,
      },
      settings: {
        ...background.result.settings,
        inputResultId: imported.candidate.resultId,
        method: "nativeAlpha",
        profile: "preserveGradients",
      },
      alpha: { ...background.result.alpha, hasPartialAlpha: true },
    };
    const previewAlphaThreshold = vi.fn<Client["previewAlphaThreshold"]>();
    const queries = createTanstackQueryUtils({
      inspectBackground: vi
        .fn<Client["inspectBackground"]>()
        .mockResolvedValue(result.alpha),
      applyBackground: vi.fn<Client["applyBackground"]>(),
      listBackgroundResults: vi
        .fn<Client["listBackgroundResults"]>()
        .mockResolvedValue([result]),
      backgroundPreview: vi
        .fn<Client["backgroundPreview"]>()
        .mockResolvedValue(imported.preview.dataUrl),
      previewAlphaThreshold,
      applyAlphaThreshold: vi.fn<Client["applyAlphaThreshold"]>(),
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BackgroundRemoval
          editing={queries}
          projectId={imported.input.projectId}
          candidate={imported.candidate}
          preserveGradients
        />
      </QueryClientProvider>
    );
    await expect(
      screen.findByText("Binary threshold unavailable for Preserve gradients.")
    ).resolves.toBeTruthy();
    expect(
      screen.queryByRole("slider", { name: "Alpha threshold slider" })
    ).toBeNull();
    expect(previewAlphaThreshold).not.toHaveBeenCalled();
  });

  it("reports ambiguity rather than displaying a successful candidate", async () => {
    const user = userEvent.setup();
    const queries = createTanstackQueryUtils({
      inspectBackground: vi
        .fn<Client["inspectBackground"]>()
        .mockResolvedValue({
          hasTransparency: true,
          hasPartialAlpha: true,
          hasVisiblePixels: true,
        }),
      applyBackground: vi
        .fn<Client["applyBackground"]>()
        .mockRejectedValue(new ORPCError("AMBIGUOUS_BACKGROUND")),
      listBackgroundResults: vi
        .fn<Client["listBackgroundResults"]>()
        .mockResolvedValue([]),
      previewAlphaThreshold: vi
        .fn<Client["previewAlphaThreshold"]>()
        .mockResolvedValue({
          width: 32,
          height: 32,
          png: imported.preview.dataUrl,
        }),
      applyAlphaThreshold: vi.fn<Client["applyAlphaThreshold"]>(),
      backgroundPreview: vi
        .fn<Client["backgroundPreview"]>()
        .mockResolvedValue(imported.preview.dataUrl),
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BackgroundRemoval
          editing={queries}
          projectId={imported.input.projectId}
          candidate={imported.candidate}
        />
      </QueryClientProvider>
    );
    await expect(
      screen.findByText("Native alpha — partial transparency present.")
    ).resolves.toBeTruthy();
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Alpha profile" }),
      "singleObject"
    );
    await user.click(screen.getByRole("button", { name: "Remove Background" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "Background separation needs manual review"
    );
    expect(screen.queryByText("Pre-threshold PNG preserved")).toBeNull();
  });
});
