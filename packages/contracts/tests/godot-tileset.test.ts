import { describe, expect, it } from "vitest";
import type { z } from "zod";

import {
  godotTilesetDeliveryResultSchema,
  godotTilesetDeliverySchema,
  godotTilesetErrors,
  godotTilesetInputSchema,
  godotTilesetResultSchema,
  godotTilesetViewSchema,
  nativeGodotTilesetPictureResultSchema,
  recordGodotTilesetCheckInputSchema,
  sentTilesetsResultSchema,
  startGodotTilesetInputSchema,
} from "../src/index";
import fixture from "./fixtures/godot-tileset.json";

function expectAll(schema: z.ZodType, examples: readonly unknown[]) {
  for (const example of examples) {
    expect(schema.parse(example)).toStrictEqual(example);
  }
}

describe("Godot tileset delivery contract", () => {
  it("reads the examples shared with Rust", () => {
    expectAll(godotTilesetViewSchema, fixture.views);
    expectAll(godotTilesetDeliverySchema, fixture.deliveries);
    expectAll(godotTilesetInputSchema, [fixture.input]);
    expectAll(startGodotTilesetInputSchema, fixture.startInputs);
    expectAll(recordGodotTilesetCheckInputSchema, [fixture.checkInput]);
    expectAll(sentTilesetsResultSchema, [{ Ok: fixture.sent }]);
    expectAll(nativeGodotTilesetPictureResultSchema, [{ Ok: fixture.picture }]);
    expect(fixture.errors.toSorted()).toStrictEqual(
      Object.keys(godotTilesetErrors).toSorted()
    );
    for (const error of fixture.errors) {
      expectAll(godotTilesetResultSchema, [{ Err: error }]);
      expectAll(godotTilesetDeliveryResultSchema, [{ Err: error }]);
    }
  });

  it("refuses a problem that names no tile", () => {
    const [view] = fixture.views;
    const parse = (places: readonly unknown[]) =>
      godotTilesetViewSchema.safeParse({
        ...view,
        problems: [{ kind: "empty", places }],
      });
    expect(parse([{ x: 0, y: 0 }]).success).toBeTruthy();
    expect(parse([]).success).toBeFalsy();
  });
});
