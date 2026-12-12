import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { test, expect, _electron as electron } from "@playwright/test";

// Real desktop IPC with a deterministic local provider. No network, login or
// image generation against a real account is needed for visual acceptance.
const fixture = `#!/bin/sh
mode=$(cat "$0.mode")
if [ "$1" = "--version" ]; then
  if [ "$mode" = "checking" ]; then sleep 2; fi
  echo 'codex-cli 0.174.0'; exit
fi
while read -r line; do
  id=$(printf '%s' "$line" | sed -n 's/.*"id":\\([0-9]*\\).*/\\1/p')
  case "$line" in
    *'"method":"initialize"'*)
      if [ "$mode" = "protocol" ]; then
        printf '{"id":%s,"result":{}}\\n' "$id"
      else
        printf '{"id":%s,"result":{"codexHome":"/fixture/.codex","platformFamily":"unix","platformOs":"macos","userAgent":"fixture"}}\\n' "$id"
      fi;;
    *'"method":"account/read"'*)
      case "$mode" in
        noSession) account=null;;
        apiKey) account='{"type":"apiKey"}';;
        expired) printf '{"id":%s,"error":{"code":-32603,"message":"workspace routing discovery unauthorized (401)"}}\\n' "$id"; continue;;
        *) account='{"type":"chatgpt","email":"long.account.name@example.invalid","planType":"plus"}';;
      esac
      printf '{"id":%s,"result":{"account":%s,"requiresOpenaiAuth":true}}\\n' "$id" "$account";;
    *'"method":"modelProvider/capabilities/read"'*)
      capability=true
      if [ "$mode" = "unavailable" ]; then capability=false; fi
      printf '{"id":%s,"result":{"imageGeneration":%s,"webSearch":true}}\\n' "$id" "$capability";;
    *'"method":"account/rateLimits/read"'*)
      percent=38
      if [ "$mode" = "quota" ]; then percent=100; fi
      printf '{"id":%s,"result":{"rateLimits":{"limitId":"codex","primary":{"usedPercent":%s,"windowDurationMins":300,"resetsAt":1900000000},"secondary":{"usedPercent":61,"windowDurationMins":10080}}}}\\n' "$id" "$percent";;
    *'"method":"account/login/start"'*)
      printf '{"id":%s,"result":{"type":"chatgpt","loginId":"fixture","authUrl":"https://auth.openai.com/oauth/authorize?state=fixture"}}\\n' "$id";;
    *'"method":"account/login/cancel"'*)
      printf '{"id":%s,"result":{"status":"canceled"}}\\n' "$id"; exit;;
  esac
done
`;

