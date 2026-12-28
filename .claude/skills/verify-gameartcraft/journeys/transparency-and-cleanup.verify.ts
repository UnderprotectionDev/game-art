import {
  copyFileSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";

import { activate, launchApp, test } from "../harness";
import type { Session } from "../harness";

const knight = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/background-transparency/knight-opaque.png"
);
// The 3 × 2 RGBA fixture from manual-cleanup.e2e.test.ts.
const potion = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAYAAACddGYaAAAAHElEQVR4nGNoYGD4z8nB/h9IMzCAOAeA1H8gDQBbRgfUh2QZIwAAAABJRU5ErkJggg==",
  "base64"
);

const editor = (page: Page) =>
  page.getByRole("region", { name: "Image editor" });
const active = (page: Page) =>
  editor(page).locator(".editor-tool-mount:not([hidden])");
const tool = (page: Page, name: string) =>
  editor(page)
    .getByRole("toolbar", { name: "Editor tools" })
    .getByRole("button", { name, exact: true });

async function importPng(
  s: Session,
  title: string,
  path: string,
  target?: string
) {
  const { page } = s;
  await s.pickPath(s.projectFolder);
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Project name" }).fill(title);
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await s.pickPath(path);
  await activate(page.getByRole("button", { name: "Import PNG" }).first());
  if (target !== undefined) {
    await page.getByRole("button", { name: "Custom" }).press("Enter");
    await page.getByRole("spinbutton", { name: "Sprite width" }).fill(target);
    await page.getByRole("spinbutton", { name: "Sprite height" }).fill(target);
  }
  await activate(page.getByRole("button", { name: "Import and edit" }));
  await expect(editor(page)).toBeVisible();
}

test("a 128 px image offers single-pixel cleanup alongside proportional brushes", async () => {
  const s = await launchApp();
  try {
    const file = resolve(s.root, "detail.png");
    const png = new PNG({ width: 128, height: 128 });
    png.data.fill(255);
    png.data[0] = 0;
    writeFileSync(file, PNG.sync.write(png));
    await importPng(s, "Detail", file);
    await tool(s.page, "Eraser").click();
    const brush = (name: string) =>
      active(s.page).getByRole("button", { name, exact: true });
    await expect(brush("8 px")).toBeVisible();
    await s.capture("single-pixel-default");
    await expect(brush("1 px")).toHaveAttribute("aria-pressed", "true");
    const preview = active(s.page).getByRole("img", { name: "1× preview" });
    await expect(preview).toBeVisible();
    const dimensions = await preview.evaluate((image) => {
      const box = image.getBoundingClientRect();
      const well = image.parentElement;
      if (
        !well ||
        well.clientWidth + 0.5 < box.width ||
        well.clientHeight + 0.5 < box.height
      ) {
        throw new Error("True size clipped an image edge");
      }
      return [
        box.width * window.devicePixelRatio,
        box.height * window.devicePixelRatio,
      ];
    });
    for (const length of dimensions) {
      expect(length).toBeCloseTo(128, 0);
    }
    const canvas = active(s.page).getByRole("img", {
      name: "Eraser draft canvas",
    });
    await expect(canvas).toHaveAttribute("data-interactive", "true");
    await canvas.click();
    await expect(
      active(s.page).getByText("1 stroke", { exact: true })
    ).toBeVisible();
    await s.capture("single-pixel-brush");
    await active(s.page).getByRole("button", { name: "Undo stroke" }).click();
    await expect(
      active(s.page).getByText("1 stroke", { exact: true })
    ).toHaveCount(0);
    expect(readFileSync(file)).toEqual(PNG.sync.write(png));
    s.note(
      "The 128 px image opened with a 4 px brush. A 1 px stroke left the source unchanged. The 1× image measured 128 by 128 device pixels with all edges visible."
    );
  } finally {
    await s.close();
  }
});

