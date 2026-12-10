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
