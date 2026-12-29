import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { _electron as electron, expect } from "@playwright/test";
import type { ElectronApplication, Page } from "@playwright/test";

import { activate } from "../../../.claude/skills/verify-gameartcraft/harness";
import { closeApp, test } from "./close-app";

const desktop = resolve(import.meta.dirname, "..");
const drawing = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/real-grid/clean-guided.png"
);

async function launch() {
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
  // Local work never needs the provider; this one is always unavailable.
  const bin = test.info().outputPath("bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(resolve(bin, "codex"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  env.PATH = `${bin}:${env.PATH ?? "/usr/bin:/bin"}`;
  const userData = `--user-data-dir=${test.info().outputPath("user-data")}`;
  return await electron.launch(
    process.env.PACKAGED_SMOKE === "1"
      ? {
          env,
          args: [userData],
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
        }
      : { env, executablePath: electronPath, args: [desktop, userData] }
  );
}

async function pick(app: ElectronApplication, path: string) {
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = async () =>
      await Promise.resolve({ canceled: false, filePaths: [filePath] });
  }, path);
}

async function createProject(app: ElectronApplication, page: Page) {
  const folder = test.info().outputPath("project");
  mkdirSync(folder, { recursive: true });
  await pick(app, folder);
  await activate(
    page.getByRole("button", { name: "Create project", exact: true })
  );
  await page.getByRole("textbox", { name: "Project name" }).fill("Lantern");
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  return folder;
}

async function importFile(app: ElectronApplication, page: Page, path: string) {
  await pick(app, path);
  const button = page.getByRole("button", { name: "Import PNG" }).first();
  await expect(button).toBeEnabled();
  await activate(button);
}

const inspector = (page: Page) =>
  page.getByRole("complementary", { name: "Selected result" });
const imageEditor = (page: Page) =>
  page.getByRole("region", { name: "Image editor" });

async function applyGrid(page: Page) {
  const editor = imageEditor(page);
  const opened = await editor.getAttribute("data-result-id");
  await editor.getByRole("button", { name: "Apply grid", exact: true }).click();
  await expect
    .poll(
      async () => {
        const result = await editor.getAttribute("data-result-id");
        return result ?? opened;
      },
      { timeout: 20_000 }
    )
    .not.toBe(opened);
}

async function backToLibrary(page: Page) {
  const editor = imageEditor(page);
  await editor
    .getByRole("navigation", { name: "Editor location" })
    .getByRole("button", { name: "Library", exact: true })
    .click();
  await expect(editor).toBeHidden();
}

async function shot(page: Page, name: string) {
  await page.screenshot({
    path: test.info().outputPath(`${name}.png`),
    animations: "disabled",
  });
}

