import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { z } from "zod";

import { activate, importAtSourceSize, launchApp, test } from "../harness";
import type { Session } from "../harness";
import {
  activeTool,
  approve,
  editor,
  selectAsset,
  selectTool,
} from "./mvp-journey-helpers";

const repo = resolve(import.meta.dirname, "../../../..");
const sword = resolve(
  repo,
  "crates/core/tests/fixtures/target-review/sword-tip-kept.png"
);
const sample = resolve(repo, "apps/desktop/tests/fixtures/godot-delivery");

async function createProject(s: Session, folder: string) {
  const { page } = s;
  mkdirSync(folder, { recursive: true });
  await s.pickPath(folder);
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Project name" }).fill("Knight");
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await expect(
    page.getByRole("tab", { name: "Library", exact: true })
  ).toBeVisible();
}

async function approveAsset(s: Session, name: string) {
  const { page } = s;
  await page.getByRole("tab", { name: "Library", exact: true }).click();
  await s.pickPath(sword);
  await activate(page.getByRole("button", { name: "Import PNG" }).first());
  // Every Asset here starts from the same PNG, so later imports ask first.
  const again = page.getByRole("button", { name: "Import again" });
  const sizes = page.getByRole("group", { name: "Sprite size" });
  await expect(again.or(sizes)).toBeVisible();
  if (await again.isVisible()) {
    await activate(again);
  }
  await importAtSourceSize(page);
  await expect(editor(page)).toBeVisible();
  const approved = await approve(
    s,
    editor(page).getByRole("button", { name: /^Keep C-/u }),
    name
  );
  await activate(
    editor(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
  );
  return approved;
}

async function reviewExport(page: Page, name: string) {
  const revision = await selectAsset(page, name);
  await activate(revision.getByRole("button", { name: "Review export" }));
  return page
    .getByRole("region", { name: "PNG export" })
    .getByRole("region", { name: "Godot project" });
}

/** Approve a 64 px correction, visibly smaller than the 128 px R1. */
async function approveCorrection(s: Session, name: string) {
  const { page } = s;
  const revision = await selectAsset(page, name);
  await activate(
    revision.getByRole("button", { name: "Edit locally", exact: true })
  );
  await selectTool(page, "Grid");
  const grid = page.getByRole("region", { name: "Pixel grid" });
  await grid
    .getByRole("group", { name: "Target size" })
    .getByRole("button", { name: "64", exact: true })
    .click();
  await activate(grid.getByRole("button", { name: "Apply grid" }));
  await expect(activeTool(page).getByLabel("Lineage")).toContainText(
    /Grid 64×64 (?:· .*)?· saved/u
  );
  const approved = await approve(
    s,
    editor(page).getByRole("button", { name: /^Keep C-/u })
  );
  await activate(
    editor(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
  );
  return approved;
}

/**
 * An observer that keeps a real Godot editor open writes these JSON files to
 * GAC_VERIFY_GODOT_SESSION: `ready` (godot_root), `redeliver` once the first
 * PNG is bound in a scene, then `passed` or `failed`.
 */
async function observed(session: string, name: string) {
  const failed = resolve(session, "failed.json");
  const path = resolve(session, `${name}.json`);
  await expect
    .poll(() => existsSync(path) || existsSync(failed), {
      message: `the Godot observer writes ${path}`,
      timeout: 90_000,
    })
    .toBe(true);
  if (existsSync(failed)) {
    throw new Error(readFileSync(failed, "utf-8"));
  }
  const signal: unknown = JSON.parse(readFileSync(path, "utf-8"));
  return z.record(z.string(), z.unknown()).parse(signal);
}

/** Runs the real import, or records that it was not run. */
function importWithGodot(s: Session, game: string) {
  const godot = process.env.GAC_VERIFY_GODOT;
  if (godot === undefined || godot === "") {
    s.note("Godot import NOT run: GAC_VERIFY_GODOT is not set");
    return false;
  }
  const version = execFileSync(godot, ["--version"], { encoding: "utf-8" });
  execFileSync(godot, ["--headless", "--path", game, "--import"], {
    encoding: "utf-8",
    timeout: 90_000,
  });
  s.note(`real import by Godot ${version.trim()}`);
  return true;
}

function importedFiles(game: string) {
  return readdirSync(game, { recursive: true, encoding: "utf-8" })
    .filter((path) => path.endsWith(".import"))
    .map((path) => path.replaceAll("\\", "/"))
    .toSorted();
}

test("a user chooses the Godot project once and every delivery lands in its fixed folder", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    const game = resolve(s.root, "game");
    const delivery = resolve(game, "gameartcraft");
    cpSync(sample, game, { recursive: true });
    await createProject(s, s.projectFolder);
    const connection = page.getByRole("status", { name: "Godot connection" });
    await expect(connection).toHaveText("Godot Not connected");
    const knight = await approveAsset(s, "Şövalye Knight");
    const potion = await approveAsset(s, "Red potion");

    let godot = await reviewExport(page, "Şövalye Knight");
    await s.pickPath(s.projectFolder);
    await activate(
      godot.getByRole("button", { name: "Choose Godot project…" })
    );
    await expect(godot.getByRole("alert")).toContainText(
      "belongs to the GameArtCraft project"
    );
    await s.capture("refused-root");

    await s.pickPath(game);
    await activate(
      godot.getByRole("button", { name: "Choose Godot project…" })
    );
    await expect(godot.getByText("Godot 4.8 · tested version")).toBeVisible();
    await expect(connection).toContainText("res:// →");
    await expect(godot.getByText("sovalye-knight.png")).toBeVisible();
    expect(existsSync(delivery)).toBe(false);
    await s.capture("target-ready");
    await activate(godot.getByRole("button", { name: "Deliver R1 to Godot" }));
    const receipt = page.getByRole("region", { name: "PNG export" });
    await expect(
      receipt.getByRole("heading", { name: "Decoded from disk" })
    ).toBeVisible();
    await expect(
      receipt.getByText("res://gameartcraft/sovalye-knight.png")
    ).toBeVisible();
    await s.capture("first-delivery-receipt");
    expect(readFileSync(resolve(delivery, "sovalye-knight.png"))).toEqual(
      knight.bytes
    );

    // Reopen: the stored target is used without another folder dialog.
    await activate(page.getByRole("button", { name: "Project switcher" }));
    await activate(page.getByRole("menuitem", { name: "Close Project" }));
    await s.pickPath(s.projectFolder);
    await activate(
      page.getByRole("button", { name: "Open project…", exact: true })
    );
    await expect(
      page.getByRole("tab", { name: "Library", exact: true })
    ).toBeVisible();
    await expect(connection).toContainText("res:// →");
    godot = await reviewExport(page, "Red potion");
    await activate(godot.getByRole("button", { name: "Deliver R1 to Godot" }));
    await expect(
      receipt.getByText("res://gameartcraft/red-potion.png")
    ).toBeVisible();
    await s.capture("second-delivery-receipt");
    expect(readFileSync(resolve(delivery, "red-potion.png"))).toEqual(
      potion.bytes
    );
    expect(readdirSync(delivery).toSorted()).toEqual([
      "red-potion.png",
      "sovalye-knight.png",
    ]);

    await activate(
      receipt.getByRole("button", { name: "Library", exact: true })
    );
    godot = await reviewExport(page, "Red potion");
    await expect(godot.getByText(/^Already delivered as E-/u)).toBeVisible();
    await expect(
      godot.getByRole("button", { name: "Deliver R1 to Godot" })
    ).toBeDisabled();
    await s.capture("already-delivered");

    expect(existsSync(resolve(s.projectFolder, ".gdignore"))).toBe(false);
    copyFileSync(
      resolve(delivery, "red-potion.png"),
      test.info().outputPath("red-potion.png")
    );
    if (importWithGodot(s, game)) {
      expect(importedFiles(game)).toEqual([
        "gameartcraft/red-potion.png.import",
        "gameartcraft/sovalye-knight.png.import",
      ]);
    }
  } finally {
    await s.close();
  }
});

