import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { _electron as electron, expect, test } from "@playwright/test";
import type { ElectronApplication, Page } from "@playwright/test";
import { PNG } from "pngjs";

import { activate } from "../../../.claude/skills/verify-gameartcraft/harness";
import { fakeCodexProvider } from "./fake-codex";
import {
  approveButton,
  jobStatus,
  openJob,
  reviewSelected,
} from "./jobs-ui-helpers";

const tab = (page: Page, name: string) =>
  page.getByRole("tab", { name, exact: true });
const editor = (page: Page) =>
  page.getByRole("region", { name: "Image editor" });
const leave = (page: Page) =>
  page.getByRole("alertdialog", { name: "Leave without saving?" });
const keepEditing = (page: Page) =>
  leave(page).getByRole("button", { name: "Keep editing", exact: true });

async function chooseInput(app: ElectronApplication, path: string) {
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = async () =>
      await Promise.resolve({ canceled: false, filePaths: [filePath] });
  }, path);
}

async function withProject(
  run: (app: ElectronApplication, page: Page, source: string) => Promise<void>
) {
  const desktop = resolve(import.meta.dirname, "..");
  const executablePath: unknown = createRequire(import.meta.url)("electron");
  if (typeof executablePath !== "string") {
    throw new TypeError("Electron unavailable");
  }
  const folder = test.info().outputPath("project");
  const home = test.info().outputPath("provider");
  const bin = test.info().outputPath("bin");
  for (const path of [folder, home, bin]) {
    mkdirSync(path, { recursive: true });
  }
  const source = test.info().outputPath("original.png");
  const generated = test.info().outputPath("generated.png");
  const sprite = new PNG({ width: 32, height: 32 });
  sprite.data.fill(Buffer.from([200, 30, 20, 255]));
  writeFileSync(source, PNG.sync.write(sprite));
  sprite.data.fill(Buffer.from([30, 20, 200, 255]));
  writeFileSync(generated, PNG.sync.write(sprite));
  writeFileSync(resolve(bin, "codex"), fakeCodexProvider(home, generated), {
    mode: 0o755,
  });
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = `${bin}:${env.PATH ?? "/usr/bin:/bin"}`;
  const dataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const app = await electron.launch(
    process.env.PACKAGED_SMOKE === "1"
      ? {
          env,
          args: [dataArg],
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
        }
      : { env, executablePath, args: [desktop, dataArg] }
  );
  try {
    const page = await app.firstWindow();
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await chooseInput(app, folder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Draft navigation");
    await page.getByRole("button", { name: "Choose folder" }).click();
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    await run(app, page, source);
  } finally {
    // Playwright's graceful close would itself ask about any surviving draft.
    const process = app.process();
    if (process.exitCode === null && process.signalCode === null) {
      const exited = once(process, "exit");
      process.kill("SIGKILL");
      await exited;
    }
  }
}

async function erase(page: Page) {
  const workspace = editor(page);
  await workspace.getByRole("button", { name: "Eraser", exact: true }).click();
  const canvas = workspace.getByRole("img", { name: "Eraser draft canvas" });
  await expect(canvas).toHaveAttribute("data-interactive", "true");
  const center = 16.5 / 32;
  const pixel = async () =>
    await canvas.evaluate(
      (element: HTMLCanvasElement, position) => [
        ...(element
          .getContext("2d")
          ?.getImageData(
            Math.floor(element.width * position),
            Math.floor(element.height * position),
            1,
            1
          ).data ?? []),
      ],
      center
    );
  await expect
    .poll(async () => {
      const rgba = await pixel();
      return rgba[3];
    })
    .toBe(255);
  await workspace.getByRole("button", { name: "1 px" }).click();
  const box = await canvas.boundingBox();
  if (box === null) {
    throw new Error("Missing eraser canvas");
  }
  await page.mouse.click(
    box.x + box.width * center,
    box.y + box.height * center
  );
  await page.mouse.move(0, 0);
  const expectDraft = async () => {
    await expect(
      workspace.getByText("1 stroke", { exact: true })
    ).toBeVisible();
    await expect.poll(pixel).toEqual([0, 0, 0, 0]);
  };
  await expectDraft();
  return expectDraft;
}

async function generate(page: Page, prompt: string) {
  await tab(page, "Generate").click();
  await page.getByRole("textbox", { name: "Prompt", exact: true }).fill(prompt);
  await page.getByLabel("Candidate count (1–4)").fill("1");
  await page
    .getByRole("group", { name: "Target Size" })
    .getByRole("button", { name: "32", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Generate 1 candidate", exact: true })
    .click();
  await openJob(page, prompt);
  await expect(jobStatus(page, prompt)).toHaveText("1/1 done");
}

test("Jobs keeps an eraser draft when hidden and asks before replacing it", async () => {
  test.setTimeout(90_000);

  await withProject(async (app, page, source) => {
    await generate(page, "Draft sprite");
    await generate(page, "Other sprite");
    await openJob(page, "Draft sprite");
    await reviewSelected(page);
    await page.getByRole("button", { name: "Open in Editor" }).click();
    await editor(page)
      .getByRole("button", { name: "Grid", exact: true })
      .click();
    await editor(page).getByRole("button", { name: "Apply grid" }).click();
    await expect(
      editor(page)
        .locator(".editor-tool-mount:not([hidden])")
        .getByLabel("Lineage")
    ).toContainText("grid 32×32 · saved");
    const expectDraft = await erase(page);

    await tab(page, "Library").click();
    await tab(page, "Jobs").click();
    await expectDraft();
    await tab(page, "Library").click();
    await page.getByRole("button", { name: "Project switcher" }).click();
    await page.getByRole("menuitem", { name: "Close Project" }).click();
    await expect(keepEditing(page)).toBeFocused();
    await keepEditing(page).click();
    await expect(leave(page)).toBeHidden();

    await app.evaluate(({ app: electronApp }) => {
      electronApp.quit();
    });
    const quit = page.getByRole("alertdialog", { name: "Quit GameArtCraft?" });
    await expect(quit).toContainText("unsaved editor changes");
    await quit.getByRole("button", { name: "Keep working" }).click();
    await expect(quit).toBeHidden();

    await chooseInput(app, source);
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    const expectLibraryDraft = await erase(page);
    await page.getByRole("button", { name: "Project switcher" }).click();
    await page.getByRole("menuitem", { name: "Close Project" }).click();
    const jobDraftWarning = await leave(page).textContent();
    await leave(page).getByRole("button", { name: "Discard draft" }).click();
    await expect(leave(page)).not.toHaveText(jobDraftWarning ?? "");
    await keepEditing(page).click();
    await expectLibraryDraft();

    const request = page.getByRole("button", {
      name: /^Other sprite .*Review candidates$/u,
    });
    await request.click();
    await expect(keepEditing(page)).toBeFocused();
    await keepEditing(page).click();
    await expect(tab(page, "Library")).toHaveAttribute("aria-selected", "true");
    await expect(leave(page)).toBeHidden();
    await tab(page, "Jobs").click();
    await expectDraft();
    // Let the idle Jobs listing poll again before checking the cancelled request.
    await page.waitForTimeout(31_000);
    await expectDraft();

    await tab(page, "Library").click();
    await request.click();
    await leave(page)
      .getByRole("button", { name: "Discard draft", exact: true })
      .click();
    await expect(tab(page, "Jobs")).toHaveAttribute("aria-selected", "true");
    await expect(editor(page)).toBeHidden();
    await expect(
      page.getByRole("region", { name: "Candidate review" })
    ).toContainText("Other sprite");
  });
});

/** Erases on R1 without saving, then approves an AI Edit of R1 as R2 in Jobs. */
async function replaceDraftedRevision(
  app: ElectronApplication,
  page: Page,
  source: string
) {
  await chooseInput(app, source);
  const importPng = page.getByRole("button", { name: "Import PNG" }).first();
  await expect(importPng).toBeEnabled();
  await importPng.press("Enter");
  await page.getByRole("button", { name: "Import and edit" }).press("Enter");
  await approveButton(page).click();
  const approved = page.getByRole("dialog", { name: "Approve new Asset" });
  await approved.getByLabel("Asset name").fill("Draft asset");
  await approved
    .getByRole("button", { name: "Approve new Asset" })
    .press("Enter");
  await expect(approved.getByText("Approved", { exact: true })).toBeVisible();
  await approved
    .getByRole("button", { name: "Edit locally", exact: true })
    .click();
  await editor(page)
    .getByRole("button", { name: "AI edit", exact: true })
    .click();
  const prompt = "Make the sprite blue";
  await page.getByRole("textbox", { name: "Prompt" }).fill(prompt);
  await page
    .getByRole("group", { name: "Target Size" })
    .getByRole("button", { name: "32", exact: true })
    .click();
  await tab(page, "Library").click();
  await editor(page)
    .getByRole("button", { name: "Edit locally", exact: true })
    .click();
  const expectDraft = await erase(page);
  await tab(page, "Generate").click();
  await page.getByRole("button", { name: "Generate 1 edit" }).click();
  await openJob(page, prompt);
  await expect(jobStatus(page, prompt)).toHaveText("1/1 done");
  await reviewSelected(page);
  await approveButton(page).click();
  const correction = page.getByRole("dialog", {
    name: "Approve new Revision",
  });
  await correction
    .getByRole("button", { name: "Approve new Revision" })
    .press("Enter");
  await expect(correction.getByText("Approved", { exact: true })).toBeVisible();
  return { expectDraft, correction };
}

const receiptActions = ["Open Asset", "Edit locally", "Export PNG"] as const;
for (const action of receiptActions) {
  test(`approval receipt asks before ${action} replaces a Library eraser draft`, async () => {
    test.setTimeout(60_000);

    await withProject(async (app, page, source) => {
      const { expectDraft, correction } = await replaceDraftedRevision(
        app,
        page,
        source
      );
      const png = test.info().outputPath("cancelled.png");
      const saveDialog = test.info().outputPath("save-dialog-shown");
      await app.evaluate(
        ({ dialog }, paths) => {
          const fs = process.getBuiltinModule("node:fs");
          if (fs === undefined) {
            throw new Error("Node filesystem unavailable");
          }
          dialog.showSaveDialog = async () => {
            fs.writeFileSync(paths.saveDialog, "");
            return await Promise.resolve({
              canceled: false,
              filePath: paths.png,
            });
          };
        },
        { png, saveDialog }
      );
      await correction
        .getByRole("button", { name: action, exact: true })
        .click();
      await expect(keepEditing(page)).toBeFocused();
      await keepEditing(page).click();
      await expect(leave(page)).toBeHidden();
      await expect(tab(page, "Jobs")).toHaveAttribute("aria-selected", "true");
      expect(existsSync(saveDialog)).toBe(false);
      expect(existsSync(png)).toBe(false);

      await tab(page, "Library").click();
      await expectDraft();
      await tab(page, "Jobs").click();
      await page.getByRole("button", { name: "Approved", exact: true }).click();
      await correction
        .getByRole("button", { name: action, exact: true })
        .click();
      await leave(page)
        .getByRole("button", { name: "Discard draft", exact: true })
        .click();
      await expect(tab(page, "Library")).toHaveAttribute(
        "aria-selected",
        "true"
      );
      if (action === "Edit locally") {
        await expect(editor(page)).toBeVisible();
        await editor(page)
          .getByRole("button", { name: "Edit locally", exact: true })
          .click();
        await editor(page)
          .getByRole("button", { name: "Eraser", exact: true })
          .click();
        await expect(
          editor(page).getByText("0 strokes", { exact: true })
        ).toBeVisible();

        await erase(page);
        await tab(page, "Jobs").click();
        await page
          .getByRole("button", { name: "Approved", exact: true })
          .click();
        await correction
          .getByRole("button", { name: action, exact: true })
          .click();
        await leave(page)
          .getByRole("button", { name: "Discard draft" })
          .click();
        await expect(tab(page, "Library")).toHaveAttribute(
          "aria-selected",
          "true"
        );
        await editor(page)
          .getByRole("button", { name: "Edit locally", exact: true })
          .click();
        await editor(page)
          .getByRole("button", { name: "Eraser", exact: true })
          .click();
        await expect(
          editor(page).getByText("0 strokes", { exact: true })
        ).toBeVisible();
      } else if (action === "Export PNG") {
        await expect.poll(() => existsSync(png)).toBe(true);
      } else {
        await expect(editor(page)).toBeHidden();
        await expect(
          page
            .getByRole("article", { name: /^Revision /u })
            .getByRole("button", { name: /^R2 · active/u })
        ).toBeVisible();
      }
    });
  });
}

/** The mounted tool that is on screen; hidden tools repeat the same notice. */
const shownTool = (page: Page) =>
  editor(page).locator(".editor-tool-mount:not([hidden])");

test("a replaced Revision says so before saving and keeps its draft", async () => {
  test.setTimeout(60_000);

  await withProject(async (app, page, source) => {
    const { expectDraft, correction } = await replaceDraftedRevision(
      app,
      page,
      source
    );
    await correction.getByRole("button", { name: "Close" }).last().click();
    await tab(page, "Library").click();
    await expectDraft();
    const notice = shownTool(page).getByText("R2 replaced R1");
    await expect(notice).toBeVisible();

    const openActive = shownTool(page).getByRole("button", { name: "Open R2" });
    await openActive.click();
    await expect(keepEditing(page)).toBeFocused();
    await keepEditing(page).click();
    await expectDraft();
    await expect(notice).toBeVisible();

    // The work stays usable: it can no longer correct R1, so it is kept apart.
    await shownTool(page)
      .getByRole("button", { name: "Save as new Candidate" })
      .click();
    await shownTool(page)
      .getByRole("button", { name: /^Keep C-/u })
      .click();
    const separate = page.getByRole("dialog", { name: "Approve new Asset" });
    await separate.getByLabel("Asset name").fill("Separate asset");
    await separate
      .getByRole("button", { name: "Approve new Asset" })
      .press("Enter");
    await expect(separate.getByText("Approved", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(separate).toBeHidden();

    await openActive.click();
    await expect(shownTool(page).locator(".editor-title")).toContainText(
      "Active Revision"
    );
    await expect(shownTool(page).getByLabel("Lineage")).toContainText("/ R2");
    await expect(notice).toBeHidden();
    await shownTool(page)
      .getByRole("button", { name: "Edit locally", exact: true })
      .click();
    await editor(page)
      .getByRole("button", { name: "Eraser", exact: true })
      .click();
    await expect(
      editor(page).getByText("0 strokes", { exact: true })
    ).toBeVisible();
  });
});

test("a replaced Revision still makes an independent color variant", async () => {
  test.setTimeout(60_000);

  await withProject(async (app, page, source) => {
    const { correction } = await replaceDraftedRevision(app, page, source);
    await correction.getByRole("button", { name: "Close" }).last().click();
    await tab(page, "Library").click();
    await expect(shownTool(page).getByText("R2 replaced R1")).toBeVisible();
    await editor(page)
      .getByRole("button", { name: "Variant", exact: true })
      .click();
    await leave(page).getByRole("button", { name: "Discard draft" }).click();
    const canvas = shownTool(page).getByRole("img", {
      name: /pick colors to map$/u,
    });
    await expect(canvas).toHaveAttribute("data-interactive", "true");
    const box = await canvas.boundingBox();
    if (box === null) {
      throw new Error("Missing variant canvas");
    }
    await page.mouse.click(box.x + box.width / 4, box.y + box.height / 4);
    await expect(
      shownTool(page)
        .getByRole("list", { name: "Color mappings" })
        .getByRole("listitem")
    ).toHaveCount(1);
    await shownTool(page)
      .getByRole("button", { name: /^Target color 1, /u })
      .click();
    const hex = page.getByRole("textbox", { name: "Hex" });
    await hex.fill("#00c020");
    await hex.press("Enter");
    await page.keyboard.press("Escape");
    await shownTool(page)
      .getByRole("button", { name: "Save as variant Candidate" })
      .click();
    await expect(
      shownTool(page).getByText("Color variant · saved")
    ).toBeVisible();
    await shownTool(page)
      .getByRole("button", { name: /^Keep C-/u })
      .click();
    const variant = page.getByRole("dialog", {
      name: "Approve separate Asset",
    });
    await variant.getByLabel("Asset name").fill("Green variant");
    await variant
      .getByRole("button", { name: "Approve separate Asset" })
      .press("Enter");
    await expect(variant.getByText("Approved", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(variant).toBeHidden();
  });
});

test("an unreadable parent preview offers Retry and keeps the draft", async () => {
  test.setTimeout(60_000);

  await withProject(async (app, page, source) => {
    await chooseInput(app, source);
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await approveButton(page).click();
    const approved = page.getByRole("dialog", { name: "Approve new Asset" });
    await approved.getByLabel("Asset name").fill("Draft asset");
    await approved
      .getByRole("button", { name: "Approve new Asset" })
      .press("Enter");
    const edit = approved.getByRole("button", { name: "Edit locally" });
    await expect(edit).toBeVisible();

    const assets = test.info().outputPath("project", "assets");
    const revision = readdirSync(assets).find((name) =>
      name.startsWith("revision-")
    );
    if (revision === undefined) {
      throw new Error("Missing approved Revision");
    }
    const png = resolve(assets, revision, "result.png");
    renameSync(png, `${png}.away`);
    await edit.click();
    await shownTool(page)
      .getByRole("button", { name: "Edit locally", exact: true })
      .click();
    const problem = shownTool(page).getByRole("alert").filter({
      hasText: "Couldn’t read R1",
    });
    const retry = shownTool(page).getByRole("button", { name: "Retry R1" });
    await expect(problem).toBeVisible();
    await retry.click();
    await expect(retry).toBeEnabled();
    await expect(problem).toBeVisible();

    renameSync(`${png}.away`, png);
    const expectDraft = await erase(page);
    await expect(problem).toBeVisible();
    await retry.click();
    await expect(problem).toBeHidden();
    await expectDraft();
    await shownTool(page)
      .getByRole("button", { name: "Save as new Candidate" })
      .click();
    const keep = shownTool(page).getByRole("button", { name: /^Keep C-/u });
    await expect(keep).toBeEnabled();
    await keep.click();
    const correction = page.getByRole("dialog", {
      name: "Approve new Revision",
    });
    await correction
      .getByRole("button", { name: "Approve new Revision" })
      .press("Enter");
    await expect(
      correction.getByText("Approved", { exact: true })
    ).toBeVisible();
  });
});