function savedCandidate(assets: string, previous: string[]) {
  const candidate = readdirSync(assets).find(
    (entry) => !previous.includes(entry)
  );
  if (candidate === undefined) {
    throw new Error("Missing new Candidate");
  }
  return candidate;
}

async function pngPixels(page: Page, path: string, points: [number, number][]) {
  return await page.evaluate(
    async ({ png, coordinates }) => {
      const bitmap = await createImageBitmap(
        new Blob(
          [Uint8Array.from(atob(png), (byte) => byte.codePointAt(0) ?? 0)],
          {
            type: "image/png",
          }
        )
      );
      const context = new OffscreenCanvas(
        bitmap.width,
        bitmap.height
      ).getContext("2d");
      if (!context) {
        throw new Error("PNG decode canvas unavailable");
      }
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
      return coordinates.map(([x, y]) => [
        ...context.getImageData(x, y, 1, 1).data,
      ]);
    },
    { png: readFileSync(path).toString("base64"), coordinates: points }
  );
}

test("chroma-key removes the sampled background and writes transparent PNG pixels", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    await importPng(s, "Knight cutout", knight, "64");
    const assets = resolve(s.projectFolder, "assets");
    const [sourceId] = readdirSync(assets);
    if (sourceId === undefined) {
      throw new Error("Missing imported Source");
    }
    const source = resolve(assets, sourceId, "source.png");
    const sourceRecord = resolve(assets, sourceId, "source.generation.json");
    const original = readFileSync(sourceRecord);

    await tool(page, "Cutout").click();
    const before = active(page).locator(".editor-pane[data-role='Before']");
    await expect(before.locator(".editor-pane-label")).toContainText("opaque");
    await s.capture("opaque-source");
    await before.locator("canvas").click({ position: { x: 1, y: 1 } });
    await expect(
      active(page).getByRole("textbox", { name: "Background color (hex)" })
    ).toHaveValue("1ED250");
    const after = active(page).locator(
      ".editor-pane[data-role='After'] canvas"
    );
    await expect
      .poll(
        async () =>
          await after.evaluate(
            (canvas: HTMLCanvasElement) =>
              canvas.getContext("2d")?.getImageData(0, 0, 1, 1).data[3]
          )
      )
      .toBe(0);
    expect(readdirSync(assets)).toEqual([sourceId]);
    await s.capture("chroma-key-preview");

    await active(page).getByRole("button", { name: "Apply cutout" }).click();
    await expect(
      active(page).getByRole("status", { name: "Editor status" })
    ).toContainText(/Cutout applied · C-/u);
    await s.capture("cutout-saved");
    const candidate = savedCandidate(assets, [sourceId]);
    const result = resolve(assets, candidate, "result.png");
    expect(
      await pngPixels(page, result, [
        [0, 0],
        [15, 15],
        [30, 6],
      ])
    ).toEqual([
      [0, 0, 0, 0],
      [146, 175, 192, 255],
      [209, 226, 235, 255],
    ]);
    expect(
      readFileSync(resolve(assets, candidate, "pre-threshold.png"))
    ).toEqual(readFileSync(result));
    expect(readFileSync(source)).toEqual(readFileSync(knight));
    expect(readFileSync(sourceRecord)).toEqual(original);
    await tool(page, "Alpha").click();
    await expect(
      active(page).getByRole("region", { name: "After image" })
    ).toContainText(/clean edges.*32×32/u);
    await expect(
      active(page).getByText("Edges are already clean", { exact: true })
    ).toBeVisible();
    await s.capture("alpha-already-clean");
    await tool(page, "Grid").click();
    await expect(
      active(page).getByRole("region", { name: "After image" })
    ).toContainText(/64×64.*not applied/u);
    await s.capture("grid-target-64");
    copyFileSync(result, test.info().outputPath("cutout.png"));
    s.note(
      `Preview wrote no Candidate. assets/${candidate}/result.png decodes with alpha 0 for the background and alpha 255 for the knight and sword tip. Pre-threshold PNG matches, and Source PNG and record are unchanged.`
    );
  } finally {
    await s.close();
  }
});

