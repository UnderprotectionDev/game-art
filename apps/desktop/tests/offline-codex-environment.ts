import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { delimiter, resolve, sep } from "node:path";

import { expect, test } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";

// The provider receives an allowlist of environment variables. The witness
// must therefore be relative to the executable, not supplied by the caller.
function installProbe(directory: string) {
  const windows = process.platform === "win32";
  const file = resolve(directory, windows ? "codex.exe" : "codex");
  if (windows) {
    execFileSync("rustc", ["--crate-name", "offline_probe", "-", "-o", file], {
      cwd: directory,
      input: `fn main(){
      let exe=std::env::current_exe().unwrap();
      let version=std::env::args_os().skip(1).eq([std::ffi::OsString::from("--version")]);
      let dir=exe.parent().unwrap();
      let armed=dir.join("watch").exists();
      let name = if version && !armed {
          "../version-checked"
      } else {
          "../provider-called"
      };
      let command=if std::env::args_os().nth(1).as_deref()==Some(std::ffi::OsStr::new("app-server")) {
          "app-server"
      } else {
          "called"
      };
      std::fs::write(dir.join(name),command).unwrap();
      if version && armed {
          println!("codex-cli 0.174.0");
          return;
      }
      std::process::exit(1);
    }`,
    });
  } else {
    writeFileSync(
      file,
      `#!/bin/sh
dir=$(/usr/bin/dirname "$0")
if [ "$#" -eq 1 ] && [ "$1" = "--version" ]; then
  if [ ! -f "$dir/watch" ]; then
    printf called > "$dir/../version-checked"
    exit 1
  fi
  printf called > "$dir/../provider-called"
  echo 'codex-cli 0.174.0'
  exit 0
fi
if [ "$1" = "app-server" ]; then
  printf app-server > "$dir/../provider-called"
else
  printf called > "$dir/../provider-called"
fi
exit 1
`,
      { mode: 0o755 }
    );
  }
  const marker = resolve(directory, "../provider-called");
  // Startup can check the local version before Playwright switches offline.
  // Every other invocation, including app-server startup, must trip the probe.
  const check = spawnSync(file, ["app-server", "--listen", "stdio://"], {
    env: {},
    windowsHide: true,
  });
  if (check.status !== 1 || readFileSync(marker, "utf-8") !== "app-server") {
    throw new Error("Offline provider probe did not record its control call");
  }
  unlinkSync(marker);
}

const startupCheck = (directory: string) =>
  resolve(directory, "../version-checked");

/** Before a relaunch: the new app starts online and checks the version again. */
export function allowStartupCheck(directory: string) {
  rmSync(resolve(directory, "watch"), { force: true });
  rmSync(startupCheck(directory), { force: true });
}

/** Go offline and let every later provider call trip the probe, even a local
 * version check. The app starts one while it is still online, so that one must
 * finish first or the probe would count it as an offline call. */
export async function goOffline(page: Page, directory: string) {
  await expect
    .poll(
      async () =>
        existsSync(startupCheck(directory)) ||
        // Without a network the app never starts the check.
        !(await page.evaluate(() => navigator.onLine)),
      { timeout: 15_000 }
    )
    .toBe(true);
  await page.context().setOffline(true);
  writeFileSync(resolve(directory, "watch"), "");
}

/** The caller supplies either the offline probe or the fake app-server. */
export function testCodexEnvironment(directory: string) {
  const codexHome = resolve(directory, "home");
  mkdirSync(codexHome, { recursive: true });
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" &&
      key.toUpperCase() !== "PATH" &&
      value !== undefined
        ? [[key, value]]
        : []
    )
  );
  return {
    ...env,
    PATH: [directory, process.env.PATH ?? "/usr/bin:/bin"].join(delimiter),
    CODEX_HOME: codexHome,
  };
}

export function offlineCodexEnvironment(directory: string) {
  const env = testCodexEnvironment(directory);
  installProbe(directory);
  return env;
}

// Each compiled Bun fixture takes about 110 MiB. Keep the script for diagnosis
// and release only binaries created in this test's private output folder.
const compiled = new WeakMap<TestInfo, Set<string>>();

export function removeCompiledProviders(info: TestInfo) {
  for (const file of compiled.get(info) ?? []) {
    rmSync(file, { force: true });
  }
  compiled.delete(info);
}

// A JavaScript app-server fixture must be an executable on Windows.
// Finish installation before launching Electron, with an isolated Codex home.
export function javascriptCodexEnvironment(
  bin: string,
  home: string,
  source: string
) {
  const windows = process.platform === "win32";
  const script = resolve(bin, windows ? "codex.mjs" : "codex");
  writeFileSync(script, source, { mode: 0o755 });
  if (windows) {
    // Windows finds only codex.exe. Never compile over a running probe.
    const compile = () => {
      execFileSync(
        "bun",
        ["build", "--compile", script, "--outfile", resolve(bin, "codex.exe")],
        { windowsHide: true, timeout: 30_000 }
      );
    };
    try {
      compile();
    } catch (error) {
      // Side by side, bun now and then can't size the file it just made.
      if (!String(error).includes("ftruncate")) {
        throw error;
      }
      compile();
    }
    const info = test.info();
    const binary = resolve(bin, "codex.exe");
    if (binary.startsWith(info.outputDir + sep)) {
      const files = compiled.get(info) ?? new Set<string>();
      files.add(binary);
      compiled.set(info, files);
    }
  }
  return { ...testCodexEnvironment(bin), CODEX_HOME: home };
}
