import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import { activate, launchApp, test } from "../harness";

const knight = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/populated-project/assets/knight/source.png"
);

test("return to a project from the start screen, menu keys and the project switcher", async () => {
  const first = await launchApp();
  const { root } = first;
  const folder = first.projectFolder;
  {
    const { page } = first;
    await activate(page.getByRole("button", { name: "Create project" }));
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Küçük Adalar");
    await first.pickPath(folder);
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    await first.close({ keepRoot: true });
  }
  const s = await launchApp({ root });
  try {
    const { page } = s;
    const recent = page.getByRole("region", { name: "Recent projects" });
    await expect(recent.getByRole("listitem")).toHaveCount(1);
    await s.capture("recent-project-after-relaunch");
    await activate(
      recent.getByRole("button", { name: /^Küçük Adalar/u }).first()
    );
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();

    for (const [key, tab] of [
      ["2", "Generate"],
      ["3", "Jobs"],
      ["4", "Art Direction"],
      ["1", "Library"],
    ] as const) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      await page.keyboard.press(`ControlOrMeta+${key}`);
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      await expect(
        page.getByRole("tab", { name: tab, exact: true })
      ).toHaveAttribute("aria-selected", "true");
    }
    await page.keyboard.press("ControlOrMeta+k");
    await expect(
      page.getByRole("textbox", { name: "Search assets" })
    ).toBeFocused();
    await page.keyboard.press("ControlOrMeta+/");
    const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(help).toBeVisible();
    await s.capture("keyboard-shortcuts");
    await page.keyboard.press("Escape");
    await expect(help).toBeHidden();

    // Another folder is read before this project closes.
    const empty = resolve(root, "no-project-here");
    mkdirSync(empty);
    await s.pickPath(empty);
    await page.keyboard.press("ControlOrMeta+o");
    await expect(
      page.getByText("No project found in that folder")
    ).toBeVisible();
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    await s.capture("wrong-folder-keeps-project-open");

    await page.keyboard.press("ControlOrMeta+Shift+w");
    await expect(recent).toBeVisible();
    const manifest = resolve(folder, "gameartcraft.json");
    renameSync(manifest, `${manifest}.away`);
    await activate(
      recent.getByRole("button", { name: /^Küçük Adalar/u }).first()
    );
    await expect(page.getByRole("alert")).toBeVisible();
    await s.capture("recent-project-unavailable");
    renameSync(`${manifest}.away`, manifest);
    await activate(page.getByRole("button", { name: "Cancel", exact: true }));
    await activate(
      recent.getByRole("button", { name: /^Remove Küçük Adalar/u })
    );
    await expect(recent).toBeHidden();
    expect(existsSync(manifest)).toBe(true);
    s.note("Removing a recent project leaves its folder and files untouched.");
    await s.capture("recent-project-removed");
  } finally {
    await s.close();
  }
});

test("make a palette from the editor and return to the same image", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    await activate(page.getByRole("button", { name: "Create project" }));
    await page.getByRole("textbox", { name: "Project name" }).fill("Knight");
    await s.pickPath(s.projectFolder);
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    const original = resolve(s.root, "knight.png");
    copyFileSync(knight, original);
    await s.pickPath(original);
    await page.keyboard.press("ControlOrMeta+i");
    await activate(page.getByRole("button", { name: "Import and edit" }));
    const editor = page.getByRole("region", { name: "Image editor" });
    await expect(editor).toBeVisible();
    const result = await editor.getAttribute("data-result-id");

    await page.keyboard.press("p");
    const tool = editor.locator(".editor-tool-mount:not([hidden])");
    await s.capture("palette-tool-without-palettes");
    await activate(tool.getByRole("button", { name: "New palette…" }));
    await page.getByRole("textbox", { name: "Palette name" }).fill("Ember");
    const hex = page.getByRole("textbox", { name: "Hex" });
    await hex.fill("#0f8");
    await hex.press("Tab");
    await expect(hex).toHaveValue(/^00ff88$/iu);
    await activate(page.getByRole("button", { name: "Save palette" }));
    await expect(editor).toBeVisible();
    await expect(editor).toHaveAttribute("data-result-id", result ?? "");
    await expect(
      tool.getByRole("combobox", { name: /palette/iu }).first()
    ).toContainText("Ember");
    await expect(tool.getByText("Palette Lock").first()).toBeVisible();
    await s.capture("back-in-the-editor-with-the-palette");

    // The dock keeps the keyboard focus when it changes tools.
    const eraser = tool.getByRole("button", { name: /^Eraser/u });
    await eraser.focus();
    await eraser.press("Enter");
    await expect(tool.getByRole("button", { name: /^Eraser/u })).toBeFocused();
    await expect(
      tool.getByText("Eraser ready · drag on the image")
    ).toBeVisible();

    const wheel = tool.getByLabel("Zoom level");
    const before = (await wheel.textContent()) ?? "";
    const stage = await tool.locator(".editor-canvas").first().boundingBox();
    await page.mouse.move(
      (stage?.x ?? 0) + (stage?.width ?? 0) / 2,
      (stage?.y ?? 0) + (stage?.height ?? 0) / 2
    );
    await page.mouse.wheel(0, 120);
    await expect(wheel).not.toHaveText(before);
    await s.capture("zoomed-with-the-wheel");
    expect(readFileSync(original)).toEqual(readFileSync(knight));
    // Escape goes one layer up: first the focused tool's tooltip, then back.
    const tooltip = page.locator('[data-slot="tooltip-content"]');
    await expect(tooltip).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tooltip).toBeHidden();
    await expect(editor).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(editor).toBeHidden();
  } finally {
    await s.close();
  }
});