test("a moved Godot project keeps its PNG path and import settings after reconnecting", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    const game = resolve(s.root, "game");
    const moved = test.info().outputPath("İkinci Oyun");
    cpSync(sample, game, { recursive: true });
    await createProject(s, s.projectFolder);
    const first = await approveAsset(s, "Knight");
    let godot = await reviewExport(page, "Knight");
    await s.pickPath(game);
    await activate(
      godot.getByRole("button", { name: "Choose Godot project…" })
    );
    await activate(godot.getByRole("button", { name: "Deliver R1 to Godot" }));
    const panel = page.getByRole("region", { name: "PNG export" });
    const receipt = panel.getByRole("heading", { name: "Decoded from disk" });
    await expect(receipt).toBeVisible();
    await activate(panel.getByRole("button", { name: "Library", exact: true }));
    const second = await approveCorrection(s, "Knight");
    expect(second.bytes).not.toEqual(first.bytes);
    const imported = importWithGodot(s, game);
    // The Playwright output directory can be on a different volume.
    cpSync(game, moved, { recursive: true, errorOnExist: true, force: false });
    renameSync(game, resolve(s.root, "previous-game"));
    const file = resolve(moved, "gameartcraft/knight.png");
    const settings = imported ? readFileSync(`${file}.import`) : undefined;
    godot = await reviewExport(page, "Knight R2");
    const connection = page.getByRole("status", { name: "Godot connection" });
    await expect(connection).toHaveText("Godot Unavailable");
    await expect(connection).toHaveAttribute("title", game);
    await expect(godot.getByRole("alert")).toBeInViewport();
    await expect(
      godot.getByRole("button", { name: "Change…" })
    ).toBeInViewport();
    await s.capture("target-missing");
    await s.pickPath(moved);
    await activate(godot.getByRole("button", { name: "Change…" }));
    const redeliver = godot.getByRole("button", {
      name: "Redeliver R2 to Godot",
    });
    await expect(redeliver).toBeEnabled();
    await expect(connection).toContainText("res:// →");
    expect(readFileSync(file)).toEqual(first.bytes);
    await s.capture("reconnected");
    await activate(redeliver);
    await expect(receipt).toBeVisible();
    await expect(
      panel.getByText("res://gameartcraft/knight.png")
    ).toBeVisible();
    expect(readFileSync(file)).toEqual(second.bytes);
    expect(existsSync(game)).toBe(false);
    if (settings) {
      importWithGodot(s, moved);
      expect(readFileSync(`${file}.import`)).toEqual(settings);
      expect(importedFiles(moved)).toEqual(["gameartcraft/knight.png.import"]);
    }
    await s.capture("moved-redelivery");
  } finally {
    await s.close();
  }
});

