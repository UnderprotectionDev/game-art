import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

export function offlineCodexEnvironment(directory: string) {
  const codexHome = resolve(directory, "home");
  mkdirSync(codexHome, { recursive: true });
  // Startup diagnostics may run before Playwright marks the renderer offline.
  writeFileSync(resolve(directory, "codex"), "#!/bin/sh\nexit 1\n", {
    mode: 0o755,
  });
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  return {
    ...env,
    PATH: `${directory}:${env.PATH ?? "/usr/bin:/bin"}`,
    CODEX_HOME: codexHome,
  };
}
