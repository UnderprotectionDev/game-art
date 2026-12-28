import { startJobInputSchema } from "@gameartcraft/contracts";
import type { StyleProfile } from "@gameartcraft/contracts";
import { describe, expect, it } from "vitest";

import {
  draftJob,
  draftName,
  draftProblem,
  newDraft,
  styleOptions,
} from "../src/renderer/features/tilesets/ui/tileset-draft";
import type { TilesetDraft } from "../src/renderer/features/tilesets/ui/tileset-models";

const platform = (surface: string, inside = "Soil"): TilesetDraft => ({
  ...newDraft,
  platform: { surface, inside, build: "hills" },
});
const sized = (
  artType: "pixelArt" | "hd",
  customSize: string
): TilesetDraft => ({
  ...platform("Grass"),
  output: { ...newDraft.output, tileSize: "custom", customSize, artType },
});
const ids = {
  projectId: "11111111-1111-4111-8111-111111111111",
  requestId: "22222222-2222-4222-8222-222222222222",
};

describe("tileset draft", () => {
  it.each([
    ["short mossy grass, hanging roots", "Short mossy grass"],
    ["Snow. Deep and soft", "Snow"],
    ["Grass 2.5 cm high", "Grass 2.5 cm high"],
    [", moss, roots", "Moss"],
    ["ice\ncold stone", "Ice cold stone"],
    ["...", "Platform tileset"],
    [
      "ancient mossy forest hills with hanging roots and broken pillars and very old stone paths",
      "Ancient mossy forest hills with hanging roots and broken pillars and very old",
    ],
    ["a".repeat(90), `A${"a".repeat(79)}`],
  ])("names %j after its first phrase", (surface, name) => {
    expect(draftName(platform(surface))).toBe(name);
  });

  it("asks for a platform set the core accepts", () => {
    const job = draftJob(platform("Short grass,\n moss", " Brown soil "));
    expect(job).toStrictEqual({
      prompt: "Surface: Short grass, moss\nInside: Brown soil",
      candidateCount: 4,
      settings: {
        artType: "pixelArt",
        targetSize: { width: 64, height: 64 },
        grid: "none",
        transparentBackground: true,
      },
      tileset: {
        name: "Short grass",
        content: {
          kind: "platform",
          surface: "Short grass, moss",
          inside: "Brown soil",
          set: 23,
        },
      },
    });
    expect(
      startJobInputSchema.safeParse({ ...job, ...ids }).success
    ).toBeTruthy();
  });

  it("asks for an opaque texture that repeats sideways in the chosen style", () => {
    const styleId = "33333333-3333-4333-8333-333333333333";
    const job = draftJob(
      {
        ...newDraft,
        kind: "texture",
        texture: { ground: "Sand", repeats: "sideways" },
        output: { ...newDraft.output, artType: "hd", tileSize: "128" },
      },
      styleId
    );
    expect(job).toMatchObject({
      prompt: "Sand",
      styleProfileId: styleId,
      settings: { artType: "hd", transparentBackground: false },
      tileset: { content: { kind: "texture", repeats: "sideways" } },
    });
    expect(
      startJobInputSchema.safeParse({ ...job, ...ids }).success
    ).toBeTruthy();
  });

  it.each([
    ["pixelArt", "15", "Enter a tile size from 16 to 128."],
    ["pixelArt", "16", undefined],
    ["pixelArt", "129", "Enter a tile size from 16 to 128."],
    ["hd", "512", undefined],
    ["hd", "513", "Enter a tile size from 16 to 512."],
    ["hd", "", "Enter a tile size from 16 to 512."],
  ] as const)("checks a %s tile of %s", (artType, size, problem) => {
    expect(draftProblem(sized(artType, size))).toBe(problem);
  });

  it("refuses words the request can't carry", () => {
    expect(draftProblem(platform("a".repeat(2001)))).toBe(
      "Shorten the surface to 2,000 characters."
    );
    expect(draftProblem(platform("Grass", " \n "))).toBe(
      "Describe the inside to turn on Generate."
    );
  });

  const profile: StyleProfile = {
    id: "33333333-3333-4333-8333-333333333333",
    name: "Ormancı pixel",
    rules: "Three tones for each color.",
    artType: "pixelArt",
    paletteId: "44444444-4444-4444-8444-444444444444",
    paletteLock: true,
    reference: null,
  };
  const palette = {
    id: "44444444-4444-4444-8444-444444444444",
    name: "Forest 24",
    colors: ["#102030"],
  };

  it("offers the saved style only for its own art type", () => {
    expect(
      styleOptions({
        profile,
        palettes: [palette],
        records: [],
        artType: "pixelArt",
      })
    ).toStrictEqual([
      {
        id: profile.id,
        label: "Ormancı pixel · Forest 24 locked",
        rules: "Three tones for each color.",
        palette: "Forest 24, locked",
      },
      { id: "", label: "No style" },
    ]);
    expect(
      styleOptions({
        profile,
        palettes: [palette],
        records: [],
        artType: "hd",
      })
    ).toStrictEqual([{ id: "", label: "No style" }]);
  });

  it("says why a style can't be sent", () => {
    const [missing] = styleOptions({
      profile,
      palettes: [],
      records: [],
      artType: "pixelArt",
    });
    expect(missing?.problem).toMatch(/palette/u);
    const styleWithMissingReference = {
      profile: {
        ...profile,
        paletteId: null,
        paletteLock: false,
        reference: {
          assetId: ids.projectId,
          revisionId: ids.requestId,
          sourceId: ids.projectId,
          sha256: "a".repeat(64),
        },
      },
      palettes: [],
      records: [],
      artType: "pixelArt" as const,
    };
    const [unapproved] = styleOptions({
      ...styleWithMissingReference,
      kind: "texture",
    });
    expect(unapproved?.problem).toMatch(/reference picture/u);
    const [platformStyle] = styleOptions({
      ...styleWithMissingReference,
      kind: "platform",
    });
    expect(platformStyle?.problem).toBeUndefined();
    expect(platformStyle?.rules).toBe(profile.rules);
  });
});
