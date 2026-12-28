import { describe, expect, it } from "vitest";

import {
  approveTilesetInputSchema,
  buildTerrainInputSchema,
  deriveTilesetInputSchema,
  drawTerrainInputSchema,
  nativeTerrainPictureResultSchema,
  nativeTilesetInspectionResultSchema,
  startJobInputSchema,
  terrainSourceInputSchema,
  tilesetApprovalResultSchema,
  tilesetErrorSchema,
  tilesetListResultSchema,
  tilesetStepResultSchema,
} from "../src";
import tilesets from "./fixtures/tilesets.json";

const [platform, texture, again] = tilesets.startInputs;

function starts(change: object, input: object | undefined = platform) {
  return startJobInputSchema.safeParse({ ...input, ...change }).success;
}

function sized(width: number, height = width) {
  const settings = { ...texture?.settings, targetSize: { width, height } };
  return starts({ settings }, texture);
}

describe("Tilesets contract", () => {
  it("round trips every input and result", () => {
    for (const input of tilesets.startInputs) {
      expect(startJobInputSchema.parse(input)).toStrictEqual(input);
    }
    for (const input of tilesets.deriveInputs) {
      expect(deriveTilesetInputSchema.parse(input)).toStrictEqual(input);
    }
    for (const input of tilesets.approveInputs) {
      expect(approveTilesetInputSchema.parse(input)).toStrictEqual(input);
    }
    const list = { Ok: tilesets.list };
    expect(tilesetListResultSchema.parse(list)).toStrictEqual(list);
    for (const Ok of tilesets.inspections) {
      expect(nativeTilesetInspectionResultSchema.parse({ Ok })).toStrictEqual({
        Ok,
      });
    }
    const derived = { Ok: tilesets.derived };
    expect(tilesetStepResultSchema.parse(derived)).toStrictEqual(derived);
    for (const StorageFull of tilesets.storageFull) {
      expect(tilesetStepResultSchema.parse({ StorageFull })).toStrictEqual({
        StorageFull,
      });
    }
    for (const input of tilesets.drawTerrainInputs) {
      expect(drawTerrainInputSchema.parse(input)).toStrictEqual(input);
    }
    for (const input of tilesets.buildTerrainInputs) {
      expect(buildTerrainInputSchema.parse(input)).toStrictEqual(input);
    }
    for (const input of tilesets.terrainSourceInputs) {
      expect(terrainSourceInputSchema.parse(input)).toStrictEqual(input);
    }
    const drawn = { Ok: tilesets.terrainPicture };
    expect(nativeTerrainPictureResultSchema.parse(drawn)).toStrictEqual(drawn);
    const approval = { Ok: tilesets.approval };
    expect(tilesetApprovalResultSchema.parse(approval)).toStrictEqual(approval);
    expect(tilesetErrorSchema.options).toStrictEqual(tilesets.errors);
  });

  it("saves the description as the prompt and nothing else", () => {
    expect(starts({ prompt: "Something else" })).toBeFalsy();
  });

  it("keeps a tileset apart from the other ways to generate", () => {
    const id = "00000000-0000-4000-8000-000000000099";
    expect(starts({ referenceRevisionId: id })).toBeFalsy();
    expect(starts({ candidateCount: 1, editRevisionId: id })).toBeFalsy();
    expect(starts({ candidateCount: 2 }, again)).toBeFalsy();
  });

  it("takes one square tile of 16 to 512 pixels", () => {
    expect([16, 48, 512].map((size) => sized(size))).toStrictEqual([
      true,
      true,
      true,
    ]);
    expect([sized(15), sized(513), sized(64, 32)]).toStrictEqual([
      false,
      false,
      false,
    ]);
  });
});
