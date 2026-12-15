import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { test, expect, _electron as electron } from "@playwright/test";

const authUrl = "https://auth.openai.com/oauth/authorize?state=fixture";

const fixture = `#!/bin/sh
if [ "$1" = "--version" ]; then echo 'codex-cli 0.174.0'; exit; fi
read -r line
echo '{"id":1,"result":{"codexHome":"/fixture","platformFamily":"unix","platformOs":"macos","userAgent":"fixture"}}'
read -r line
read -r line
account() {
  if [ -f "$0.signed-in" ]; then
    printf '%s\\n' '{"id":'$1',"result":{"account":{"type":"chatgpt","email":null,"planType":"pro"},"requiresOpenaiAuth":true}}'
  else
    printf '%s\\n' '{"id":'$1',"result":{"account":null,"requiresOpenaiAuth":true}}'
  fi
}
account 2
read -r line
case "$line" in
  *'"method":"account/login/start"'*)
    if [ -f "$0.reject-url" ]; then
      echo '{"id":3,"result":{"type":"chatgpt","loginId":"fixture","authUrl":"https://auth.openai.com/oauth/authorize?state=fixture#unexpected-fragment"}}'
      read -r line
      echo '{"id":4,"result":{"status":"canceled"}}'
      exit
    fi
    echo '{"id":3,"result":{"type":"chatgpt","loginId":"fixture","authUrl":"${authUrl}"}}'
    until [ -f "$0.signed-in" ]; do sleep 0.05; done
    echo '{"method":"account/login/completed","params":{"loginId":"fixture","success":true,"error":null}}'
    read -r line
    account 4
    ;;
  *'"method":"modelProvider/capabilities/read"'*)
    echo '{"id":3,"result":{"imageGeneration":true,"webSearch":true}}'
    ;;
  *) exit 1;;
esac
read -r line
`;

test("native browser sign-in is user initiated, restricted and rechecked", async () => {
  const packaged = process.env.PACKAGED_SMOKE === "1";
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  const fixtures = test.info().outputPath("codex-login-bin");
  mkdirSync(fixtures, { recursive: true });
  const binary = resolve(fixtures, "codex");
  writeFileSync(binary, fixture, { mode: 0o755 });
  writeFileSync(`${binary}.reject-url`, "");
  env.PATH = `${fixtures}:${env.PATH ?? "/usr/bin:/bin"}`;
  const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const desktopApp = await electron.launch(
    packaged
      ? {
          env,
          args: [userDataArg],
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
        }
      : { env, executablePath: electronPath, args: [desktop, userDataArg] }
  );
  try {
    const page = await desktopApp.firstWindow();
    await page.getByRole("button", { name: "AI Connection →" }).click();
    // Stub the OS browser boundary; never open a real account or URL.
    const opened = test.info().outputPath("opened-url");
    await desktopApp.evaluate(({ shell }, file) => {
      shell.openExternal = async (url) => {
        process.getBuiltinModule("node:fs")?.writeFileSync(file, url);
        await Promise.resolve();
      };
    }, opened);
    const details = page.getByRole("region", { name: "Connection details" });
    await expect(
      details.getByText("Discovered", { exact: true })
    ).toBeVisible();
    await expect(
      details.getByText("Protocol verified", { exact: true })
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Codex connection" })
        .getByText("Not signed in", { exact: true })
    ).toBeVisible();
    const signIn = page.getByRole("button", { name: "Sign in with ChatGPT" });
    await expect(signIn).toBeEnabled();
    expect(existsSync(opened)).toBeFalsy();
    await signIn.click();
    await expect(
      page.getByText(/Could not start browser sign-in/u)
    ).toBeVisible();
    expect(existsSync(opened)).toBeFalsy();
    unlinkSync(`${binary}.reject-url`);
    await expect(signIn).toBeEnabled();
    await signIn.focus();
    await signIn.press("Enter");
    await expect(
      page.getByText(/Complete sign-in in your browser/u)
    ).toBeVisible();
    expect(readFileSync(opened, "utf-8")).toBe(authUrl);
    await expect(page.getByText(/ChatGPT session detected/u)).not.toBeVisible();
    // The provider completes its own browser flow; the app must recheck.
    writeFileSync(`${binary}.signed-in`, "");
    await expect(page.getByText(/ChatGPT session detected/u)).toBeVisible();
    await expect(
      details.getByText("Reported · not yet observed", { exact: true })
    ).toBeVisible();
    await expect(page.getByText(/state=fixture/u)).not.toBeVisible();
  } finally {
    await desktopApp.close();
  }
});

const exited = (pid: number) => {
  try {
    process.kill(pid, 0);
    return false;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ESRCH") {
      return true;
    }
    throw error;
  }
};

