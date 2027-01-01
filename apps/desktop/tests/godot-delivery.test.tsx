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
import type { RevisionEntry } from "../src/renderer/features/candidates/ui/import-session";
import { GodotDeliverySection } from "../src/renderer/features/exports/ui/godot-delivery";

type Client = ContractRouterClient<typeof contract>;
type Exports = Client["exports"];
const olderId = "019b56f0-0000-4000-8000-0000000000a1";
const previousExportId = "0e7a1c22-0000-4000-8000-0000000000b1";

function revision(id: string, activeRevision: boolean): RevisionEntry {
  const saved = {
    resultId: id,
    sourceId: fixture.result.revision.sourceId,
    imagePath: "revision.png",
    recordPath: "record.json",
  };
  return {
    ...saved,
    approvedRevision: { ...fixture.result.revision, revisionId: id },
    revisionResult: {
      ...saved,
      sha256: fixture.result.revision.sha256,
      ...fixture.result.actualSize,
      hasAlpha: true,
    },
    activeRevision,
    assetName: "Knight",
  };
}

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

function setup(
  target: GodotTarget,
  planned = plan,
  kit?: Parameters<typeof GodotDeliverySection>[0]["kit"]
) {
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
      .mockResolvedValue({ ...fixture.result, resPath: plan.resPath }),
    list: vi
      .fn<Exports["list"]>()
      .mockResolvedValue({ entries: [], issues: [] }),
    preparePng: vi.fn<Exports["preparePng"]>().mockResolvedValue({
      sourceSize: fixture.result.sourceSize,
      targetSize: fixture.result.targetSize,
      actualSize: fixture.result.actualSize,
      hd: false,
      palette: null,
      blockFactor: null,
    }),
    writePng: vi.fn<Exports["writePng"]>(),
    openWrittenPng: vi.fn<Exports["openWrittenPng"]>(),
  };
  const assets = {
    approvedRevisionPreview: vi
      .fn<Client["assets"]["approvedRevisionPreview"]>()
      .mockResolvedValue("data:image/png;base64,ZmFrZQ=="),
  };
  const chooseGodotRoot = vi
    .fn<() => Promise<string | null>>()
    .mockResolvedValue(null);
  const onDelivered = vi.fn<(exportId: string) => void>();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GodotDeliverySection
        leads
        orpc={createTanstackQueryUtils({ exports: commands, assets })}
        input={fixture.input}
        revision={planned.state.kind === "new" ? "R1" : "R2"}
        revisions={[
          revision(fixture.input.revisionId, true),
          revision(olderId, false),
        ]}
        frame={{
          src: "data:image/png;base64,ZmFrZQ==",
          size: fixture.result.actualSize,
          label: "Prepared R2",
          identity: fixture.input.revisionId,
          hd: false,
        }}
        chooseGodotRoot={chooseGodotRoot}
        disabled={false}
        onDelivered={onDelivered}
        kit={kit}
      />
    </QueryClientProvider>
  );
  return {
    ...commands,
    ...assets,
    chooseGodotRoot,
    onDelivered,
    user: userEvent.setup(),
  };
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
    // Delivering is the next step, so its button takes the focus.
    const deliver = screen.getByRole("button", { name: "Deliver R1 to Godot" });
    await waitFor(() => {
      expect(document.activeElement).toBe(deliver);
    });
    await userEvent.setup().keyboard("{Enter}");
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

  it("redelivers a new Revision only on request and names the delivery it replaces", async () => {
    const { deliverToGodot, approvedRevisionPreview, onDelivered } = setup(
      ready,
      {
        ...plan,
        state: {
          kind: "delivered",
          exportId: previousExportId,
          revisionId: olderId,
        },
      }
    );
    const group = await screen.findByRole("group", { name: "Redelivery" });
    expect(group.textContent).toContain("In Godot nowR1 · E-0E7A");
    expect(group.textContent).toContain("RedeliverR2 · not written");
    await waitFor(() => {
      expect(group.querySelectorAll("img")).toHaveLength(2);
    });
    expect(approvedRevisionPreview.mock.lastCall?.[0].revisionId).toBe(olderId);
    screen.getByText(/^Only knight\.png is replaced/u);
    expect(deliverToGodot).not.toHaveBeenCalled();
    await press("Redeliver R2 to Godot");
    await waitFor(() => {
      expect(onDelivered).toHaveBeenCalledWith(fixture.result.exportId);
    });
    expect(deliverToGodot.mock.lastCall?.[0]).toStrictEqual({
      ...fixture.input,
      replacesExportId: previousExportId,
    });
  });

  it("keeps a file changed outside the app and offers another check", async () => {
    const { planGodotDelivery } = setup(ready, {
      ...plan,
      state: {
        kind: "changed",
        exportId: previousExportId,
        revisionId: olderId,
      },
    });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("was changed outside GameArtCraft");
    const redeliver = screen.getByRole("button", {
      name: "Redeliver R2 to Godot",
    });
    expect(redeliver.hasAttribute("disabled")).toBeTruthy();
    planGodotDelivery.mockResolvedValue(plan);
    await press("Check again");
    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull();
    });
  });

  it("does not offer to deliver the Revision that is already there", async () => {
    setup(ready, {
      ...plan,
      state: {
        kind: "delivered",
        exportId: fixture.result.exportId,
        revisionId: fixture.input.revisionId,
      },
    });
    await screen.findByText(/^Already delivered as E-/u);
    expect(screen.queryByRole("group", { name: "Redelivery" })).toBeNull();
    const deliver = screen.getByRole("button", { name: "Deliver R2 to Godot" });
    expect(deliver.hasAttribute("disabled")).toBeTruthy();
  });

  it.each([
    [String.raw`\\?\C:\Games\Demo`, String.raw`C:\Games\Demo`],
    [String.raw`\\?\UNC\nas\games`, String.raw`\\nas\games`],
  ])("shows the resolved Windows root %s as %s", async (root, shown) => {
    setup({ ...ready, root });
    const path = await screen.findByText(shown);
    expect(path.title).toBe(shown);
  });

  it("marks a version without a recorded import as not tested", async () => {
    setup({ ...ready, godotVersion: "4.3", tested: false });
    await expect(
      screen.findByText("Godot 4.3 · not a tested version")
    ).resolves.toBeTruthy();
  });

  it("leads from a picture of a UI kit to the kit's manifest and still delivers alone", async () => {
    const handleOpen = vi.fn<() => void>();
    const { deliverToGodot } = setup(ready, plan, {
      name: "Brass UI Kit",
      handleOpen,
    });
    await press("Open asset manifest");
    expect(handleOpen).toHaveBeenCalledOnce();
    await press("Deliver R1 to Godot");
    expect(deliverToGodot).toHaveBeenCalledOnce();
  });
});
