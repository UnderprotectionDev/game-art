import { chmodSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { test, expect, _electron as electron } from "@playwright/test";

const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/pixel-grid-soft.png"
);

test("offline correction keeps the earlier Revision active until approval succeeds", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const folder = test.info().outputPath("project");
  mkdirSync(folder, { recursive: true });
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const app = await electron.launch(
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
    const page = await app.firstWindow();
    await page.context().setOffline(true);
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    await page.getByRole("textbox", { name: "Project name" }).fill("Knight");
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    await page.getByRole("button", { name: "Create Project" }).press("Enter");
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, fixture);
    await page.getByRole("button", { name: "Import PNG" }).press("Enter");
    await expect(
      page.getByRole("img", { name: "Imported source preview" })
    ).toBeVisible();
    const [source] = readdirSync(resolve(folder, "assets"));
    if (source === undefined) {
      throw new Error("Missing imported Source");
    }
    const sourcePath = resolve(folder, "assets", source, "source.png");
    const sourceRecord = resolve(
      folder,
      "assets",
      source,
      "source.generation.json"
    );
    const sourceBytes = readFileSync(sourcePath);
    const sourceRecordBytes = readFileSync(sourceRecord);

    await page
      .getByRole("button", { name: "Correct pixel grid" })
      .press("Enter");
    const importedEditor = page.getByRole("region", { name: "Pixel grid" });
    await expect(
      importedEditor.getByRole("img", { name: "Source grid overlay" })
    ).toBeVisible();
    await importedEditor
      .getByRole("button", { name: "Apply grid correction" })
      .press("Enter");
    await importedEditor
      .getByRole("button", { name: "Review approval" })
      .press("Enter");
    const initial = page.getByRole("dialog", { name: "Approve new Asset" });
    await initial
      .getByRole("button", { name: "Approve new Asset" })
      .press("Enter");
    await expect(initial.getByText("Approved", { exact: true })).toBeVisible();
    await initial
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .press("Enter");
    const previous = page
      .getByRole("article")
      .filter({ hasText: "Active Revision" });
    await expect(previous).toHaveCount(1);
    const revisionLabel = await previous.getAttribute("aria-label");
    if (revisionLabel === null) {
      throw new Error("Missing Revision identity");
    }
    const assetLabel = await previous.getByText(/^Asset /u).textContent();
    const first = page.getByRole("article", {
      name: revisionLabel,
      exact: true,
    });
    const previousPng = await first
      .getByRole("img", { name: "Approved Revision preview" })
      .getAttribute("src");
    const beforeDirs = readdirSync(resolve(folder, "assets"));
    await first.getByRole("button", { name: "Edit locally" }).press("Enter");
    const editor = first.getByRole("region", { name: "Pixel grid" });
    await expect(
      editor.getByRole("img", { name: "Source grid overlay" })
    ).toBeVisible();
    await expect(editor.getByLabel("Target width")).toHaveValue("32");
    await editor.getByLabel("Target width").fill("64");
    await editor.getByLabel("Target height").fill("64");
    await editor.getByRole("checkbox", { name: "Manual grid" }).press("Space");
    await editor.getByLabel("Grid pitch X").fill("4");
    await editor.getByLabel("Grid pitch Y").fill("4");
    await editor.getByLabel("Grid phase X").fill("0");
    await editor.getByLabel("Grid phase Y").fill("0");
    await editor
      .getByRole("button", { name: "Apply grid correction" })
      .press("Enter");
    await expect(editor.getByText("Grid correction saved.")).toBeVisible();
    await expect(first.getByText("Active Revision")).toBeVisible();
    await editor
      .getByRole("button", { name: "Review approval" })
      .press("Enter");
    const correction = page.getByRole("dialog", {
      name: "Approve new Revision",
    });
    await expect(
      correction.getByRole("img", { name: "Previous approved Revision" })
    ).toHaveAttribute("src", previousPng ?? "");
    await expect(correction.getByText("64 × 64 px")).toBeVisible();
    const prepared = await correction
      .getByRole("img", { name: "Candidate to approve" })
      .getAttribute("src");
    const pendingDirs = readdirSync(resolve(folder, "assets"));
    expect(pendingDirs).toHaveLength(beforeDirs.length + 1);
    await correction.getByRole("button", { name: "Cancel" }).press("Enter");
    await expect(first.getByText("Active Revision")).toBeVisible();
    await editor
      .getByRole("button", { name: "Review approval" })
      .press("Enter");
    chmodSync(folder, 0o555);
    try {
      await correction
        .getByRole("button", { name: "Approve new Revision" })
        .press("Enter");
      await expect(correction.getByRole("alert")).toContainText(
        "Could not save"
      );
      expect(readdirSync(resolve(folder, "assets"))).toEqual(pendingDirs);
    } finally {
      chmodSync(folder, 0o755);
    }
    await correction
      .getByRole("button", { name: "Retry approval" })
      .press("Enter");
    await expect(first.getByText("Previous Revision")).toBeVisible();
    const active = page
      .getByRole("article")
      .filter({ hasText: "Active Revision" });
    await expect(active).toHaveCount(1);
    await expect(
      active.getByText(assetLabel ?? "", { exact: true })
    ).toBeVisible();
    await expect(
      active.getByRole("img", { name: "Approved Revision preview" })
    ).toHaveAttribute("src", prepared ?? "");
    await expect(
      first.getByRole("img", { name: "Approved Revision preview" })
    ).toHaveAttribute("src", previousPng ?? "");
    expect(readFileSync(sourcePath)).toEqual(sourceBytes);
    expect(readFileSync(sourceRecord)).toEqual(sourceRecordBytes);
    const activeLabel = await active.getAttribute("aria-label");
    await page.getByRole("button", { name: "Close Project" }).press("Enter");
    await expect(page.getByText("No folder selected")).toBeVisible();
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await expect(
      page
        .getByRole("article", { name: activeLabel ?? "", exact: true })
        .getByText("Active Revision")
    ).toBeVisible();
    await expect(
      page
        .getByRole("article", { name: revisionLabel, exact: true })
        .getByText("Previous Revision")
    ).toBeVisible();
  } finally {
    await app.close();
  }
});
