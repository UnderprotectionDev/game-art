import { spawnSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import { z } from "zod";

import { runIsolatedGodot } from "./godot-tileset.engine";

const report = z.object({
  ok: z.boolean(),
  engine: z.string().regex(/^4\.8-stable\b/u),
  errors: z.array(z.string()),
  grounds: z.array(
    z.object({
      name: z.string(),
      /** Cells of the filled area without a tile. */
      empty: z.number(),
      joins: z.number(),
      mismatched: z.number(),
      /** Neighbours that don't meet at a corner next to an empty cell. */
      mismatchedAtRim: z.number(),
      broken: z.number(),
      tiles: z.array(z.number()),
    })
  ),
});

const project = resolve(
  import.meta.dirname,
  "../../../../apps/desktop/tests/fixtures/godot-terrain"
);

/** Paints a path, an island and two areas with an open rim with Godot's
 * terrain brush and an atlas that GameArtCraft saved. `evidence` is a path
 * without an extension. */
export function checkGodotTerrain(
  godot: string,
  atlas: string,
  tileSize: number,
  evidence: string
) {
  const picture = `${evidence}.png`;
  const args = [
    "--path",
    project,
    "--position",
    "-10000,-10000",
    "--script",
    "res://check.gd",
    "--",
    atlas,
    String(tileSize),
    picture,
  ];
  const run =
    process.platform === "win32"
      ? undefined
      : spawnSync(godot, args, {
          encoding: "utf-8",
          timeout: 90_000,
        });
  const output = run
    ? run.stdout
    : runIsolatedGodot(godot, `${evidence}.log`, args);
  const line = output.split(/\r?\n/u).find((text) => text.startsWith("{"));
  const payload: unknown = JSON.parse(line ?? "null");
  writeFileSync(`${evidence}.json`, JSON.stringify(payload, null, 2));
  const checked = report.parse(payload);
  expect(checked.errors).toStrictEqual([]);
  if (run) {
    expect(run.status).toBe(0);
  }
  const whole = { empty: 0, joins: 432, mismatched: 0, broken: 0 };
  // The outermost ring of 18 by 12 cells stays empty.
  const open = { empty: 56, joins: 294, mismatched: 0, broken: 0 };
  expect(checked.grounds).toMatchObject([
    { name: "path", ...whole, mismatchedAtRim: 0 },
    { name: "island", ...whole, mismatchedAtRim: 0 },
    { name: "open upper", ...open, mismatchedAtRim: 0 },
    { name: "open lower", ...open },
  ]);
  for (const ground of checked.grounds.slice(0, 2)) {
    const masks = ground.tiles.map((tile) => (tile - 1) % 16);
    expect(masks).toContain(0);
    expect(masks).toContain(15);
    expect(masks.some((mask) => mask > 0 && mask < 15)).toBeTruthy();
  }
  expect(existsSync(picture)).toBeTruthy();
}
