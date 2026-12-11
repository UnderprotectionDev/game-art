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

import imported from "../../../packages/contracts/tests/fixtures/png-import.json";
import { ColorVariant } from "../src/renderer/features/editor/ui/color-variant";

type Client = ContractRouterClient<typeof contract>["editing"];
describe("Color variant", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("previews revised matches locally, hides seed until selected, and applies only the reviewed hash", async () => {
    onlineManager.setOnline(false);
    const user = userEvent.setup();
    const previewColorVariant = vi
      .fn<Client["previewColorVariant"]>()
      .mockImplementation(
        async (input) =>
          await Promise.resolve({
            width: 2,
            height: 2,
            sha256:
              input.mappings[0]?.target[2] === 128
                ? "a".repeat(64)
                : "b".repeat(64),
            matchedPixels: input.mask ? 1 : 2,
            png: imported.preview.dataUrl,
            matchesPng: imported.preview.dataUrl,
          })
      );
    const candidate = {
      ...imported.candidate,
      resultId: "44444444-4444-4444-8444-444444444444",
    };
    const listColorVariants = vi
      .fn<Client["listColorVariants"]>()
      .mockResolvedValue([]);
    const applyColorVariant = vi
      .fn<Client["applyColorVariant"]>()
      .mockImplementation(async () => {
        listColorVariants.mockResolvedValue([candidate]);
        return await Promise.resolve(candidate);
      });
    const editing = createTanstackQueryUtils({
      previewColorVariant,
      applyColorVariant,
      listColorVariants,
      colorVariantPreview: vi
        .fn<Client["colorVariantPreview"]>()
        .mockResolvedValue(imported.preview.dataUrl),
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ColorVariant
          editing={editing}
          projectId={imported.input.projectId}
          candidate={imported.candidate}
          renderApproval={() => (
            <button type="button">Approve separate Asset</button>
          )}
        />
      </QueryClientProvider>
    );
    expect(screen.queryByLabelText("Local Seed")).toBeNull();
    await user.type(screen.getByLabelText("Source color 1"), "#800000");
    await user.type(screen.getByLabelText("Target color 1"), "#000080");
    await screen.findByText("2 matching pixels");
    expect(applyColorVariant).not.toHaveBeenCalled();
    const target = screen.getByLabelText("Target color 1");
    await user.clear(target);
    await user.type(target, "#0000ff");
    await user.click(
      screen.getByRole("checkbox", { name: "Limit to rectangular selection" })
    );
    await user.clear(screen.getByLabelText("Mask height"));
    await user.type(screen.getByLabelText("Mask height"), "1");
    await screen.findByText("1 matching pixels");
    await user.click(
      screen.getByRole("checkbox", { name: "Material variation" })
    );
    const seed = screen.getByLabelText("Local Seed");
    await user.clear(seed);
    await user.type(seed, "18446744073709551616");
    expect(
      screen.getByRole<HTMLButtonElement>("button", {
        name: "Apply color variant",
      }).disabled
    ).toBeTruthy();
    await user.clear(seed);
    await user.type(seed, "18446744073709551615");
    const apply = screen.getByRole<HTMLButtonElement>("button", {
      name: "Apply color variant",
    });
    await waitFor(() => {
      expect(apply.disabled).toBeFalsy();
    });
    applyColorVariant.mockRejectedValueOnce(new ORPCError("WRITE_FAILED"));
    apply.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("Could not save the color variant.");
    apply.focus();
    await user.keyboard("{Enter}");
    await screen.findByRole("button", { name: "Approve separate Asset" });
    expect(applyColorVariant.mock.lastCall?.[0]).toStrictEqual({
      expectedSha256: "b".repeat(64),
      input: {
        projectId: imported.input.projectId,
        resultId: imported.candidate.resultId,
        mappings: [{ source: [128, 0, 0], target: [0, 0, 255] }],
        mask: { x: 0, y: 0, width: 2, height: 1 },
        material: { materialId: "material", seed: "18446744073709551615" },
      },
    });
  });
});