function inBody(x: number, y: number) {
  return x >= 20 && x < 44 && y >= 16 && y < 52;
}

/** A thick frame around a million background pixels, as image tools draw it. */
function writeLargeFrame(path: string) {
  const side = 1254;
  const image = new PNG({ width: side, height: side });
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      const edge = Math.min(x, y, side - 1 - x, side - 1 - y);
      const art = edge >= 60 && edge < 160;
      const soft = edge === 59 || edge === 160;
      const [r, g, b] = soft ? [188, 163, 143] : [120, 70, 30];
      image.data.set(
        art || soft ? [r, g, b, 255] : [255, 255, 255, 255],
        (y * side + x) * 4
      );
    }
  }
  writeFileSync(path, PNG.sync.write(image));
}

test("a cutout with a very large enclosed area opens again after another edit and from the Library", async () => {
  const s = await launchApp();
  const { page } = s;
  try {
    const path = resolve(s.root, "large-frame.png");
    writeLargeFrame(path);
    await importPng(s, "Large frame", path);
    const result = async () =>
      await editor(page).getAttribute("data-result-id");
    const applied = async (name: string | RegExp) => {
      const before = await result();
      await active(page).getByRole("button", { name }).click();
      await expect.poll(result).not.toBe(before);
    };
    await tool(page, "Cutout").click();
    await applied("Apply cutout");

    // The highlight used to spread one argument per pixel and end the app.
    const leftover = async (name: string) => {
      await expect(
        active(page).getByText("1 enclosed area left").first()
      ).toBeVisible();
      await expect(
        active(page).locator("[data-editor-cutout-overlay]")
      ).toHaveCount(1);
      await s.capture(name);
    };
    await tool(page, "Alpha").click();
    await applied(/^Apply/u);
    await tool(page, "Cutout").click();
    await leftover("large-area-after-alpha");
    await activate(page.getByRole("button", { name: "Library", exact: true }));
    await activate(page.getByRole("button", { name: "Open in Editor" }));
    await expect(editor(page)).toBeVisible();
    await tool(page, "Cutout").click();
    await leftover("large-area-from-library");
  } finally {
    await s.close();
  }
});

