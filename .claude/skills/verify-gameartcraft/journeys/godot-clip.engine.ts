import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import { z } from "zod";

export interface ExpectedWalk {
  animation: string;
  loop: boolean;
  cellWidth: number;
  cellHeight: number;
  pivotX: number;
  pivotY: number;
  anchorX: number;
  anchorY: number;
  frameIds: number[];
  hiddenFrameIds: number[];
  durationMs: number[];
}

const report = z.object({
  ok: z.boolean(),
  engine: z.string(),
  importErrors: z.array(z.string()),
  errors: z.array(z.string()),
  footPosition: z.tuple([z.number(), z.number()]).optional(),
});

export const godotClipFixture = resolve(
  import.meta.dirname,
  "../../../../apps/desktop/tests/fixtures/godot-clip"
);

export function importProblems(outputs: readonly (string | null)[]) {
  return outputs
    .flatMap((output) => (output ?? "").split(/\r?\n/u))
    .filter((line) => /(?:SCRIPT ERROR|ERROR):/u.test(line));
}

export function checkGodotWalk(
  godot: string,
  game: string,
  expected: ExpectedWalk,
  evidencePath: string
) {
  writeFileSync(resolve(game, "expected.json"), JSON.stringify(expected));
  const run = (args: string[]) =>
    spawnSync(godot, ["--path", game, ...args], {
      encoding: "utf-8",
      timeout: 90_000,
      windowsHide: true,
    });
  const imported = run(["--headless", "--import"]);
  const capture = resolve(game, ".godot/clip-proof-render.png");
  rmSync(capture, { force: true });
  const rendered = run([
    "--position=-10000,-10000",
    "--fixed-fps",
    "240",
    "--script",
    "res://check.gd",
    "--",
    "res://expected.json",
  ]);
  const reports = (rendered.stdout ?? "")
    .split(/\r?\n/u)
    .filter((line) => line.startsWith("{"));
  const payload: unknown = JSON.parse(reports[0] ?? "null");
  const checked = report.safeParse(payload);
  const importErrors = [
    ...importProblems([imported.stdout, imported.stderr, rendered.stderr]),
    ...[imported.error, rendered.error].flatMap((failure) =>
      failure === undefined ? [] : [failure.message]
    ),
    ...(checked.data?.importErrors ?? []),
  ];
  const evidence = {
    ...(checked.success
      ? z.looseObject(report.shape).parse(payload)
      : { ok: false }),
    expected,
    importErrors,
    importExitCode: imported.status,
    playbackExitCode: rendered.status,
  };
  writeFileSync(evidencePath, JSON.stringify(evidence, null, 2));
  if (existsSync(capture)) {
    copyFileSync(capture, evidencePath.replace(/\.json$/u, ".png"));
  }
  expect(reports, "Godot prints one JSON result").toHaveLength(1);
  expect(imported.status, "Godot imports in a separate headless process").toBe(
    0
  );
  expect(importErrors).toEqual([]);
  expect(checked.data?.engine).toMatch(/^4\.8-stable\b/u);
  expect(checked.data?.errors).toEqual([]);
  expect(rendered.status).toBe(0);
  expect(evidence.ok).toBe(true);
  expect(checked.data?.footPosition).toBeDefined();
  return checked.data?.footPosition;
}
