import { describe, expect, it } from "vitest";
import type { z } from "zod";

import {
  godotUiKitDeliveryResultSchema,
  godotUiKitDeliverySchema,
  godotUiKitErrors,
  godotUiKitFileInputSchema,
  godotUiKitInputSchema,
  godotUiKitResultSchema,
  godotUiKitViewSchema,
  startGodotUiKitInputSchema,
  uiManifestSchema,
} from "../src/index";
import fixture from "./fixtures/godot-ui-kit.json";

function expectAll(schema: z.ZodType, examples: readonly unknown[]) {
  expect(examples).not.toHaveLength(0);
  for (const example of examples) {
    expect(schema.parse(example)).toStrictEqual(example);
  }
}

describe("Godot UI kit contract", () => {
  it("reads the examples shared with Rust", () => {
    expectAll(godotUiKitInputSchema, fixture.inputs);
    expectAll(startGodotUiKitInputSchema, fixture.startInputs);
    expectAll(godotUiKitFileInputSchema, fixture.fileInputs);
    expectAll(godotUiKitViewSchema, fixture.views);
    expectAll(godotUiKitDeliverySchema, fixture.deliveries);
    expect(fixture.views.map(({ disk }) => disk.kind)).toStrictEqual([
      "new",
      "delivered",
      "edited",
      "open",
    ]);
    expect(fixture.errors.toSorted()).toStrictEqual(
      Object.keys(godotUiKitErrors).toSorted()
    );
    const errors = fixture.errors.map((Err) => ({ Err }));
    expectAll(godotUiKitResultSchema, errors);
    expectAll(godotUiKitDeliveryResultSchema, errors);
  });

  it("reads the manifest that the core wrote", () => {
    const [, view] = fixture.views;
    const manifest = uiManifestSchema.parse(
      JSON.parse(view?.manifest.text ?? "")
    );
    const delivered = view?.pieces.flatMap(({ piece, delivered: picture }) =>
      picture === null
        ? []
        : [
            [
              piece,
              {
                path: picture.resPath,
                width: picture.width,
                height: picture.height,
                sha256: picture.sha256,
              },
            ],
          ]
    );
    expect(Object.entries(manifest.pictures)).toStrictEqual(delivered);
    expect(
      uiManifestSchema.safeParse({
        ...manifest,
        pictures: { hovered: manifest.pictures.ready },
      }).success
    ).toBeFalsy();
  });

  it("starts with one or more pieces, each named once", () => {
    const [input] = fixture.startInputs;
    for (const pieces of [[], ["ready", "ready"]]) {
      expect(
        startGodotUiKitInputSchema.safeParse({ ...input, pieces }).success
      ).toBeFalsy();
    }
  });
});
