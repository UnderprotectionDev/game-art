import { spawnSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import { z } from "zod";

const report = z.object({
  ok: z.boolean(),
  engine: z.string().regex(/^4\.8-stable\b/u),
  errors: z.array(z.string()),
  grounds: z.array(
    z.object({
      name: z.string(),
      joins: z.number(),
      mismatched: z.number(),
      broken: z.number(),
      tiles: z.array(z.number()),
    })
  ),
});

const project = resolve(
  import.meta.dirname,
  "../../../../apps/desktop/tests/fixtures/godot-terrain"
);

/** Paints a path and an island with Godot's terrain brush and an atlas that
 * GameArtCraft saved. `evidence` is a path without an extension. */
export function checkGodotTerrain(
  godot: string,
  atlas: string,
  tileSize: number,
  evidence: string
) {
  const picture = `${evidence}.png`;
  const run = spawnSync(
    godot,
    [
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
    ],
    { encoding: "utf-8", timeout: 90_000, windowsHide: true }
  );
  const line = run.stdout.split(/\r?\n/u).find((text) => text.startsWith("{"));
  const payload: unknown = JSON.parse(line ?? "null");
  writeFileSync(`${evidence}.json`, JSON.stringify(payload, null, 2));
  const checked = report.parse(payload);
  expect(checked.errors).toStrictEqual([]);
  expect(run.status).toBe(0);
  expect(checked.grounds.map(({ name }) => name)).toStrictEqual([
    "path",
    "island",
  ]);
  for (const ground of checked.grounds) {
    expect(ground).toMatchObject({ joins: 432, mismatched: 0, broken: 0 });
  }
  expect(existsSync(picture)).toBeTruthy();
}
