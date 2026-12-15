// @vitest-environment jsdom
import type { contract } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
} from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/export-inspection.json";
import { ExportInspection } from "../src/renderer/features/exports/ui/export-inspection";

type Inspect = ContractRouterClient<typeof contract>["exports"]["inspectPng"];

function setup() {
  onlineManager.setOnline(false);
  const user = userEvent.setup();
  const choosePng = vi
    .fn<() => Promise<string | null>>()
    .mockResolvedValue("/delivery.png");
  const inspectPng = vi.fn<Inspect>().mockResolvedValue({
    width: 32,
    height: 32,
    preview: "data:image/png;base64,ZmFrZQ==",
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- jsdom has no Canvas 2D; only this drawing boundary is used.
    {
      clearRect: vi.fn<() => void>(),
      drawImage: vi.fn<() => void>(),
    } as unknown as CanvasRenderingContext2D
  );
  vi.stubGlobal(
    "Image",
    class extends EventTarget {
      readonly naturalWidth = 32;
      readonly naturalHeight = 32;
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
  const queries = createTanstackQueryUtils({ exports: { inspectPng } });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ExportInspection
        exports={queries.exports}
        projectId={examples.input.projectId}
        choosePng={choosePng}
      />
    </QueryClientProvider>
  );
  const open = screen.getByRole("button", { name: "Open exported PNG" });
  return { user, choosePng, inspectPng, open };
}
describe("Export file inspection", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    onlineManager.setOnline(true);
  });

  it("opens a selected delivery at 1:1 offline and distinguishes unknown lineage", async () => {
    const { user, inspectPng, open } = setup();
    open.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("Actual Size 32 × 32 px");
    expect(screen.getByText("Source Size: Unknown")).toBeTruthy();
    expect(screen.getByText("Revision Target Size: Unknown")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "1:1" }).getAttribute("aria-pressed")
    ).toBe("true");
    await user.click(screen.getByRole("button", { name: "4×" }));
    await user.click(screen.getByRole("button", { name: "1:1" }));
    expect(
      screen.getByRole("button", { name: "1:1" }).getAttribute("aria-pressed")
    ).toBe("true");
    expect(inspectPng).toHaveBeenCalledWith(examples.input);
  });

  it("does not show a stale inspection after cancellation or failure", async () => {
    const { user, choosePng, inspectPng, open } = setup();
    await user.click(open);
    await screen.findByText("Actual Size 32 × 32 px");
    choosePng.mockResolvedValueOnce(null);
    await user.click(open);
    await waitFor(() => {
      expect(open.hasAttribute("disabled")).toBeFalsy();
    });
    expect(screen.queryByText("Actual Size 32 × 32 px")).toBeNull();
    expect(inspectPng).toHaveBeenCalledOnce();
    inspectPng.mockRejectedValueOnce(new ORPCError("INVALID_PNG"));
    await user.click(open);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Choose a valid PNG");
    expect(screen.queryByText("Actual Size 32 × 32 px")).toBeNull();
  });
});
