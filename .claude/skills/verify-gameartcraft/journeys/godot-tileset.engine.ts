import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";

import { z } from "zod";

const fixture = resolve(
  import.meta.dirname,
  "../../../../apps/desktop/tests/fixtures/godot-tileset"
);

const point = z.tuple([z.int(), z.int()]);
const tile = z.object({
  alternative: z.int(),
  atlas: point,
  sourceId: z.int(),
});
const report = z.object({
  cells: z.array(tile.extend({ cell: point })).min(1),
  empty: z.int(),
  engine: z.string().regex(/^4\.8-stable\b/u),
  joins: z.int(),
  mismatched: z.int(),
  mismatches: z.array(z.tuple([point, point])),
  missing: z.int(),
  requested: z.int(),
  sourceIds: z.array(z.int()).min(1),
  terrainTiles: z.array(
    tile.extend({
      bits: z.record(z.string(), z.int()),
      terrain: z.int(),
      terrainSet: z.int(),
    })
  ),
  uid: z.string().startsWith("uid://"),
});
const image = z.object({
  pixels: z.string().regex(/^[a-f0-9]{64}$/u),
  png: z.string(),
  size: point,
});
const paintReport = z.object({
  brush: z.literal("Paint terrain"),
  cells: z.int().positive(),
  strokes: z.int().positive(),
});

type Point = z.infer<typeof point>;

interface Project {
  dir: string;
  godot: string;
}

interface Stroke {
  /** Inclusive corners of the area covered by a serpentine brush stroke. */
  from: Point;
  to: Point;
  terrain?: string;
}

interface PaintPlan {
  project: Project;
  strokes: Stroke[];
  terrain: string;
  /** File name including .tres, inside res://gameartcraft. */
  tileSet: string;
}

const snapshot = z.object({ check: report, render: image });
type Snapshot = z.infer<typeof snapshot>;

export function openFixture(dir: string, godot: string): Project {
  mkdirSync(dirname(resolve(dir)), { recursive: true });
  cpSync(fixture, dir, { errorOnExist: true, force: false, recursive: true });
  return { dir: resolve(dir), godot };
}

function readReport(log: string) {
  const json = log.split(/\r?\n/u).find((line) => line.startsWith("{"));
  const result: unknown = json === undefined ? null : JSON.parse(json);
  return result;
}

function run(project: Project, args: string[]) {
  const process = spawnSync(
    project.godot,
    ["--path", project.dir, "--language", "en", ...args],
    {
      encoding: "utf-8",
      timeout: 90_000,
      windowsHide: true,
    }
  );
  if (
    process.error ||
    process.status !== 0 ||
    /(?:SCRIPT ERROR|^ERROR):/mu.test(process.stderr ?? "")
  ) {
    throw new Error(
      `Godot failed (${process.status}) ${args.join(" ")}\n${process.error ?? ""}\n${process.stdout ?? ""}\n${process.stderr ?? ""}`
    );
  }
  return readReport(process.stdout);
}

export function reimport(project: Project) {
  run(project, ["--headless", "--import"]);
}

export function paint({ project, tileSet, terrain, strokes }: PaintPlan) {
  if (!/^[\w.-]+\.tres$/u.test(tileSet)) {
    throw new Error("Expected a TileSet file name in gameartcraft.");
  }
  if (
    !strokes.length ||
    !strokes.every(
      ({ from, to }) =>
        point.safeParse(from).success && point.safeParse(to).success
    )
  ) {
    throw new Error("Expected at least one stroke with integer coordinates.");
  }
  const scene = readFileSync(resolve(fixture, "proof.tscn"), "utf-8");
  writeFileSync(
    resolve(project.dir, "proof.tscn"),
    scene.replace("gameartcraft/proof.tres", `gameartcraft/${tileSet}`)
  );
  writeFileSync(
    resolve(project.dir, "paint.json"),
    JSON.stringify({ terrain, strokes })
  );
  reimport(project);
  return paintReport.parse(
    run(project, [
      "--headless",
      "--resolution",
      "1600x1000",
      "--editor",
      "--",
      "paint",
    ])
  );
}

export function check(project: Project) {
  return report.parse(
    run(project, ["--headless", "--script", "res://proof.gd", "--", "check"])
  );
}