test("AI Connection Paper variants use real IPC data and preserve the project workspace", async () => {
  test.setTimeout(120_000);

  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const fixtures = test.info().outputPath("fixtures");
  const folder = resolve(fixtures, "project");
  mkdirSync(folder, { recursive: true });
  const binary = resolve(fixtures, "codex");
  writeFileSync(binary, fixture, { mode: 0o755 });
  const mode = (value: string) => {
    writeFileSync(`${binary}.mode`, value);
  };
  mode("noSession");
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = `${fixtures}:${env.PATH ?? "/usr/bin:/bin"}`;
  const args = [`--user-data-dir=${test.info().outputPath("user-data")}`];
  const app = await electron.launch(
    process.env.PACKAGED_SMOKE === "1"
      ? {
          env,
          args,
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
        }
      : { env, args: [desktop, ...args], executablePath: electronPath }
  );
  try {
    const page = await app.firstWindow();
    const choosePath = async (path: string) => {
      await app.evaluate(({ dialog }, selected) => {
        dialog.showOpenDialog = async () =>
          await Promise.resolve({ canceled: false, filePaths: [selected] });
      }, path);
    };
    await choosePath(folder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page.getByLabel("Project name").fill("Connection fixture");
    await page.getByRole("button", { name: "Choose folder" }).click();
    await page.getByRole("button", { name: "Create Project" }).click();
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    const entry = page.getByRole("button", { name: "AI Connection →" });
    await entry.click();
    const surface = page.getByRole("region", {
      name: "AI Connection",
      exact: true,
    });
    const hero = surface.getByRole("region", { name: "Codex connection" });
    const recheck = surface.getByRole("button", {
      name: "Recheck",
      exact: true,
    });
    const screenshot = async (name: string) => {
      await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
    };
    await expect(
      hero.getByText("Not signed in", { exact: true })
    ).toBeVisible();
    await screenshot("02.2-no-session");
    await app.evaluate(({ shell }) => {
      shell.openExternal = async () => {
        await Promise.resolve();
      };
    });
    await hero.getByRole("button", { name: "Sign in with ChatGPT" }).click();
    await expect(
      hero.getByText("Waiting for sign-in", { exact: true })
    ).toBeVisible();
    await expect(
      hero.getByRole("button", { name: "Cancel sign-in" })
    ).toBeEnabled();
    await screenshot("02.2-browser-pending");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("region", { name: "Library" })).toBeVisible();
    await entry.click();
    await hero.getByRole("button", { name: "Cancel sign-in" }).click();
    await expect(
      hero.getByText("Sign-in cancelled", { exact: true })
    ).toBeVisible();
    mode("apiKey");
    await recheck.click();
    await expect(
      hero.getByText("API key sign-in", { exact: true })
    ).toBeVisible();
    await screenshot("02.2-wrong-account");
    mode("expired");
    await recheck.click();
    await expect(
      hero.getByText("Sign-in expired", { exact: true })
    ).toBeVisible();
    await screenshot("02.2-expired");
    mode("protocol");
    await recheck.click();
    await expect(
      hero.getByText("Protocol incompatible", { exact: true })
    ).toBeVisible();
    await screenshot("02.1-protocol-error");
    await choosePath(resolve(fixtures, "missing-codex"));
    await surface
      .getByRole("button", { name: "Choose Codex executable", exact: true })
      .click();
    await expect(hero.getByText("Not found", { exact: true })).toBeVisible();
    await expect(surface.getByRole("meter")).toHaveCount(0);
    await expect(
      surface.getByRole("heading", { name: "AI Connection" })
    ).toBeInViewport();
    await screenshot("02.1-missing");
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            document.documentElement.dataset.testCopied = text;
            await Promise.resolve();
          },
        },
      });
    });
    await hero.getByRole("button", { name: "Copy", exact: true }).click();
    await expect(hero.getByText("Copied", { exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute(
      "data-test-copied",
      "npm install -g @openai/codex"
    );
    mode("checking");
    await choosePath(binary);
    await hero
      .getByRole("button", { name: "Choose Codex executable…" })
      .click();
    await expect(hero.getByText("Checking", { exact: true })).toBeVisible();
    await screenshot("02.1-checking");
    await expect(
      hero.getByText("Verify on first job", { exact: true })
    ).toBeVisible();
    await expect(
      surface.getByRole("meter", { name: "5-hour limit" })
    ).toHaveAttribute("aria-valuenow", "38");
    await expect(
      surface.getByRole("meter", { name: "Weekly limit" })
    ).toHaveAttribute("aria-valuenow", "61");
    await expect(
      hero.getByText("long.account.name@example.invalid")
    ).toHaveCount(0);
    await hero.getByRole("button", { name: "Show", exact: true }).click();
    const email = hero.getByText("long.account.name@example.invalid", {
      exact: true,
    });
    await expect(email).toBeVisible();
    const layout = await email.evaluate((element) => ({
      height: element.getBoundingClientRect().height,
      width: element.getBoundingClientRect().width,
    }));
    expect(layout.height).toBeLessThanOrEqual(21);
    await expect(
      hero.getByRole("button", { name: "Hide", exact: true })
    ).toBeInViewport();
    await expect(
      surface.getByRole("switch", { name: "Enable Codex" })
    ).toBeChecked();
    await expect(
      surface.getByText("Usage is read from Codex. Unknown is not 0%.")
    ).toHaveCount(0);
    await hero.getByRole("button", { name: "Hide", exact: true }).click();
    await screenshot("02.3-first-generation");
    const toggle = surface.getByRole("switch", { name: "Enable Codex" });
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    await expect(hero.getByText("Disabled", { exact: true })).toBeVisible();
    await expect(recheck).toBeDisabled();
    await expect(
      surface
        .getByRole("region", { name: "Connection details" })
        .getByText("Disabled", { exact: true })
    ).toBeVisible();
    await surface.getByRole("button", { name: "Back to Library" }).click();
    await expect(page.getByRole("region", { name: "Library" })).toBeVisible();
    await entry.click();
    await expect(toggle).not.toBeChecked();
    await toggle.click();
    await expect(toggle).toBeChecked();
    await expect(
      hero.getByText("Verify on first job", { exact: true })
    ).toBeVisible();

    mode("unavailable");
    await recheck.click();
    await expect(
      hero.getByText("Image tool unavailable", { exact: true })
    ).toBeVisible();
    await screenshot("02.3-unavailable");
    await surface.getByRole("button", { name: "Back to Library" }).click();
    await expect(page.getByRole("region", { name: "Library" })).toBeVisible();
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await expect(
      page.getByRole("button", { name: /^Generate [1-4] candidates?$/u })
    ).toBeDisabled();
    await entry.click();
    mode("quota");
    await recheck.click();
    await expect(
      hero.getByText("Usage limit reached", { exact: true })
    ).toBeVisible();
    const limit = surface.getByRole("region", {
      name: "Generation usage limit",
    });
    await expect(limit.getByText(/New submissions are paused/u)).toBeVisible();
    await screenshot("05.4-limit-blocked");
    mode("available");
    await limit.getByRole("button", { name: "Recheck usage limit" }).click();
    await expect(
      limit.getByRole("button", { name: "Continue generation" })
    ).toBeEnabled();
    await expect(
      surface.getByRole("meter", { name: "5-hour limit" })
    ).toHaveAttribute("aria-valuenow", "38");
    await screenshot("05.4-limit-continuation");
    await limit.getByRole("button", { name: "Continue generation" }).click();
    await expect(limit).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page
      .getByLabel("Prompt", { exact: true })
      .fill("Connection confirmation fixture");
    await expect(
      page.getByRole("heading", { name: "Stage", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^Generate [1-4] candidates?$/u })
    ).toBeEnabled();
    await page.context().setOffline(true);
    await expect(
      page.getByRole("button", { name: /^Generate [1-4] candidates?$/u })
    ).toBeDisabled();
    await entry.click();
    await expect(hero.getByText("Offline", { exact: true })).toBeVisible();
    await expect(recheck).toBeDisabled();
    await screenshot("00.3-offline");
    // Opened from Generate, so Back returns there with the draft intact.
    await surface.getByRole("button", { name: "Back to Generate" }).click();
    await expect(page.getByLabel("Prompt", { exact: true })).toHaveValue(
      "Connection confirmation fixture"
    );
  } finally {
    await app.close();
  }
});
