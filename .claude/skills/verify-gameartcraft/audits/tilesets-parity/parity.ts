// Compares the approved Tilesets screens with their Paper exports.
//
//   bun .claude/skills/verify-gameartcraft/audits/tilesets-parity/parity.ts \
//     --baseline /abs/paper/png --out /abs/evidence [--scene terrain] [--skip-capture]
//
// Needs the ux-audit build. It captures the state scenes at
// 1440 × 900 in a hidden window, writes one diff PNG per screen and prints the
// share of differing pixels. The baselines are read, never written.
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { parseArgs } from "node:util";
import { inflateSync } from "node:zlib";

import { PNG } from "pngjs";

const root = resolve(import.meta.dirname, "../../../../..");
const { values } = parseArgs({
  options: {
    baseline: { type: "string", default: process.env.TILESETS_BASELINE },
    out: { type: "string", default: process.env.UX_OUT },
    scene: { type: "string" },
    "skip-capture": { type: "boolean", default: false },
  },
});
const { baseline, out } = values;
if (baseline === undefined || out === undefined) {
  throw new Error("Pass --baseline <folder of Paper PNGs> and --out <folder>");
}

/** Paper export → state in features/_states/scenes/<scene>.tsx. */
const scenes = {
  tilesets: {
    a1EC: "platform-form",
    a21J: "platform-form-tiles",
    a2HI: "platform-form-thin",
    a1SZ: "texture-form",
    a239: "making",
    a1T1: "set-check",
    a2L6: "extra-tiles",
    a257: "missing-tile",
    a2J8: "missing-tile-filled",
    a2PD: "approved",
    a1ED: "texture-seams",
    a275: "texture-fill",
    a1T0: "terrain-form",
    a29J: "terrain-misfit",
  },
  terrain: {
    a2B2: "building",
    a1EE: "one-break",
    a2B3: "all-joins",
    a2N4: "edge-matched",
    a2B4: "ready",
    a1EF: "out-of-date",
    a2B5: "rebuilding",
    a2B6: "rebuild-failed",
    a1EG: "rebuilt",
  },
};
const screens = Object.entries(scenes)
  .filter(([scene]) => values.scene === undefined || values.scene === scene)
  .flatMap(([scene, states]) =>
    Object.entries(states).map(([screen, state]) => ({ scene, screen, state }))
  );
if (screens.length === 0) {
  throw new Error(`No scene ${values.scene}`);
}

if (!values["skip-capture"]) {
  const run = spawnSync(
    "bunx",
    [
      "playwright",
      "test",
      "-c",
      ".claude/skills/verify-gameartcraft/audits/state-machine/playwright.config.ts",
    ],
    {
      cwd: root,
      stdio: "inherit",
      env: {
        ...process.env,
        UX_OUT: resolve(out),
        GAC_SRGB_CAPTURE: "1",
        STATES_SCENES: [...new Set(screens.map(({ scene }) => scene))].join(
          ","
        ),
        STATES_ONLY: screens.map(({ state }) => state).join(","),
      },
    }
  );
  if (run.status !== 0) {
    throw new Error("The capture run failed");
  }
}

/** A channel step this large is a different colour, not rounding. */
const tolerance = 8;
/** A step this large is a different shape, not smoother or rougher text. */
const strong = 64;
// Title bar, page, status bar. Reported apart; nothing is left out.
const bands = [
  { name: "title bar", from: 0, to: 52 },
  { name: "body", from: 52, to: 870 },
  { name: "status bar", from: 870, to: 900 },
];

/** Name of the colour profile inside a PNG, null when it has none. */
function profileText(file: Buffer) {
  for (let at = 8; at < file.length; at += file.readUInt32BE(at) + 12) {
    if (file.toString("latin1", at + 4, at + 8) === "iCCP") {
      const chunk = file.subarray(at + 8, at + 8 + file.readUInt32BE(at));
      const packed = chunk.subarray(chunk.indexOf(0) + 2);
      return inflateSync(packed).toString("latin1").replaceAll("\0", "");
    }
  }
  return null;
}

