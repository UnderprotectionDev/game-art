// @vitest-environment jsdom
import type { Candidate, contract } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import fixture from "../../../packages/contracts/tests/fixtures/hd-resize.json";
import { HdResizeControls } from "../src/renderer/features/editor/ui/hd-resize";

type Editing = ContractRouterClient<typeof contract>["editing"];

describe("HD delivery controls", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    onlineManager.setOnline(true);
  });

  it("prepares explicit 4K cover by keyboard offline and shows the actual delivery only after success", async () => {
    onlineManager.setOnline(false);
    const { projectId, resultId } = fixture.sourceSize;
    const sourceSize = { width: 1536, height: 1024 };
    const candidate: Candidate = {
      ...sourceSize,
      resultId,
      sourceId: resultId,
      hasAlpha: true,
      imagePath: "assets/source.png",
      recordPath: "assets/source.generation.json",
      sha256: "a".repeat(64),
    };
    const { targetSize } = fixture.cover4K;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- jsdom has no Canvas 2D; stub the drawing boundary.
      {
        clearRect: vi.fn<() => void>(),
        drawImage: vi.fn<() => void>(),
      } as unknown as CanvasRenderingContext2D
    );
    vi.stubGlobal(
      "Image",
      class extends EventTarget {
        readonly naturalWidth = targetSize.width;
        readonly naturalHeight = targetSize.height;
        private value = "";
        get src() {
          return this.value;
        }
        set src(value: string) {
          this.value = value;
          this.dispatchEvent(new Event("load"));
        }
      }
    );
    const applyHdResize = vi
      .fn<Editing["applyHdResize"]>()
      .mockRejectedValueOnce(new ORPCError("PROCESSING_LIMIT"))
      .mockResolvedValueOnce({
        candidate: {
          ...candidate,
          ...targetSize,
          resultId: "00000000-0000-4000-8000-000000000003",
        },
        settings: {
          inputResultId: resultId,
          inputSize: sourceSize,
          sourceSize,
          targetSize,
          fittedSize: { width: 3840, height: 2560 },
          fit: "cover",
        },
      });
    const hdResizePreview = vi
      .fn<Editing["hdResizePreview"]>()
      .mockRejectedValueOnce(new ORPCError("ARTIFACT_UNAVAILABLE"))
      .mockResolvedValue("data:image/png;base64,ZmFrZQ==");
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <HdResizeControls
          projectId={projectId}
          candidate={candidate}
          sourceSize={sourceSize}
          editing={createTanstackQueryUtils({ applyHdResize, hdResizePreview })}
          renderApproval={() => (
            <button type="button">Review HD delivery</button>
          )}
        />
      </QueryClientProvider>
    );
    screen.getByText("Source Size 1536 × 1024 px");
    await user.selectOptions(screen.getByLabelText("HD Target Size"), "4k");
    await user.selectOptions(screen.getByLabelText("HD fit"), "cover");
    const prepare = screen.getByRole("button", { name: "Prepare HD delivery" });
    expect({
      requests: applyHdResize.mock.calls.length,
      reportedSize: screen.queryByText(/Actual Size/u),
    }).toStrictEqual({ requests: 0, reportedSize: null });
    prepare.focus();
    await user.keyboard("{Enter}");
    const alert = await screen.findByRole("alert");
    expect({
      error: alert.textContent,
      approval: screen.queryByRole("button", { name: "Review HD delivery" }),
    }).toStrictEqual({
      error:
        "This fit exceeds the local processing budget. Try a smaller target or use Contain.",
      approval: null,
    });
    prepare.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("Could not read the saved HD preview.");
    expect(
      screen.queryByRole("button", { name: "Review HD delivery" })
    ).toBeNull();
    await user.click(screen.getByRole("button", { name: "Retry preview" }));
    await screen.findByRole("button", { name: "Review HD delivery" });
    expect(applyHdResize).toHaveBeenLastCalledWith(
      fixture.cover4K,
      expect.anything()
    );
    screen.getByText("Actual Size 3840 × 2160 px");
    screen.getByRole("button", { name: "Fit", pressed: true });
    screen.getByText(/Local upscale/u);
    screen.getByText(/Center crop: 3840 × 2160 px/u);
    await user.selectOptions(screen.getByLabelText("HD Target Size"), "2k");
    expect(
      screen.queryByRole("button", { name: "Review HD delivery" })
    ).toBeNull();
    screen.getByText("Prepare again to review the selected HD delivery.");
  });
});
