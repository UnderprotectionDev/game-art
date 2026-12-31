// Read-only check: is the local build worth driving? Exit 0 when it is.
// Run: bun .claude/skills/verify-gameartcraft/doctor.ts
import { existsSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const repo = resolve(import.meta.dirname, "../../..");
const desktop = resolve(repo, "apps/desktop");
const problems: string[] = [];

/** Newest modification time of any file under `dir`, skipping build output. */
function newest(dir: string): number {
  let latest = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", "target", "out", "dist"].includes(entry.name)) {
      continue;
    }
    const path = resolve(dir, entry.name);
    const time = entry.isDirectory() ? newest(path) : statSync(path).mtimeMs;
    latest = Math.max(latest, time);
  }
  return latest;
}

const electron: unknown = createRequire(resolve(desktop, "package.json"))(
  "electron"
);
if (typeof electron !== "string" || !existsSync(electron)) {
  problems.push("Electron binary missing: run `bun run electron:install`.");
}

const addon = readdirSync(resolve(repo, "crates/node")).find((name) =>
  name.endsWith(".node")
);
const main = resolve(desktop, "out/main/index.mjs");
if (addon === undefined) {
  problems.push("Native addon missing: run `bun run build:desktop`.");
} else if (
  statSync(resolve(repo, "crates/node", addon)).mtimeMs <
  Math.max(
    newest(resolve(repo, "crates/core/src")),
    newest(resolve(repo, "crates/node/src"))
  )
) {
  problems.push(
    "Native addon older than Rust sources: run `bun run build:desktop`."
  );
}
if (existsSync(main)) {
  const built = statSync(main).mtimeMs;
  const sources = Math.max(
    newest(resolve(desktop, "src")),
    newest(resolve(repo, "packages/contracts/src")),
    newest(resolve(repo, "packages/ui/src"))
  );
  if (built < sources) {
    problems.push(
      "Desktop build older than its sources: run `bun run build:desktop`."
    );
  }
} else {
  problems.push("Desktop build missing: run `bun run build:desktop`.");
}

if (process.env.GAC_VERIFY_PACKAGED === "1") {
  const windows = process.platform === "win32";
  const asar = resolve(
    desktop,
    windows
      ? "dist/win-unpacked/resources/app.asar"
      : "dist/mac-arm64/GameArtCraft.app/Contents/Resources/app.asar"
  );
  const command = windows ? "package:smoke:win" : "package:smoke";
  if (!existsSync(asar)) {
    problems.push(`Packaged app missing: run \`bun run ${command}\`.`);
  } else if (
    existsSync(main) &&
    statSync(asar).mtimeMs < statSync(main).mtimeMs
  ) {
    // The package bundles out/, so an older package shows an older app.
    problems.push(
      `Packaged app older than the desktop build: run \`bun run ${command}\`.`
    );
  }
}

if (problems.length === 0) {
  console.log("doctor: ok, the build is current and can be driven.");
} else {
  for (const problem of problems) {
    console.log(`doctor: ${problem}`);
  }
  process.exitCode = 1;
}