test("an import keeps its name and sprite size through a restart, asks before a second copy and becomes an Asset", async () => {
  test.setTimeout(120_000);

  const source = test.info().outputPath("01-fener-bekcisi.png");
  copyFileSync(drawing, source);
  const original = readFileSync(source);

  const first = await launch();
  let folder = "";
  try {
    const page = await first.firstWindow();
    folder = await createProject(first, page);
    await importFile(first, page, source);
    const sizes = page.getByRole("group", { name: "Sprite size" });
    await expect(
      sizes.getByRole("button", { name: "64", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await shot(page, "import-sizes");
    await activate(page.getByRole("button", { name: "Import and edit" }));
    await expect(imageEditor(page)).toBeVisible();
  } finally {
    await closeApp(first);
  }

  const second = await launch();
  try {
    const page = await second.firstWindow();
    await pick(second, folder);
    await activate(page.getByRole("button", { name: "Open Project" }));
    const pending = inspector(page);
    await expect(
      pending.getByRole("heading", { name: "01-fener-bekcisi", exact: true })
    ).toBeVisible();
    await expect(pending.getByText("Needs a size")).toBeVisible();
    const prepare = pending.getByRole("button", { name: "Prepare at 64×64" });
    await expect(prepare).toBeEnabled();
    await shot(page, "library-needs-size");

    // The same PNG again: without results, the copy itself opens.
    await importFile(second, page, source);
    const notice = page.getByRole("region", {
      name: "Already in this project",
    });
    await expect(notice).toContainText("01-fener-bekcisi.png");
    await shot(page, "import-existing");
    const editor = imageEditor(page);
    await activate(
      notice.getByRole("button", { name: /^Open C-\w{4} · 1254×1254$/u })
    );
    await expect(editor).toBeVisible();
    expect(readdirSync(resolve(folder, "assets"))).toHaveLength(1);
    await backToLibrary(page);
    // Keyboard work goes on from the card of the image that was edited.
    await expect(page.locator("[id^='library-result-']:focus")).toHaveCount(1);

    await activate(prepare);
    await expect(
      editor
        .getByRole("toolbar", { name: "Editor tools" })
        .getByRole("button", { name: "Grid", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await applyGrid(page);
    // The result can change while Apply is still settling. Wait for the
    // saved state before asking the editor to leave.
    await expect(
      editor.getByRole("status", { name: "Editor status" })
    ).toContainText("64×64 · saved");
    const prepared = await editor.getAttribute("data-result-id");
    await backToLibrary(page);

    // Now the same PNG leads to the result made from it.
    await importFile(second, page, source);
    await expect(notice).toContainText("Its newest result is 64×64 grid.");
    const openNewest = notice.getByRole("button", {
      name: /^Open C-\w{4} · 64×64$/u,
    });
    await expect(openNewest).toBeFocused();
    await shot(page, "import-existing-result");
    await activate(openNewest);
    await expect(editor).toHaveAttribute("data-result-id", prepared ?? "");
    await backToLibrary(page);

    // The import knows its result and says what keeps it.
    await activate(page.getByRole("button", { name: /^Imported PNGs 1$/u }));
    await expect(
      page.getByRole("button", { name: /^01-fener-bekcisi.*Newest: 64×64/u })
    ).toBeVisible();
    await expect(
      pending.getByRole("button", { name: "Edit original" })
    ).toBeEnabled();
    await shot(page, "library-import-in-progress");
    await activate(
      pending.getByRole("button", { name: "Remove its result first" })
    );
    await expect(
      page.getByRole("button", { name: /^01-fener-bekcisi · 64×64 grid/u })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      pending.getByRole("button", { name: "Remove…" })
    ).toBeVisible();
    await activate(page.getByRole("button", { name: /^Imported PNGs 1$/u }));
    await activate(
      pending.getByRole("button", { name: /^Open C-\w{4} · 64×64$/u })
    );
    await expect(editor).toHaveAttribute("data-result-id", prepared ?? "");
    await backToLibrary(page);
    await expect(
      page.getByRole("button", { name: /^Candidates 1$/u })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("button", { name: /^01-fener-bekcisi · 64×64 grid/u })
    ).toHaveAttribute("aria-pressed", "true");
    await activate(pending.getByRole("button", { name: "Open in Editor" }));

    await activate(editor.getByRole("button", { name: /^Keep C-/u }));
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await expect(approval.getByLabel("Asset name")).toHaveValue(
      "fener bekcisi"
    );
    await shot(page, "approval-prefilled");
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    await backToLibrary(page);
    await expect(
      page.getByRole("button", { name: /^All assets 1$/u })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("button", { name: /^fener bekcisi/u })
    ).toHaveAttribute("aria-pressed", "true");
    await shot(page, "library-new-asset");
    await activate(page.getByRole("button", { name: /^Imported PNGs 1$/u }));
    await expect(
      page.getByRole("button", { name: /^01-fener-bekcisi.*Used in/u })
    ).toBeVisible();
    await shot(page, "library-imported");

    // An approved import leads to its Asset.
    await importFile(second, page, source);
    await activate(notice.getByRole("button", { name: "Open fener bekcisi" }));
    await expect(
      page.getByRole("region", { name: "Asset detail", exact: true })
    ).toBeVisible();
    expect(readFileSync(source)).toEqual(original);
  } finally {
    await closeApp(second);
  }
});

test("removes an unapproved result with its steps and brings it back with Undo", async () => {
  test.setTimeout(90_000);

  const app = await launch();
  try {
    const page = await app.firstWindow();
    const folder = await createProject(app, page);
    const lantern = test.info().outputPath("lantern.png");
    copyFileSync(drawing, lantern);
    await importFile(app, page, lantern);
    await activate(page.getByRole("button", { name: "Import and edit" }));
    // The chosen sprite size opens on Grid.
    await expect(imageEditor(page)).toBeVisible();
    await applyGrid(page);
    await expect(
      imageEditor(page).getByText(/already has exactly these pixels/u)
    ).toBeVisible();
    await backToLibrary(page);

    const tile = page.getByRole("button", { name: /^lantern · 64×64 grid/u });
    await expect(tile).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^Candidates 1$/u })
    ).toBeVisible();
    await expect(
      inspector(page).getByRole("region", { name: "Earlier steps" })
    ).toContainText("Earlier steps (1)");
    await shot(page, "library-steps");
    const assets = resolve(folder, "assets");
    const saved = readdirSync(assets).toSorted();

    await activate(inspector(page).getByRole("button", { name: "Remove…" }));
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("Remove 2 results?");
    await shot(page, "library-remove");
    await activate(confirm.getByRole("button", { name: "Remove 2 results" }));
    await expect(tile).toHaveCount(0);
    await expect(
      page.getByText(/^Removed lantern · 64×64 grid$/u)
    ).toBeVisible();
    await shot(page, "library-removed");
    expect(readdirSync(assets)).toHaveLength(0);

    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(tile).toHaveAttribute("aria-pressed", "true", {
      timeout: 20_000,
    });
    expect(readdirSync(assets).toSorted()).toEqual(saved);
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .analyze();
    expect(accessibility.violations).toEqual([]);
  } finally {
    await closeApp(app);
  }
});
