import { tmpdir } from "node:os";
import path from "node:path";

import { tilesetStepResultSchema } from "@gameartcraft/contracts";
import { describe, expect, it, vi } from "vitest";

import tilesetExamples from "../../../packages/contracts/tests/fixtures/tilesets.json";
import { withFreeSpace } from "../src/worker/free-space";

const full = tilesetStepResultSchema.parse({
  StorageFull: { neededBytes: 1_258_291 },
});

describe("free space of a full disk", () => {
  it("adds what the project's disk has left", async () => {
    const result = await withFreeSpace(
      full,
      async () => await Promise.resolve(tmpdir())
    );
    expect(tilesetStepResultSchema.parse(result)).toMatchObject(full);
    expect(result).toHaveProperty("StorageFull.freeBytes");
  });

  it.each([
    ["the folder is gone", path.join(tmpdir(), "gameartcraft-no-such-folder")],
    ["the project was closed", null],
  ])("leaves the answer as it is when %s", async (_, folder) => {
    await expect(
      withFreeSpace(full, async () => await Promise.resolve(folder))
    ).resolves.toStrictEqual(full);
  });

  it("does not ask for the folder of a saved result", async () => {
    const saved = tilesetStepResultSchema.parse({
      Ok: tilesetExamples.derived,
    });
    const folder = vi.fn<() => Promise<string | null>>();
    await expect(withFreeSpace(saved, folder)).resolves.toBe(saved);
    expect(folder).not.toHaveBeenCalled();
  });
});
