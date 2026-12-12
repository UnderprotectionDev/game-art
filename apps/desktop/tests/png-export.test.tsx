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

import fixture from "../../../packages/contracts/tests/fixtures/png-export.json";
import { RevisionExport } from "../src/renderer/features/exports/ui/revision-export";

type Commands = ContractRouterClient<typeof contract>["exports"];

function setup() {
  onlineManager.setOnline(false);
  const chooseDestination = vi
    .fn<() => Promise<string | null>>()
    .mockResolvedValue(fixture.selectionId);
  const writePng = vi
    .fn<Commands["writePng"]>()
    .mockResolvedValue(fixture.result);
  const openWrittenPng = vi.fn<Commands["openWrittenPng"]>().mockResolvedValue({
    width: 32,
    height: 32,
    preview: "data:image/png;base64,ZmFrZQ==",
    matchesWrittenPng: false,
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- jsdom does not provide Canvas 2D.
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
  const exports = createTanstackQueryUtils({ writePng, openWrittenPng });
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RevisionExport
        exports={exports}
        revision={fixture.input}
        chooseDestination={chooseDestination}
      />
    </QueryClientProvider>
  );
  const button = screen.getByRole("button", { name: "Export PNG" });
  return { user, button, chooseDestination, writePng, openWrittenPng };
}

describe("Approved Revision export", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    onlineManager.setOnline(true);
  });

  it("writes on explicit keyboard action offline and distinguishes current bytes from the verified write", async () => {
    const { user, button, writePng, openWrittenPng } = setup();
    expect(writePng).not.toHaveBeenCalled();
    button.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("PNG validated");
    screen.getByText("64 × 64 px decoded");
    screen.getByText("2 × 2 RGBA blocks verified");
    expect(screen.getByText("Saved Palette Lock verified")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Open written PNG" }));
    await screen.findByText("The file has changed since export.");
    expect(screen.getByText("Actual Size 32 × 32 px")).toBeTruthy();
    expect(screen.getByText("Revision Target Size: Unknown")).toBeTruthy();
    openWrittenPng.mockResolvedValueOnce({
      width: 32,
      height: 32,
      preview: "data:image/png;base64,ZmFrZQ==",
      matchesWrittenPng: true,
    });
    await user.click(screen.getByRole("button", { name: "Open written PNG" }));
    await screen.findByText("Source Size: 128 × 128 px");
    expect(screen.getByText("Revision Target Size: 64 × 64 px")).toBeTruthy();
  });

  it("shows no success for a cancelled save or a failed validation", async () => {
    const { user, button, chooseDestination, writePng } = setup();
    chooseDestination.mockResolvedValueOnce(null);
    await user.click(button);
    await waitFor(() => {
      expect(button.hasAttribute("disabled")).toBeFalsy();
    });
    expect(writePng).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
    writePng.mockRejectedValueOnce(new ORPCError("VALIDATION_FAILED"));
    await user.click(button);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "The PNG did not match the approved Revision."
    );
    expect(screen.queryByText("PNG validated")).toBeNull();
  });
});