test("worker logs sanitized diagnostics and releases its live provider on cancel, crash and close", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const fixtures = test.info().outputPath("lifecycle");
  mkdirSync(fixtures, { recursive: true });
  const binary = resolve(fixtures, "codex");
  writeFileSync(
    binary,
    `#!/bin/sh
if [ "$1" = "--version" ]; then echo 'codex-cli 0.174.0'; exit; fi
# More than a pipe buffer, without a newline; never retain this content.
printf 'synthetic-credential-stderr' >&2
head -c 131072 /dev/zero >&2
read -r line || exit
echo '{"id":1,"result":{"codexHome":"/fixture","platformFamily":"unix","platformOs":"macos","userAgent":"fixture"}}'
read -r line || exit
read -r line || exit
echo '{"id":2,"result":{"account":{"type":"apiKey","email":"fixture-secret-email"},"requiresOpenaiAuth":true}}'
read -r line || exit
case "$line" in
  *'"method":"account/login/start"'*)
    echo "$$" > "$0.pid"
    echo '{"id":3,"result":{"type":"chatgpt","loginId":"fixture-secret-login-id","authUrl":"${authUrl}"}}'
    if read -r line; then
      echo '{"id":4,"result":{"status":"canceled"}}'
    fi
    ;;
  *'"method":"modelProvider/capabilities/read"'*)
    echo '{"id":3,"error":{"code":-32603,"message":"fixture-secret-capability-error"}}'
    ;;
  *) exit 1;;
esac
read -r line
`,
    { mode: 0o755 }
  );
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = `${fixtures}:${env.PATH ?? "/usr/bin:/bin"}`;
  const data = resolve(fixtures, "user-data");
  const logs = resolve(data, "logs");
  mkdirSync(logs, { recursive: true });
  for (let day = 10; day < 19; day += 1) {
    writeFileSync(resolve(logs, `core.2020-01-${day}.jsonl`), "");
  }
  const userDataArg = `--user-data-dir=${data}`;
  const desktopApp = await electron.launch(
    process.env.PACKAGED_SMOKE === "1"
      ? {
          env,
          args: [userDataArg],
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
        }
      : { env, executablePath: electronPath, args: [desktop, userDataArg] }
  );
  let closed = false;
  try {
    const page = await desktopApp.firstWindow();
    await page.getByRole("button", { name: "AI Connection →" }).click();
    expect(
      await desktopApp.evaluate(({ app }) => app.getPath("userData"))
    ).toBe(data);
    await desktopApp.evaluate(({ shell }) => {
      shell.openExternal = async () => {
        await Promise.resolve();
      };
    });
    const signIn = page.getByRole("button", { name: "Sign in with ChatGPT" });
    const startProvider = async () => {
      if (existsSync(`${binary}.pid`)) {
        unlinkSync(`${binary}.pid`);
      }
      await expect(signIn).toBeEnabled();
      await signIn.click();
      await expect(
        page.getByText(/Complete sign-in in your browser/u)
      ).toBeVisible();
      await expect.poll(() => existsSync(`${binary}.pid`)).toBe(true);
      const pid = Number(readFileSync(`${binary}.pid`, "utf-8"));
      expect(pid).toBeGreaterThan(0);
      expect(Number.isSafeInteger(pid)).toBe(true);
      return pid;
    };
    const diagnostic = page.getByText(/signed in with an API key/u);
    await expect(diagnostic).toBeVisible();
    const diagnosticId = await diagnostic.getAttribute("title");
    expect(diagnosticId).toMatch(/^[0-9a-f-]{36}$/u);
    const cancelledPid = await startProvider();
    expect(exited(cancelledPid)).toBe(false);
    await page.getByRole("button", { name: "Cancel sign-in" }).click();
    await expect.poll(() => exited(cancelledPid)).toBe(true);
    await expect(page.getByText(/Sign-in cancelled/u)).toBeVisible();

    const crashedPid = await startProvider();
    expect(exited(crashedPid)).toBe(false);
    const workerPid = await desktopApp.evaluate(({ app }) => {
      const worker = app
        .getAppMetrics()
        .find((metric) => metric.name === "GameArtCraft Core");
      if (!worker) {
        throw new Error("Core utility process not found");
      }
      process.kill(worker.pid, "SIGKILL");
      return worker.pid;
    });
    await expect.poll(() => exited(crashedPid)).toBe(true);
    await expect
      .poll(
        async () =>
          await desktopApp.evaluate(
            ({ app }, oldPid) =>
              app
                .getAppMetrics()
                .some(
                  (metric) =>
                    metric.name === "GameArtCraft Core" && metric.pid !== oldPid
                ),
            workerPid
          )
      )
      .toBe(true);
    await page.reload();
    await page.getByRole("button", { name: "AI Connection →" }).click();
    const closedPid = await startProvider();
    expect(exited(closedPid)).toBe(false);
    await desktopApp.close();
    closed = true;
    await expect.poll(() => exited(closedPid)).toBe(true);

    const logFiles = readdirSync(logs);
    expect(logFiles.length).toBeLessThanOrEqual(7);
    const log = logFiles
      .map((file) => readFileSync(resolve(logs, file), "utf-8"))
      .join("\n");
    expect(log).toContain("Codex diagnostic finished");
    expect(log).toContain("diagnostic_id");
    expect(log).toContain(
      `"stderr_bytes":${131_072 + Buffer.byteLength("synthetic-credential-stderr")}`
    );
    expect(log).toContain(`"diagnostic_id":"${diagnosticId}"`);
    expect(log).toContain(`"correlation_id":"${diagnosticId}"`);
    expect(log).toContain("Codex login finished");
    expect(log).not.toContain("synthetic-credential-stderr");
    expect(log).not.toContain("fixture-secret");
    expect(log).not.toContain(authUrl);
    for (const line of log.split("\n").filter(Boolean)) {
      expect(() => {
        JSON.parse(line);
      }).not.toThrow();
    }
  } finally {
    if (!closed) {
      await desktopApp.close();
    }
  }
});