const linear = Array.from({ length: 256 }, (_, value) => {
  const part = value / 255;
  return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
});
function encoded(value: number) {
  const part = Math.min(1, Math.max(0, value));
  return Math.round(
    255 * (part <= 0.0031308 ? part * 12.92 : 1.055 * part ** (1 / 2.4) - 0.055)
  );
}

/** Paper exports Display P3; the capture is sRGB. Same colours, other numbers. */
function readSrgb(path: string) {
  const file = readFileSync(path);
  const image = PNG.sync.read(file);
  const profile = profileText(file);
  if (profile === null || profile.includes("sRGB IEC")) {
    return image;
  }
  if (!profile.includes("Display P3")) {
    throw new Error(`${path} has a colour profile this script can't convert`);
  }
  const { data } = image;
  for (let at = 0; at < data.length; at += 4) {
    const r = linear[data[at]];
    const g = linear[data[at + 1]];
    const b = linear[data[at + 2]];
    data[at] = encoded(1.22494 * r - 0.22494 * g);
    data[at + 1] = encoded(-0.042057 * r + 1.042057 * g);
    data[at + 2] = encoded(-0.019638 * r - 0.078636 * g + 1.098274 * b);
  }
  return image;
}

const diffs = resolve(out, "diff");
mkdirSync(diffs, { recursive: true });
const percent = (count: number, total: number) =>
  `${((100 * count) / total).toFixed(3)}%`;
const report = [
  `screen | state | window | ${bands.map(({ name }) => name).join(" | ")} | body, strong`,
];
for (const { scene, screen, state } of screens) {
  const captures = resolve(out, scene);
  const file = readdirSync(captures).find(
    (name) => name.replace(/^\d+-/u, "") === `${state}.png`
  );
  if (file === undefined) {
    throw new Error(`No capture for ${state}`);
  }
  const paper = readSrgb(resolve(baseline, `${screen}.png`));
  const app = readSrgb(resolve(captures, file));
  const { width, height } = paper;
  if (app.width !== width || app.height !== height) {
    throw new Error(
      `${state} is ${app.width} × ${app.height}, Paper is ${width} × ${height}`
    );
  }
  const diff = new PNG({ width, height });
  const counts = bands.map(() => 0);
  let strongBody = 0;
  for (let y = 0; y < height; y += 1) {
    const band = bands.findIndex(({ from, to }) => y >= from && y < to);
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      const step = Math.max(
        Math.abs(paper.data[at] - app.data[at]),
        Math.abs(paper.data[at + 1] - app.data[at + 1]),
        Math.abs(paper.data[at + 2] - app.data[at + 2])
      );
      const off = step > tolerance;
      if (off) {
        counts[band] += 1;
        strongBody += band === 1 && step > strong ? 1 : 0;
      }
      // The matching page stays readable behind the marks.
      const grey = app.data[at + 1] * 0.35;
      diff.data[at] = off ? 255 : grey;
      diff.data[at + 1] = off ? 190 - Math.min(190, step * 1.5) : grey;
      diff.data[at + 2] = off ? 0 : grey;
      diff.data[at + 3] = 255;
    }
  }
  writeFileSync(resolve(diffs, `${screen}-${state}.png`), PNG.sync.write(diff));
  const all = counts.reduce((sum, count) => sum + count, 0);
  const area = (index: number) => width * (bands[index].to - bands[index].from);
  report.push(
    [
      screen,
      state,
      percent(all, width * height),
      ...counts.map((count, index) => percent(count, area(index))),
      percent(strongBody, area(1)),
    ].join(" | ")
  );
}
writeFileSync(resolve(out, "parity.txt"), `${report.join("\n")}\n`);
process.stdout.write(`${report.join("\n")}\n`);
