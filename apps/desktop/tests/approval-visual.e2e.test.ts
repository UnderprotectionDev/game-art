import { randomUUID } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, _electron as electron } from "@playwright/test";
import type { ElectronApplication, Locator, Page } from "@playwright/test";
import type { BrowserWindow } from "electron";
import { z } from "zod";

import { captureApproval } from "./approval-evidence";
import { closeApp, test } from "./close-app";
import { fakeCodexProvider } from "./fake-codex";
import { showJobHistory } from "./jobs-ui-helpers";
import { unixProviderPath } from "./offline-codex-environment";

const art = resolve(
  import.meta.dirname,
  "../../../docs/design/assets/07-approval/gen"
);
const coreFixtures = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/real-grid"
);
const paperAssets = process.env.GAC_APPROVAL_PAPER_ASSETS;

const sprite = (paper: string, local: string) =>
  paperAssets === undefined ? resolve(art, local) : resolve(paperAssets, paper);

const panel = (page: Page, name = "Approve new Asset") =>
  page.getByRole("dialog", { name });

async function setWindow(app: ElectronApplication, page: Page, width: number) {
  const browserWindow = await app.browserWindow(page);
  await browserWindow.evaluate((window: BrowserWindow, size) => {
    window.setContentSize(size, 900);
  }, width);
  await expect
    .poll(async () => await page.evaluate(() => [innerWidth, innerHeight]))
    .toEqual([width, 900]);
}

async function generate(page: Page, prompt: string, count: string) {
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await page.getByLabel("Prompt", { exact: true }).fill(prompt);
  await page.getByLabel("Candidate count (1–4)").fill(count);
  await page
    .getByRole("button", { name: /^Generate [1-4] candidates?$/u })
    .click();
  await page.getByRole("tab", { name: "Jobs", exact: true }).click();
  await showJobHistory(page);
}

async function compareJob(page: Page, title: string, slot?: number) {
  await page.locator(".jobs-rail-row", { hasText: title }).click();
  if (slot !== undefined) {
    await page
      .getByRole("button", { name: `Slot ${slot}`, exact: true })
      .click();
  }
  await page.getByRole("button", { name: /^Review C-/u }).click();
  await page.getByRole("button", { name: "Compare", exact: true }).click();
}

async function openApproval(page: Page) {
  const trigger = page.locator(".jobs-inspector").getByRole("button", {
    name: /^Keep C-/u,
  });
  await expect(trigger).toBeEnabled();
  await trigger.press("Enter");
  return trigger;
}

async function checkInspector(dialog: Locator) {
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS("position", "static");
}

async function exportFromReceipt(
  app: ElectronApplication,
  page: Page,
  approval: Locator
) {
  const destination = test.info().outputPath("keeper.png");
  expect(existsSync(destination)).toBe(false);
  await app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () =>
      await Promise.resolve({ canceled: false, filePath: path });
  }, destination);
  const preview = await approval
    .getByRole("img", { name: "Approved Revision" })
    .getAttribute("src");
  await approval.getByRole("button", { name: "Export PNG" }).click();
  const notifications = page.getByRole("region", { name: /^Notifications/u });
  await expect(
    notifications.getByText(/^keeper\.png · .* · verified$/u)
  ).toBeVisible();
  await notifications.getByRole("button", { name: "View receipt" }).click();
  const exportPanel = page.getByRole("region", { name: "PNG export" });
  await expect(
    exportPanel.getByRole("heading", { name: "Decoded from disk" })
  ).toBeVisible();
  await exportPanel
    .getByRole("button", { name: "Library", exact: true })
    .click();
  expect(readFileSync(destination)).toEqual(
    Buffer.from(preview?.split(",")[1] ?? "", "base64")
  );
}

async function reviewSeparatePose(
  page: Page,
  home: string,
  referenceId: string
) {
  const title = "Keeper · walking pose";
  writeFileSync(resolve(home, "plan-9"), "ok");
  writeFileSync(
    resolve(home, "png-9"),
    sprite("pose.png", "knight-pose-d-32.png")
  );
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await page
    .getByRole("button", { name: "From reference", exact: true })
    .click();
  await page.getByLabel("Prompt", { exact: true }).fill(title);
  await page.getByLabel("Candidate count (1–4)").fill("1");
  await page
    .getByLabel("Approved Revision Reference (optional)")
    .selectOption(referenceId);
  await page
    .getByRole("button", { name: "Generate 1 candidate", exact: true })
    .click();
  await page.getByRole("tab", { name: "Jobs", exact: true }).click();
  await showJobHistory(page);
  await expect(
    page.locator(".jobs-rail-row", { hasText: title })
  ).toContainText("1/1 done");
  await compareJob(page, title);
  await expect(
    page.getByRole("heading", { name: "Compare with reference" })
  ).toBeVisible();
  await openApproval(page);
  const variant = panel(page, "Approve separate Asset");
  await expect(variant.getByText("Separate Asset · Revision 1")).toBeVisible();
  await captureApproval(page, "alternate-pose");
  await variant.getByLabel("Asset name").fill("Asset test");
  await variant.getByRole("button", { name: "Approve separate Asset" }).click();
  await expect(variant.getByText("Approved", { exact: true })).toBeVisible();
  await captureApproval(page, "variant-saved");
  await variant.getByRole("button", { name: "Edit locally" }).click();
  await expect(
    page.getByRole("region", { name: "Image editor" })
  ).toBeVisible();
}

