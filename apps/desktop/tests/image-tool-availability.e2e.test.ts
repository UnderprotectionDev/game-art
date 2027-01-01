import { createRequire } from "node:module";
import { resolve } from "node:path";

import { expect, _electron as electron } from "@playwright/test";

import { closeApp, test } from "./close-app";
import { connectionCodex } from "./connection-codex";

const account = { type: "chatgpt", email: null, planType: "pro" } as const;

test("diagnosis distinguishes general image capability from tool verification", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const { env, reply } = connectionCodex(test.info().outputPath("codex-bin"), {
    account,
  });
  const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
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
  try {
    const page = await desktopApp.firstWindow();
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await expect(page.getByText(/ChatGPT session detected/u)).toBeVisible();
    await expect(page.getByText("First job", { exact: true })).toBeVisible();
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Choose Codex executable" })
    ).toHaveCount(1);
    await expect(
      page.getByRole("heading", { name: "Connection details" })
    ).toBeVisible();
    if (process.env.PACKAGED_SMOKE === "1") {
      await page.screenshot({
        path: test.info().outputPath("ai-connection.png"),
      });
    }
    reply({ account, imageGeneration: false });
    await page.getByRole("button", { name: "Recheck" }).click();
    await expect(page.getByText("Unsupported", { exact: true })).toBeVisible();
    await expect(
      page.getByText(/Generation and AI Edit are unavailable/u)
    ).toBeVisible();
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toHaveCount(0);
  } finally {
    await closeApp(desktopApp);
  }
});