test("cutout highlights three stray pixels and removes them with consent", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    const stray = [
      [5, 6],
      [57, 9],
      [8, 58],
    ] as const;
    const sprite = new PNG({ width: 64, height: 64 });
    for (let y = 0; y < 64; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        const isStray = stray.some(([sx, sy]) => x === sx && y === sy);
        const outside = isStray ? [200, 40, 60, 255] : [10, 200, 40, 255];
        const pixel = inBody(x, y) ? [80, 90, 100, 255] : outside;
        sprite.data.set(pixel, (y * 64 + x) * 4);
      }
    }
    const external = resolve(s.root, "stray.png");
    writeFileSync(external, PNG.sync.write(sprite));
    await importPng(s, "Stray pixel cutout", external, "64");
    const assets = resolve(s.projectFolder, "assets");
    const previous = readdirSync(assets);
    await tool(page, "Cutout").click();
    const cutout = active(page);
    const apply = cutout.getByRole("button", { name: "Apply cutout" });
    const remove = cutout.getByRole("button", {
      name: "Remove these 3 pieces",
    });
    const after = cutout.getByRole("img", { name: "Cutout preview" });
    const sample = cutout.getByRole("textbox", {
      name: "Background color (hex)",
    });
    await sample.fill("000000");
    await expect(cutout.getByRole("alert")).toContainText(
      "#000000 does not match the image edge"
    );
    await expect(
      cutout.getByRole("button", { name: "Use #0AC828" })
    ).toBeEnabled();
    await expect(apply).toBeDisabled();
    await tool(page, "Eraser").click();
    await expect(
      active(page).getByRole("img", { name: "Eraser draft canvas" })
    ).toBeVisible();
    await tool(page, "Cutout").click();
    await cutout.getByRole("button", { name: "Reset" }).click();

    await expect(
      cutout.getByRole("status", { name: "Editor status" })
    ).toContainText("Separate pieces found");
    await expect(cutout.getByRole("alert")).toContainText(
      "3 separate pieces highlighted in After"
    );
    await expect(apply).toBeDisabled();
    await expect(remove).toBeEnabled();
    await expect(after).toHaveAttribute("data-editor-cutout-overlay", "true");
    await expect(after).toHaveCSS("cursor", "default");
    await expect
      .poll(
        async () =>
          await after.evaluate((canvas: HTMLCanvasElement, points) => {
            const ctx = canvas.getContext("2d");
            const cell = canvas.width / 64;
            return points.every(([x, y]) => {
              const patch = ctx?.getImageData(
                x * cell,
                y * cell,
                Math.ceil(cell),
                Math.ceil(cell)
              ).data;
              return (
                patch?.some(
                  (channel, index) => index % 4 === 1 && channel > 40
                ) === true
              );
            });
          }, stray)
      )
      .toBe(true);
    expect(readdirSync(assets)).toEqual(previous);
    await s.capture("separate-pieces-highlighted");

    await remove.click();
    await expect(
      cutout.getByText("The separate pieces will be removed too.")
    ).toBeVisible();
    await expect(apply).toBeEnabled();
    await expect(after).not.toHaveAttribute(
      "data-editor-cutout-overlay",
      "true"
    );
    expect(readdirSync(assets)).toEqual(previous);
    await s.capture("piece-removal-preview");
    await cutout.getByRole("button", { name: "Reset" }).click();
    await expect(remove).toBeEnabled();
    await expect(apply).toBeDisabled();
    await remove.click();
    await expect(apply).toBeEnabled();

    await apply.click();
    await expect(
      cutout.getByRole("status", { name: "Editor status" })
    ).toContainText("Cutout applied");
    const result = resolve(
      assets,
      savedCandidate(assets, previous),
      "result.png"
    );
    const saved = PNG.sync.read(readFileSync(result));
    expect([saved.width, saved.height]).toEqual([64, 64]);
    const expected = Buffer.from(sprite.data);
    for (let y = 0; y < 64; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        if (!inBody(x, y)) {
          expected[(y * 64 + x) * 4 + 3] = 0;
        }
      }
    }
    expect(saved.data.equals(expected)).toBe(true);
    await s.capture("stray-cutout-saved");
    copyFileSync(result, test.info().outputPath("stray-cutout.png"));
    s.note(
      "Both previews wrote no Candidate. The saved PNG has alpha 0 at every background and stray pixel, with the sprite body RGBA intact."
    );
  } finally {
    await s.close();
  }
});