test("a Project inside the Godot root keeps its Candidates and staging files out of the import", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    const game = resolve(s.root, "game");
    const folder = resolve(game, "art");
    cpSync(sample, game, { recursive: true });
    // A PNG beside the Project shows that the import itself works.
    mkdirSync(resolve(game, "control"));
    copyFileSync(sword, resolve(game, "control/control.png"));
    await createProject({ ...s, projectFolder: folder }, folder);
    const inside = { ...s, projectFolder: folder };
    const knight = await approveAsset(inside, "Knight");
    const godot = await reviewExport(page, "Knight");
    expect(existsSync(resolve(folder, ".gdignore"))).toBe(false);
    await s.pickPath(game);
    await activate(
      godot.getByRole("button", { name: "Choose Godot project…" })
    );
    await expect(godot.getByText("knight.png")).toBeVisible();
    expect(readFileSync(resolve(folder, ".gdignore"), "utf-8")).toBe("");
    await activate(godot.getByRole("button", { name: "Deliver R1 to Godot" }));
    await expect(page.getByText("res://gameartcraft/knight.png")).toBeVisible();
    await s.capture("nested-project-delivered");
    const delivered = resolve(game, "gameartcraft/knight.png");
    expect(readFileSync(delivered)).toEqual(knight.bytes);
    // An interrupted export leaves complete PNG bytes under this name.
    writeFileSync(
      resolve(game, `gameartcraft/.gac-export-${randomUUID()}.tmp`),
      knight.bytes
    );
    if (importWithGodot(s, game)) {
      expect(importedFiles(game)).toEqual([
        "control/control.png.import",
        "gameartcraft/knight.png.import",
      ]);
    }
  } finally {
    await s.close();
  }
});