test("Approval stays in Review across resizing, save, and recovery", async () => {
  test.setTimeout(120_000);

  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron unavailable");
  }
  const home = test.info().outputPath("provider");
  const bin = test.info().outputPath("bin");
  const root = test.info().outputPath("project");
  const assets = resolve(root, "assets");
  for (const directory of [home, bin, assets]) {
    mkdirSync(directory, { recursive: true });
  }
  writeFileSync(
    resolve(root, "gameartcraft.json"),
    JSON.stringify({
      schemaVersion: 1,
      id: randomUUID(),
      name: "Ormancı Platformer",
    })
  );
  const keeper = sprite("keeper.png", "knight-32.png");
  writeFileSync(resolve(bin, "codex"), fakeCodexProvider(home, keeper), {
    mode: 0o755,
  });
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = unixProviderPath(bin, env.PATH);
  const userData = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const app = await electron.launch(
    process.env.PACKAGED_SMOKE === "1"
      ? {
          env,
          args: [userData],
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
        }
      : { env, args: [desktop, userData], executablePath: electronPath }
  );
  const plan = (number: number, mode: string, fixture?: string) => {
    writeFileSync(resolve(home, `plan-${number}`), mode);
    if (fixture !== undefined) {
      writeFileSync(resolve(home, `png-${number}`), fixture);
    }
  };
  try {
    const page = await app.firstWindow();
    await setWindow(app, page, 1440);
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await app.evaluate(({ dialog }, directory) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [directory] });
    }, root);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");

    plan(1, "ok", keeper);
    plan(2, "ok", sprite("keeper2.png", "knight-pose-b-32.png"));
    plan(
      3,
      "ok",
      paperAssets === undefined
        ? resolve(coreFixtures, "uncertain-draft.png")
        : resolve(paperAssets, "uncertain.png")
    );
    plan(4, "ok", sprite("keeper4.png", "knight-pose-d-32.png"));
    await generate(page, "Lantern-moth keeper", "4");
    const job = page.locator(".jobs-rail-row", {
      hasText: "Lantern-moth keeper",
    });
    await expect(job).toContainText("4/4 done", { timeout: 30_000 });
    await compareJob(page, "Lantern-moth keeper", 1);
    const trigger = await openApproval(page);
    const approval = panel(page);
    await checkInspector(approval);
    await expect(
      page.getByRole("heading", { name: "Compare candidates" })
    ).toBeVisible();
    await expect(approval.getByText("1:1", { exact: true })).toBeVisible();
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .include(".approval-panel")
      .analyze();
    expect(accessibility.violations).toEqual([]);
    await captureApproval(page, "new-asset");

    await setWindow(app, page, 1100);
    await expect(
      page.getByRole("navigation", { name: "Generation jobs" })
    ).toBeHidden();
    await expect(
      page.getByRole("group", { name: "Compare page" })
    ).toBeVisible();
    await page.getByRole("button", { name: "3–4" }).click();
    await expect(page.getByText("Showing 3–4 of 4 · same scale")).toBeVisible();
    await page.getByRole("button", { name: "1–2" }).click();
    await expect(
      page.getByRole("button", { name: "Slot 4", exact: true })
    ).toBeVisible();
    await captureApproval(page, "narrow");
    await page.keyboard.press("Escape");
    await expect(approval).toBeHidden();
    await expect(trigger).toBeFocused();
    await setWindow(app, page, 1440);

    await openApproval(page);
    await approval.getByLabel("Asset name").fill("   ");
    await approval
      .getByRole("button", { name: "Approve new Asset" })
      .press("Enter");
    await expect(approval.getByLabel("Asset name")).toBeFocused();
    await expect(approval.getByLabel("Asset name")).toHaveValue("   ");
    await expect(approval.getByText("Enter an Asset name.")).toBeVisible();
    await captureApproval(page, "10.2-validation");
    const dirs = readdirSync(assets);
    chmodSync(root, 0o555);
    try {
      await approval.getByLabel("Asset name").fill("Asset test");
      await approval
        .getByRole("button", { name: "Approve new Asset" })
        .press("Enter");
      await expect(approval.getByRole("alert")).toContainText("Could not save");
      expect(readdirSync(assets)).toEqual(dirs);
      await captureApproval(page, "save-failed");
    } finally {
      chmodSync(root, 0o755);
    }

    const workerPid = await app.evaluate(
      ({ app: electronApp }) =>
        electronApp
          .getAppMetrics()
          .find(
            (entry) =>
              entry.type === "Utility" && entry.name === "GameArtCraft Core"
          )?.pid
    );
    if (workerPid === undefined) {
      throw new Error("Core worker not found");
    }
    process.kill(workerPid, "SIGSTOP");
    try {
      await approval.getByRole("button", { name: "Retry save" }).press("Enter");
      await expect(
        approval.getByText("Saving approved Revision…")
      ).toBeVisible();
      await expect(
        approval.getByRole("button", { name: "Cancel" })
      ).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(approval).toBeVisible();
      await captureApproval(page, "save-pending");
    } finally {
      process.kill(workerPid, "SIGCONT");
    }
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    expect(
      readdirSync(assets).filter((item) => item.startsWith("revision-"))
    ).toHaveLength(1);
    await captureApproval(page, "new-saved");
    const referenceId = z
      .uuid()
      .parse(
        await approval
          .locator(".approval-receipt-revision")
          .getAttribute("title")
      );
    await exportFromReceipt(app, page, approval);
    await expect(
      page.getByRole("article").filter({ hasText: "Active Revision" })
    ).toBeVisible();
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await showJobHistory(page);

    await page.getByRole("button", { name: "Slot 3", exact: true }).click();
    await openApproval(page);
    await expect(approval.getByText("Grid confidence is low")).toBeVisible();
    await captureApproval(page, "grid-uncertain", true);
    await approval.getByRole("button", { name: "Cancel" }).click();

    await page.getByRole("button", { name: "Slot 2", exact: true }).click();
    await openApproval(page);
    const artifact = dirs
      .map((id) => resolve(assets, id, "source.generation.json"))
      .find((record) => {
        const parsed = z
          .object({ generation: z.object({ threadId: z.string() }).optional() })
          .parse(JSON.parse(readFileSync(record, "utf-8")));
        return parsed.generation?.threadId === "thread-2";
      });
    if (artifact === undefined) {
      throw new Error("Slot 2 Source record unavailable");
    }
    const png = resolve(artifact, "../source.png");
    const backup = resolve(root, "source-backup.png");
    renameSync(png, backup);
    try {
      await approval.getByLabel("Asset name").fill("Asset test");
      await approval
        .getByRole("button", { name: "Approve new Asset" })
        .press("Enter");
      await expect(approval.getByRole("alert")).toContainText("PNG not found");
      await expect(
        approval.getByRole("button", { name: "Approve new Asset" })
      ).toBeDisabled();
      await captureApproval(page, "stale-preview", true);
    } finally {
      renameSync(backup, png);
    }
    await approval.getByRole("button", { name: "Prepare again" }).click();
    await expect(
      approval.getByRole("button", { name: "Approve new Asset" })
    ).toBeEnabled();
    await approval.getByRole("button", { name: "Cancel" }).click();
    plan(5, "ok", keeper);
    plan(6, "ok", sprite("keeper2.png", "knight-pose-b-32.png"));
    plan(7, "ok", keeper);
    plan(8, "cutoff", sprite("keeper4.png", "knight-pose-d-32.png"));
    const interrupted = "Lantern-moth keeper · recovery";
    await generate(page, interrupted, "4");
    const recovery = page.locator(".jobs-rail-row", { hasText: interrupted });
    await expect(recovery).toContainText(/interrupted/u, { timeout: 30_000 });
    await compareJob(page, interrupted, 4);
    await openApproval(page);
    await expect(approval.getByText(/Generation interrupted/u)).toBeVisible();
    await captureApproval(page, "incomplete-turn");
    await approval.getByLabel("Asset name").fill("Asset test");
    await approval
      .getByRole("button", { name: "Approve new Asset" })
      .press("Enter");
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await expect(approval.getByText(/Job is still incomplete/u)).toBeVisible();
    await captureApproval(page, "incomplete-saved", true);
    await approval.getByRole("button", { name: "Close" }).click();
    await expect(recovery).toContainText(/interrupted/u);
    await reviewSeparatePose(page, home, referenceId);
  } finally {
    await closeApp(app);
  }
});