test("eraser undo restores the draft and saving makes a Candidate without changing the approved Revision", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    const external = resolve(s.root, "red-potion.png");
    writeFileSync(external, potion);
    await importPng(s, "Potion cleanup", external);
    const workspace = editor(page);
    await activate(workspace.getByRole("button", { name: /^Keep C-/u }));
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill("Red potion");
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await s.capture("original-approved");
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    await expect(approval).toBeHidden();

    const assets = resolve(s.projectFolder, "assets");
    const previous = readdirSync(assets);
    const revision = previous.find((entry) => entry.startsWith("revision-"));
    const source = previous.find((entry) => !entry.startsWith("revision-"));
    if (revision === undefined || source === undefined) {
      throw new Error("Missing approved Revision or imported Source");
    }
    const approvedPng = resolve(assets, revision, "result.png");
    const approvedRecord = resolve(assets, revision, "result.generation.json");
    const previousRecord = readFileSync(approvedRecord);

    await workspace
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    await page.getByRole("button", { name: "Edit locally" }).click();
    await tool(page, "Eraser").click();
    const canvas = active(page).getByRole("img", {
      name: "Eraser draft canvas",
    });
    await expect(canvas).toHaveAttribute("data-interactive", "true");
    const firstPixel = async () =>
      await canvas.evaluate((element: HTMLCanvasElement) => [
        ...(element
          .getContext("2d")
          ?.getImageData(
            Math.floor(element.width / 6),
            Math.floor(element.height / 4),
            1,
            1
          ).data ?? []),
      ]);
    await expect
      .poll(async () => {
        const pixel = await firstPixel();
        return pixel[3];
      })
      .toBe(255);
    const originalPixel = await firstPixel();
    await active(page).getByRole("button", { name: "1 px" }).click();
    const box = await canvas.boundingBox();
    if (box === null) {
      throw new Error("Missing eraser canvas");
    }
    const erase = async () => {
      await page.mouse.click(box.x + box.width / 6, box.y + box.height / 4);
      await expect(
        active(page).getByText("1 stroke", { exact: true })
      ).toBeVisible();
      await expect.poll(firstPixel).toEqual([0, 0, 0, 0]);
    };
    await erase();
    await s.capture("edge-pixel-erased");
    const leave = page.getByRole("alertdialog", {
      name: /^(?:Leave without saving|Save before switching tools)\?$/u,
    });
    const search = page.getByRole("textbox", { name: "Search assets" });
    await search.fill("potion");
    await search.press("Enter");
    await leave.getByRole("button", { name: "Keep editing" }).click();
    await expect.poll(firstPixel).toEqual([0, 0, 0, 0]);
    await search.fill("");
    await s.app.evaluate(({ app }) => {
      app.quit();
    });
    const quit = page.getByRole("alertdialog", { name: "Quit GameArtCraft?" });
    await expect(quit).toContainText("unsaved editor changes");
    await quit.getByRole("button", { name: "Keep working" }).click();
    await expect.poll(firstPixel).toEqual([0, 0, 0, 0]);
    await workspace
      .getByRole("toolbar", { name: "Editor tools" })
      .getByRole("button", { name: "Scale", exact: true })
      .click();
    await leave.getByRole("button", { name: "Keep editing" }).click();
    await expect.poll(firstPixel).toEqual([0, 0, 0, 0]);
    await active(page).getByRole("button", { name: "Undo stroke" }).click();
    await expect(
      active(page).getByText("0 strokes", { exact: true })
    ).toBeVisible();
    await expect.poll(firstPixel).toEqual(originalPixel);
    expect(readdirSync(assets)).toEqual(previous);
    await s.capture("undo-restored-pixel");

    await erase();
    await workspace
      .getByRole("button", { name: "Save as new Candidate" })
      .click();
    await expect(active(page).getByLabel("Lineage")).toContainText(
      "1 stroke erased · saved"
    );
    const candidate = savedCandidate(assets, previous);
    await expect(workspace).toHaveAttribute("data-result-id", candidate);
    await s.capture("cleanup-candidate-saved");

    const result = resolve(assets, candidate, "result.png");
    expect(await pngPixels(page, result, [[0, 0]])).toEqual([[0, 0, 0, 0]]);
    expect(
      JSON.parse(
        readFileSync(
          resolve(assets, candidate, "result.generation.json"),
          "utf-8"
        )
      )
    ).toMatchObject({
      generation: null,
      lineage: [revision.slice("revision-".length)],
      local: { operation: "manualCleanup" },
    });
    expect(readFileSync(approvedPng)).toEqual(potion);
    expect(readFileSync(approvedRecord)).toEqual(previousRecord);
    expect(readFileSync(resolve(assets, source, "source.png"))).toEqual(potion);
    expect(
      readdirSync(assets).filter((entry) => entry.startsWith("revision-"))
    ).toEqual([revision]);
    copyFileSync(result, test.info().outputPath("cleanup.png"));
    s.note(
      `Undo restored the opaque pixel without writing a Candidate. assets/${candidate}/result.png contains the erased pixel, and the manualCleanup record links to the original Revision. Source and sole approved Revision remain byte-identical.`
    );
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Your next asset starts here" })
    ).toBeVisible();
    await s.capture("jobs-empty");
  } finally {
    await s.close();
  }
});
