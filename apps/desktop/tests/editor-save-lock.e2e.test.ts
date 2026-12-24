import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";

import { launchApp } from "../../../.claude/skills/verify-gameartcraft/harness";
import { createPalette } from "./art-direction-helpers";
import { test } from "./close-app";

const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/pixel-grid-soft.png"
);

async function openGrid(session: Awaited<ReturnType<typeof launchApp>>) {
  const { page, projectFolder, pickPath } = session;
  const tab = (name: string) => page.getByRole("tab", { name, exact: true });
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Project name" })
    .fill("Editor saves");
  await pickPath(projectFolder);
  await page.getByRole("button", { name: "Choose folder" }).press("Enter");
  await page.getByRole("button", { name: "Create Project" }).press("Enter");
  await tab("Library").click();
  await pickPath(fixture);
  await page.getByRole("button", { name: "Import PNG" }).first().press("Enter");
  await page.getByRole("button", { name: "Import and edit" }).press("Enter");
  const editor = page.getByRole("region", { name: "Image editor" });
  const active = editor.locator(".editor-tool-mount:not([hidden])");
  const tool = async (name: string) => {
    await active
      .getByRole("toolbar", { name: "Editor tools" })
      .getByRole("button", { name, exact: true })
      .click();
  };
  await tool("Grid");
  await active
    .getByRole("group", { name: "Target size" })
    .getByRole("button", { name: "32", exact: true })
    .click();
  return {
    tab,
    active,
    tool,
    editor,
    assets: resolve(projectFolder, "assets"),
  };
}

async function holdGridSave(page: Page) {
  await page.evaluate(() => {
    // oxlint-disable-next-line typescript/unbound-method -- Keep the native port receiver.
    const original = MessagePort.prototype.postMessage;
    const { dataset } = document.documentElement;
    MessagePort.prototype.postMessage = new Proxy(original, {
      apply(target, receiver: MessagePort, args: unknown[]) {
        const [message] = args;
        if (typeof message === "string") {
          const path = /"u":"(?<path>\/[^"]+)"/u.exec(message)?.groups?.path;
          if (
            path === "/editing/applyPixelGrid" &&
            dataset.gridHeld === undefined
          ) {
            dataset.gridHeld = "true";
            window.addEventListener(
              "test:release-grid",
              () => {
                Reflect.apply(target, receiver, args);
              },
              { once: true }
            );
            return;
          }
          if (path === "/editing/applyIntegerScale") {
            dataset.scaleSaves = String(Number(dataset.scaleSaves ?? 0) + 1);
          }
        }
        Reflect.apply(target, receiver, args);
      },
    });
  });
}

test("a held Grid save blocks Scale and approval until the saved Grid becomes the base", async () => {
  const session = await launchApp();
  const { page } = session;
  try {
    const { active, tool, editor, assets } = await openGrid(session);
    const source = await editor.getAttribute("data-result-id");
    await tool("Scale");
    const scale = active.getByRole("button", { name: "Apply 2×" });
    await expect(scale).toBeEnabled();
    await tool("Grid");
    await holdGridSave(page);
    await active.getByRole("button", { name: "Apply grid" }).click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-grid-held",
      "true"
    );
    await tool("Scale");
    await expect(scale).toBeDisabled();
    await scale.dispatchEvent("click");
    expect(
      await page.locator("html").getAttribute("data-scale-saves")
    ).toBeNull();
    const approval = active.getByRole("button", { name: /^Keep C-/u });
    await expect(approval).toBeDisabled();
    await expect(approval).toHaveAccessibleDescription(
      "Wait for the current save to finish."
    );

    await page.evaluate(() =>
      window.dispatchEvent(new Event("test:release-grid"))
    );
    await expect(active.getByLabel("Lineage")).toContainText("grid 32×32");
    const grid = await editor.getAttribute("data-result-id");
    await scale.click();
    await expect(active.getByLabel("Lineage")).toContainText(
      "2× scale · saved"
    );
    const scaled = await editor.getAttribute("data-result-id");
    expect(source).toBeTruthy();
    expect(grid).toBeTruthy();
    expect(scaled).toBeTruthy();
    expect(new Set(readdirSync(assets))).toEqual(
      new Set([source, grid, scaled])
    );
    const record = (id: string | null) =>
      JSON.parse(
        readFileSync(
          resolve(assets, String(id), "result.generation.json"),
          "utf8"
        )
      ) as { lineage: string[] };
    expect(record(grid).lineage).toEqual([source]);
    expect(record(scaled).lineage).toEqual([grid]);
  } finally {
    await session.close();
  }
});

test("editing a Grid palette refreshes the visible preview and saves those pixels", async () => {
  const session = await launchApp();
  const { page } = session;
  try {
    const { tab, active, editor, assets } = await openGrid(session);
    await tab("Art Direction").click();
    await createPalette(page, "Grid ink", ["#FF0000"]);
    await tab("Library").click();
    await active
      .getByRole("combobox", { name: "Grid palette" })
      .selectOption({ label: "Grid ink" });
    await active.getByRole("button", { name: "1:1" }).click();
    const canvas = active.getByRole("img", { name: "Grid correction preview" });
    const pixels = async () =>
      await canvas.evaluate((node: HTMLCanvasElement) => {
        const context = node.getContext("2d");
        if (context === null) {
          throw new Error("Grid preview canvas unavailable");
        }
        return [...context.getImageData(0, 0, node.width, node.height).data];
      });
    const apply = active.getByRole("button", { name: "Apply grid" });
    await expect(apply).toBeEnabled();
    await expect
      .poll(async () => (await pixels()).slice(0, 4))
      .toEqual([255, 0, 0, 255]);

    await tab("Art Direction").click();
    await page
      .getByRole("button", { name: "Colour 1: #FF0000" })
      .press("Enter");
    await page.getByRole("textbox", { name: "Hex" }).fill("0000FF");
    await page.getByRole("button", { name: "Save palette" }).press("Enter");
    await expect(
      page.getByRole("button", { name: "Colour 1: #0000FF" })
    ).toBeVisible();
    await tab("Library").click();
    await expect
      .poll(async () => (await pixels()).slice(0, 4))
      .toEqual([0, 0, 255, 255]);
    await expect(apply).toBeEnabled();
    const shown = await pixels();
    await apply.click();
    await expect(active.getByLabel("Lineage")).toContainText(
      "grid 32×32 · saved"
    );
    const savedId = await editor.getAttribute("data-result-id");
    const saved = PNG.sync.read(
      readFileSync(resolve(assets, String(savedId), "result.png"))
    );
    expect([saved.width, saved.height]).toEqual([32, 32]);
    expect([...saved.data]).toEqual(shown);
  } finally {
    await session.close();
  }
});
