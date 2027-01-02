import {
  copyFileSync,
  existsSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import {
  createPalette,
  onlyPaletteId,
} from "../../../../apps/desktop/tests/art-direction-helpers";
import {
  jobStatus,
  openJob,
  reviewSelected,
  slotFacts,
} from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, launchApp, test } from "../harness";

// The 4 × 2 source from the HD generation e2e test has gradated alpha.
const sourcePng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAYAAAB/qH1jAAAAFUlEQVR4nGNgYPjP8ExDpAGGGdAFAMO7C8t0G7T+AAAAAElFTkSuQmCC",
  "base64"
);

test("HD prepares and exports a 4K transparent PNG while keeping the source size separate", async () => {
  const s = await launchApp({ codex: "fake" });
  try {
    const { page } = s;
    const fixture = resolve(s.root, "fake-hd-art.png");
    writeFileSync(fixture, sourcePng);
    s.plan(1, "ok", fixture);
    s.plan(2, "ok", fixture);
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toBeVisible();
    await page.keyboard.press("Escape");

    await s.pickPath(s.projectFolder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page.getByRole("textbox", { name: "Project name" }).fill("HD cape");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    await createPalette(page, "Pixel palette", ["#000000", "#FFFFFF"]);

    const generateTab = page.getByRole("tab", {
      name: "Generate",
      exact: true,
    });
    await generateTab.click();
    const prompt = page.getByRole("textbox", { name: "Prompt", exact: true });
    const generate = page.getByRole("button", {
      name: "Generate 1 candidate",
      exact: true,
    });
    await page.getByLabel("Candidate count (1–4)").fill("1");
    const paletteId = onlyPaletteId(s.projectFolder);
    await page
      .getByLabel("Independent Palette (optional)")
      .selectOption(paletteId);
    const lock = page.getByRole("switch", { name: "Independent Palette Lock" });
    await lock.click();
    await expect(lock).toHaveAttribute("aria-checked", "true");
    await prompt.fill("Pixel cape");
    await activate(generate);
    await openJob(page, "Pixel cape");
    await expect(jobStatus(page, "Pixel cape")).toHaveText("1 to review");
    await s.capture("pixel-art-job-with-palette");

    await generateTab.click();
    await page.getByRole("button", { name: "HD", exact: true }).click();
    await expect(page.getByLabel("Style Profile for this job")).toHaveValue("");
    await expect(lock).toHaveAttribute("aria-checked", "false");
    await page.getByRole("button", { name: "4K", exact: true }).click();
    const title = "HD character with a red cape";
    await prompt.fill(title);
    await s.capture("hd-composer-4k-palette-lock-off");
    await activate(generate);
    await openJob(page, title);
    await expect(jobStatus(page, title)).toHaveText("1 to review");
    await reviewSelected(page);
    await page.context().setOffline(true);
    await page.getByRole("button", { name: "Open in Editor" }).click();
    const editor = page.getByRole("region", { name: "Image editor" });
    const tools = editor.getByRole("toolbar", { name: "Editor tools" });
    const active = editor.locator(".editor-tool-mount:not([hidden])");
    const approve = editor.getByRole("button", { name: /^Keep C-/u });
    await expect(approve).toBeDisabled();
    await expect(
      tools.getByRole("button", { name: "Grid", exact: true })
    ).toHaveCount(0);
    await expect(
      tools.getByRole("button", { name: "Palette", exact: true })
    ).toHaveCount(0);

    await tools.getByRole("button", { name: "Alpha", exact: true }).click();
    await expect(
      active.getByText("Native alpha detected", { exact: false }).first()
    ).toBeVisible();
    await s.capture("hd-native-alpha");
    await tools.getByRole("button", { name: "Eraser", exact: true }).click();
    const canvas = active.getByRole("img", { name: "Eraser draft canvas" });
    await expect(canvas).toHaveAttribute("data-interactive", "true");
    const bounds = await canvas.boundingBox();
    if (bounds === null) {
      throw new Error("Missing HD eraser canvas");
    }
    await canvas.click({
      position: { x: (bounds.width * 7) / 8, y: bounds.height / 4 },
    });
    await expect(active.getByText("1 stroke", { exact: true })).toBeVisible();
    await s.capture("hd-eraser-draft");
    await active.getByRole("button", { name: "Save as new Candidate" }).click();
    await expect(active.getByLabel("Lineage")).toContainText(
      "1 stroke erased · saved"
    );

    await tools.getByRole("button", { name: "HD size", exact: true }).click();
    const size = active.getByRole("region", { name: "HD size" });
    const facts = size.getByLabel("HD delivery size");
    const fact = (name: string) =>
      facts
        .locator("div")
        .filter({ has: page.getByRole("term").filter({ hasText: name }) })
        .getByRole("definition");
    await expect(fact("Source Size")).toHaveText("4 × 2 px");
    await expect(fact("Target Size")).toHaveText("3840 × 2160 px");
    await expect(fact("Actual Size")).toHaveText("4 × 2 px");
    await s.capture("hd-source-and-target-sizes");
    await size.getByRole("button", { name: "Cover", exact: true }).click();
    // A changed fit enables Reset beside the primary action.
    await expect(
      size.getByRole("button", { name: "Reset", exact: true })
    ).toBeEnabled();
    await size.getByRole("button", { name: "Prepare HD delivery" }).click();
    await expect(size.getByText(/Local upscale/u)).toBeVisible({
      timeout: 20_000,
    });
    await expect(fact("Actual Size")).toHaveText("3840 × 2160 px");
    await expect(
      size.getByText(/Center crop: 3840 × 2160 px within 4320 × 2160 px/u)
    ).toBeVisible();
    await s.capture("hd-delivery-prepared");

    const prepared = await editor.getAttribute("data-result-id");
    if (prepared === null) {
      throw new Error("Missing prepared HD Candidate");
    }
    const assets = resolve(s.projectFolder, "assets");
    const record = resolve(assets, prepared, "result.generation.json");
    expect(JSON.parse(readFileSync(record, "utf-8"))).toMatchObject({
      local: { operation: "hdResize" },
    });
    await activate(approve);
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill("HD red cape");
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await s.capture("hd-approved");
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    await expect(approval).toBeHidden();
    // The closing dialog keeps the keyboard until it leaves the page.
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("navigation", { name: "Generation jobs" }),
      "Escape leaves the editor after the approval closes"
    ).toBeVisible();
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    await page
      .getByRole("button", { name: "HD red cape", exact: true })
      .click();

    const output = resolve(s.root, "red-cape-4k.png");
    await s.saveTo(output);
    const selection = page.getByRole("complementary", {
      name: "Selected result",
    });
    await activate(selection.getByRole("button", { name: "Review export" }));
    const exportPanel = page.getByRole("region", { name: "PNG export" });
    await activate(
      exportPanel.getByRole("button", { name: "Export PNG", exact: true })
    );
    await expect(
      exportPanel.getByRole("heading", { name: "Decoded from disk" })
    ).toBeVisible();
    await expect(
      exportPanel.getByText("Partial alpha is preserved in HD.", {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      exportPanel
        .locator(".export-facts")
        .getByText("4 × 2 px", { exact: true })
    ).toBeVisible();
    await expect(
      exportPanel.getByText("3840 × 2160 px · decoded")
    ).toBeVisible();
    await expect(exportPanel.getByText("Doesn’t apply")).toHaveCount(2);
    await s.capture("hd-export-decoded-from-disk");
    await exportPanel.getByRole("button", { name: "Open PNG at 1:1" }).click();
    await expect(
      exportPanel.getByRole("img", { name: "Export file preview" })
    ).toHaveJSProperty("width", 3840);
    await s.capture("hd-export-opened-at-true-size");

    const decoded = await page.evaluate(async (base64) => {
      const bytes = Uint8Array.from(
        atob(base64),
        (byte) => byte.codePointAt(0) ?? 0
      );
      const bitmap = await createImageBitmap(
        new Blob([bytes], { type: "image/png" })
      );
      const { width, height } = bitmap;
      const context = new OffscreenCanvas(width, height).getContext("2d");
      if (!context) {
        throw new Error("PNG decode canvas unavailable");
      }
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
      return {
        width,
        height,
        alpha: [
          [0, 200],
          [1920, 100],
          [3839, 100],
          [3839, 2050],
        ].map(([x, y]) => context.getImageData(x, y, 1, 1).data[3]),
      };
    }, readFileSync(output).toString("base64"));
    expect(decoded).toEqual({
      width: 3840,
      height: 2160,
      alpha: [0, 128, 0, 128],
    });
    const source = readdirSync(assets).find((entry) => {
      const metadata = resolve(assets, entry, "source.generation.json");
      return (
        existsSync(metadata) && readFileSync(metadata, "utf-8").includes(title)
      );
    });
    if (source === undefined) {
      throw new Error("Missing original HD Source");
    }
    expect(readFileSync(resolve(assets, source, "source.png"))).toEqual(
      sourcePng
    );
    await openJob(page, title);
    await expect(slotFacts(page)).toContainText("HD red cape");
    await s.capture("hd-source-to-approved-delivery");
    copyFileSync(output, test.info().outputPath("red-cape-4k.png"));
    s.note(
      `The hdResize Candidate record is at assets/${prepared}/result.generation.json. Exported red-cape-4k.png decoded as 3840 × 2160 with alpha samples 0, 128, 0, 128. The generated 4 × 2 Source PNG remained byte-identical.`
    );
  } finally {
    await s.close();
  }
});