export function render(project: Project, png: string) {
  const log = resolve(project.dir, ".godot/tileset-proof-render.log");
  rmSync(log, { force: true });
  const args = [
    "--path",
    project.dir,
    "--log-file",
    log,
    "--script",
    "res://proof.gd",
    "--",
    "render",
    resolve(png),
  ];
  const launcher = resolve(project.dir, "render-isolated.ps1");
  const child = spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      launcher,
    ],
    {
      encoding: "utf-8",
      env: {
        ...process.env,
        GAC_TILESET_RENDER_ARGS: JSON.stringify(args),
        GAC_TILESET_RENDER_EXE: resolve(project.godot),
      },
      timeout: 90_000,
      windowsHide: true,
    }
  );
  const output = existsSync(log) ? readFileSync(log, "utf-8") : "";
  if (
    child.error ||
    child.status !== 0 ||
    /(?:SCRIPT ERROR|^ERROR):/mu.test(output)
  ) {
    throw new Error(
      `Godot's isolated render failed (${child.status})\n${child.error ?? ""}\n${child.stderr ?? ""}\n${output}`
    );
  }
  return image.parse(readReport(output));
}

export function compare(before: Snapshot, after: Snapshot) {
  for (const key of ["uid", "sourceIds", "cells", "terrainTiles"] as const) {
    if (!isDeepStrictEqual(before.check[key], after.check[key])) {
      throw new Error(`TileSet redelivery changed ${key}.`);
    }
  }
  if (!isDeepStrictEqual(before.render.size, after.render.size)) {
    throw new Error("TileSet redelivery changed render dimensions.");
  }
  if (before.render.pixels === after.render.pixels) {
    throw new Error("TileSet redelivery did not change the rendered pixels.");
  }
}

function loadSnapshot(file: string) {
  const payload: unknown = JSON.parse(readFileSync(file, "utf-8"));
  return snapshot.parse(payload);
}

const terrainStrokes: Stroke[] = [
  { from: [1, 1], to: [20, 13] },
  { from: [4, 3], to: [8, 6], terrain: "Upper" },
  { from: [10, 6], to: [13, 8], terrain: "Upper" },
  { from: [12, 8], to: [17, 10], terrain: "Upper" },
];

const platformStrokes: Stroke[] = [
  { from: [1, 1], to: [10, 6] },
  { from: [14, 2], to: [18, 5] },
  { from: [6, 6], to: [8, 11] },
  { from: [8, 9], to: [14, 11] },
];

function proveStandIn(dir: string, godot: string, kind: string) {
  const project = openFixture(dir, godot);
  const isTerrain = kind === "terrain";
  const generate = (version: "old" | "new") =>
    run(project, [
      "--headless",
      "--script",
      "res://stand_in.gd",
      "--",
      kind,
      version,
    ]);
  const capture = (version: "before" | "after") => {
    const evidence = {
      check: check(project),
      render: render(project, resolve(dir, `${version}.png`)),
    };
    writeFileSync(
      resolve(dir, `${version}.json`),
      JSON.stringify(evidence, null, 2)
    );
    return evidence;
  };

  generate("old");
  const painted = paint({
    project,
    strokes: isTerrain ? terrainStrokes : platformStrokes,
    terrain: isTerrain ? "Lower" : "Platform",
    tileSet: "proof.tres",
  });
  const before = capture("before");
  const scene = resolve(dir, "proof.tscn");
  const resource = resolve(dir, "gameartcraft/proof.tres");
  const originalScene = readFileSync(scene);
  const originalResource = readFileSync(resource);
  generate("new");
  // Godot 4.8 detects a changed import by whole-second file timestamps.
  const changed = Math.floor(Date.now() / 1000) + 2;
  utimesSync(resolve(dir, "gameartcraft/proof.png"), changed, changed);
  reimport(project);
  const after = capture("after");
  compare(before, after);

  const {
    uid,
    sourceIds,
    requested,
    empty,
    missing,
    joins,
    mismatched,
    cells,
  } = before.check;
  const usedTiles = new Set(cells.map(({ atlas }) => atlas.join(","))).size;
  if (
    usedTiles < 3 ||
    !readFileSync(scene).equals(originalScene) ||
    !readFileSync(resource).equals(originalResource)
  ) {
    throw new Error(
      `The ${kind} stand-in did not preserve a painted map after swapping just the atlas.`
    );
  }
  console.log(
    JSON.stringify({
      kind,
      ...painted,
      uid,
      sourceIds,
      requested,
      empty,
      missing,
      joins,
      mismatched,
      usedTiles,
      renders: [before.render, after.render],
    })
  );
}

function main(args: string[]) {
  const [mode, first, second] = args;
  if (first !== undefined && second !== undefined) {
    if (mode === "compare") {
      compare(loadSnapshot(first), loadSnapshot(second));
      return;
    }
    if (mode === "stand-in") {
      for (const kind of ["terrain", "platform23", "platform47"]) {
        proveStandIn(resolve(second, kind), resolve(first), kind);
      }
      return;
    }
  }
  throw new Error(
    "Usage: bun godot-tileset.engine.ts compare before.json after.json\n" +
      "       bun godot-tileset.engine.ts stand-in Godot.exe evidence-dir"
  );
}

if (import.meta.main) {
  main(process.argv.slice(2));
}
