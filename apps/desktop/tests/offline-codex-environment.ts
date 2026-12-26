import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { delimiter, resolve } from "node:path";

// A shell script named "codex" cannot intercept a Windows codex.exe lookup.
export function unixProviderPath(directory: string, path: string | undefined) {
  if (process.platform === "win32") {
    throw new Error(
      "This test requires a Unix Codex fixture. Electron was not launched."
    );
  }
  return [directory, path ?? "/usr/bin:/bin"].join(delimiter);
}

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

// Once offline, even a local version check must trip the probe.
export function watchProvider(directory: string) {
  writeFileSync(resolve(directory, "watch"), "");
}

export function offlineCodexEnvironment(directory: string) {
  const codexHome = resolve(directory, "home");
  mkdirSync(codexHome, { recursive: true });
  installProbe(directory);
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