test("an approved correction replaces the PNG at the same Godot path only when the user redelivers", async () => {
  test.setTimeout(240_000);
  const s = await launchApp();
  try {
    const { page } = s;
    const session = process.env.GAC_VERIFY_GODOT_SESSION ?? "";
    const live = session !== "";
    let game = resolve(s.root, "game");
    if (live) {
      const ready = await observed(session, "ready");
      game = z.string().parse(ready.godot_root);
    } else {
      cpSync(sample, game, { recursive: true });
      s.note("Live editor NOT observed: GAC_VERIFY_GODOT_SESSION is not set");
    }
    const file = resolve(game, "gameartcraft/knight.png");
    const importFile = `${file}.import`;
    const scene = resolve(game, "proof.tscn");
    await createProject(s, s.projectFolder);
    const r1 = await approveAsset(s, "Knight");
    let godot = await reviewExport(page, "Knight");
    await s.pickPath(game);
    await activate(
      godot.getByRole("button", { name: "Choose Godot project…" })
    );
    await activate(godot.getByRole("button", { name: "Deliver R1 to Godot" }));
    const panel = page.getByRole("region", { name: "PNG export" });
    const written = panel.getByRole("heading", { name: "Decoded from disk" });
    await expect(written).toBeVisible();
    await s.capture("first-delivery");
    if (live) {
      await observed(session, "redeliver");
    } else if (!importWithGodot(s, game)) {
      writeFileSync(importFile, "mipmaps/generate=true\n");
    }
    const importBytes = readFileSync(importFile);
    const sceneBytes = readFileSync(scene);
    const receipts = resolve(s.projectFolder, "png-exports");
    const [firstReceipt = ""] = readdirSync(receipts);
    const firstRecord = readFileSync(resolve(receipts, firstReceipt));

    await activate(panel.getByRole("button", { name: "Library", exact: true }));
    const r2 = await approveCorrection(s, "Knight");
    expect(r2.assetId).toBe(r1.assetId);
    expect(r2.bytes).not.toEqual(r1.bytes);
    godot = await reviewExport(page, "Knight R2");
    const comparison = godot.getByRole("group", { name: "Redelivery" });
    await expect(comparison).toContainText("In Godot now");
    await expect(comparison.locator("img")).toHaveCount(2);
    await comparison.scrollIntoViewIfNeeded();
    await s.capture("approved-not-redelivered");
    expect(readFileSync(file)).toEqual(r1.bytes);

    const redeliver = godot.getByRole("button", {
      name: "Redeliver R2 to Godot",
    });
    if (!live) {
      writeFileSync(file, "painted over in another tool");
      await activate(redeliver);
      await expect(godot.getByRole("alert")).toContainText(
        "was changed outside GameArtCraft"
      );
      await expect(redeliver).toBeDisabled();
      await s.capture("changed-file-kept");
      expect(readFileSync(file, "utf-8")).toBe("painted over in another tool");
      writeFileSync(file, r1.bytes);
      await activate(godot.getByRole("button", { name: "Check again" }));
    }
    const previousSecond = Math.floor(statSync(file).mtimeMs / 1000);
    await activate(redeliver);
    await expect(written).toBeVisible();
    await expect(
      panel.getByText("res://gameartcraft/knight.png")
    ).toBeVisible();
    await s.capture("redelivery-receipt");
    expect(readFileSync(file)).toEqual(r2.bytes);
    expect(Math.floor(statSync(file).mtimeMs / 1000)).toBeGreaterThan(
      previousSecond
    );
    if (live) {
      const passed = await observed(session, "passed");
      expect(passed.resource_path).toBe("res://gameartcraft/knight.png");
      s.note(`live Godot editor reimported R2: ${String(passed.evidence_dir)}`);
    }
    expect(readFileSync(importFile)).toEqual(importBytes);
    expect(readFileSync(scene)).toEqual(sceneBytes);
    expect(readFileSync(resolve(receipts, firstReceipt))).toEqual(firstRecord);
    expect(readdirSync(receipts)).toHaveLength(2);

    const previous = panel.getByRole("button", {
      name: /^View receipt .*Previous$/u,
    });
    await activate(previous);
    await expect(
      panel.getByRole("heading", { name: "Historical receipt" })
    ).toBeVisible();
    await s.capture("previous-receipt");
    await activate(page.getByRole("button", { name: "Project switcher" }));
    await activate(page.getByRole("menuitem", { name: "Close Project" }));
    await expect(
      page.getByRole("button", { name: "Open project…", exact: true })
    ).toBeVisible();
  } finally {
    await s.close();
  }
});
