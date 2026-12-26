// @vitest-environment jsdom
import type {
  contract,
  GodotDeliveryPlan,
  GodotTarget,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import fixture from "../../../packages/contracts/tests/fixtures/png-export.json";
import { GodotDeliverySection } from "../src/renderer/features/exports/ui/godot-delivery";

type Exports = ContractRouterClient<typeof contract>["exports"];

const ready: GodotTarget = {
  status: "ready",
  root: "/games/knight",
  deliveryFolder: "/games/knight/gameartcraft",
  resFolder: "res://gameartcraft",
  godotVersion: "4.8",
  tested: true,
};
const plan: GodotDeliveryPlan = {
  path: "/games/knight/gameartcraft/knight.png",
  resPath: "res://gameartcraft/knight.png",
  state: { kind: "new" },
};

function setup(target: GodotTarget, planned = plan) {
  onlineManager.setOnline(false);
  const commands = {
    godotTarget: vi.fn<Exports["godotTarget"]>().mockResolvedValue(target),
    saveGodotTarget: vi
      .fn<Exports["saveGodotTarget"]>()
      .mockResolvedValue(ready),
    planGodotDelivery: vi
      .fn<Exports["planGodotDelivery"]>()
      .mockResolvedValue(planned),
    deliverToGodot: vi
      .fn<Exports["deliverToGodot"]>()
      .mockResolvedValue({ receipt: fixture.result, resPath: plan.resPath }),
    list: vi
      .fn<Exports["list"]>()
      .mockResolvedValue({ entries: [], issues: [] }),
    preparePng: vi.fn<Exports["preparePng"]>(),
    writePng: vi.fn<Exports["writePng"]>(),
    openWrittenPng: vi.fn<Exports["openWrittenPng"]>(),
  };
  const chooseGodotRoot = vi
    .fn<() => Promise<string | null>>()
    .mockResolvedValue(null);
  const onDelivered = vi.fn<(exportId: string) => void>();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GodotDeliverySection
        exports={createTanstackQueryUtils({ exports: commands }).exports}
        input={fixture.input}
        revision="R1"
        chooseGodotRoot={chooseGodotRoot}
        disabled={false}
        onDelivered={onDelivered}
      />
    </QueryClientProvider>
  );
  return { ...commands, chooseGodotRoot, onDelivered, user: userEvent.setup() };
}

async function press(name: string) {
  const button = await screen.findByRole("button", { name });
  await waitFor(() => {
    expect(button.hasAttribute("disabled")).toBeFalsy();
  });
  button.focus();
  await userEvent.keyboard("{Enter}");
}

describe("Godot delivery", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("chooses the Godot project once, shows the path and delivers by keyboard offline", async () => {
    const { chooseGodotRoot, saveGodotTarget, deliverToGodot, onDelivered } =
      setup({ status: "unset" });
    await press("Choose Godot project…");
    expect(saveGodotTarget).not.toHaveBeenCalled();
    screen.getByRole("button", { name: "Choose Godot project…" });
    expect(screen.queryByRole("alert")).toBeNull();

    chooseGodotRoot.mockResolvedValueOnce("/games/knight");
    await press("Choose Godot project…");
    await screen.findByText("Godot 4.8 · tested version");
    await screen.findByText("knight.png");
    screen.getByText("res://gameartcraft/");
    expect(deliverToGodot).not.toHaveBeenCalled();
    await press("Deliver R1 to Godot");
    await waitFor(() => {
      expect(onDelivered).toHaveBeenCalledWith(fixture.result.exportId);
    });
    expect(chooseGodotRoot).toHaveBeenCalledTimes(2);
  });

  it("explains a refused folder and keeps the choice open", async () => {
    const { chooseGodotRoot, saveGodotTarget } = setup({ status: "unset" });
    chooseGodotRoot.mockResolvedValueOnce("/games/old");
    saveGodotTarget.mockRejectedValueOnce(
      new ORPCError("UNSUPPORTED_GODOT_VERSION")
    );
    await press("Choose Godot project…");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("not made with Godot 4");
    screen.getByRole("button", { name: "Choose Godot project…" });
  });

  it("reports a missing root beside the actions that recover it", async () => {
    const { godotTarget } = setup({
      status: "unavailable",
      root: "/games/knight",
      reason: "GODOT_ROOT_MISSING",
    });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("is not available");
    expect(screen.queryByRole("button", { name: /^Deliver/u })).toBeNull();
    screen.getByRole("button", { name: "Change…" });
    godotTarget.mockResolvedValue(ready);
    await press("Check again");
    await screen.findByRole("button", { name: "Deliver R1 to Godot" });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("does not offer to write over an earlier delivery", async () => {
    setup(ready, {
      ...plan,
      state: {
        kind: "delivered",
        exportId: fixture.result.exportId,
        revisionId: fixture.input.revisionId,
      },
    });
    await screen.findByText(/^Already delivered as E-/u);
    const deliver = screen.getByRole("button", { name: "Deliver R1 to Godot" });
    expect(deliver.hasAttribute("disabled")).toBeTruthy();
  });

  it("marks a version without a recorded import as not tested", async () => {
    setup({ ...ready, godotVersion: "4.3", tested: false });
    await expect(
      screen.findByText("Godot 4.3 · not a tested version")
    ).resolves.toBeTruthy();
  });
});
