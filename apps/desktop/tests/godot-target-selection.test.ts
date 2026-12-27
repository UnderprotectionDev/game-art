import { describe, expect, it, vi } from "vitest";

import { createGodotTarget } from "../src/worker/godot-target";

type Core = Parameters<typeof createGodotTarget>[1];

const projectId = "019b56f0-0000-4000-8000-000000000003";
const otherProject = "019b56f0-0000-4000-8000-000000000004";
const root = "/games/knight";

function setup(owner: string | null, shuttingDown = false) {
  let picked = owner === null ? undefined : { file: root, projectId: owner };
  const core = {
    inspectGodotTarget: vi
      .fn<Core["inspectGodotTarget"]>()
      .mockResolvedValue({ Err: "TARGET_UNREADABLE" }),
    saveGodotTarget: vi
      .fn<Core["saveGodotTarget"]>()
      .mockResolvedValue({ Err: "NOT_GODOT_PROJECT" }),
  };
  const target = createGodotTarget(
    {
      current: () => picked,
      consume: () => {
        const value = picked;
        picked = undefined;
        return value;
      },
    },
    core,
    () => shuttingDown
  );
  return { core, target };
}

describe("picked Godot folder", () => {
  it("is still there to save after it was inspected", async () => {
    const { core, target } = setup(projectId);
    const picked = { projectId, folder: "picked" } as const;
    const inside = { projectId, folder: "inside" } as const;
    await target.inspectGodotTarget(picked);
    await target.inspectGodotTarget(inside);
    await target.saveGodotTarget(inside);
    expect(core.inspectGodotTarget.mock.calls).toStrictEqual([
      [picked, root],
      [inside, root],
    ]);
    expect(core.saveGodotTarget.mock.calls).toStrictEqual([[inside, root]]);
  });

  it("is saved once", async () => {
    const { core, target } = setup(projectId);
    await target.saveGodotTarget({ projectId });
    await expect(target.saveGodotTarget({ projectId })).resolves.toStrictEqual({
      Err: "GODOT_ROOT_REQUIRED",
    });
    expect(core.saveGodotTarget).toHaveBeenCalledOnce();
  });

  it.each([null, otherProject])(
    "is required for this project, not %s",
    async (owner) => {
      const { core, target } = setup(owner);
      await expect(
        target.inspectGodotTarget({ projectId, folder: "picked" })
      ).resolves.toStrictEqual({ Err: "GODOT_ROOT_REQUIRED" });
      await expect(
        target.saveGodotTarget({ projectId })
      ).resolves.toStrictEqual({ Err: "GODOT_ROOT_REQUIRED" });
      expect(core.inspectGodotTarget).not.toHaveBeenCalled();
      expect(core.saveGodotTarget).not.toHaveBeenCalled();
    }
  );

  it("is not needed to look at the connected folder", async () => {
    const { core, target } = setup(null);
    const saved = { projectId, folder: "saved" } as const;
    await target.inspectGodotTarget(saved);
    expect(core.inspectGodotTarget.mock.calls).toStrictEqual([[saved]]);
  });

  it("is refused while the worker shuts down", async () => {
    const { core, target } = setup(projectId, true);
    await expect(
      target.inspectGodotTarget({ projectId, folder: "saved" })
    ).resolves.toStrictEqual({ Err: "PROJECT_REQUIRED" });
    await expect(target.saveGodotTarget({ projectId })).resolves.toStrictEqual({
      Err: "PROJECT_REQUIRED",
    });
    expect(core.inspectGodotTarget).not.toHaveBeenCalled();
    expect(core.saveGodotTarget).not.toHaveBeenCalled();
  });
});
