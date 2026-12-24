import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { crc32, deflateSync } from "node:zlib";

import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { PNG } from "pngjs";

import {
  activate,
  launchApp,
} from "../../../.claude/skills/verify-gameartcraft/harness";
import { test } from "./close-app";

// 3×2 RGBA: mid greys that a colour transform visibly moves, one almost
// transparent colour, and an opaque pixel at the far end of the wide axis.
const stored = [
  [188, 188, 188, 255],
  [128, 128, 128, 255],
  [64, 128, 192, 255],
  [13, 127, 221, 3],
  [200, 100, 50, 255],
  [30, 60, 90, 255],
];

function chunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(metadata: Buffer) {
  const header = Buffer.from([0, 0, 0, 3, 0, 0, 0, 2, 8, 6, 0, 0, 0]);
  const rows = Buffer.from([
    0,
    ...stored.slice(0, 3).flat(),
    0,
    ...stored.slice(3).flat(),
  ]);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    metadata,
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const gamma = Buffer.alloc(4);
gamma.writeUInt32BE(100_000);
// TIFF header and one IFD entry: orientation (0x0112) = 6, rotate 90° CW.
const orientation = Buffer.from(
  "4d4d002a00000008000101120003000000010006000000000000",
  "hex"
);

const editor = (page: Page) =>
  page.getByRole("region", { name: "Image editor" });
const active = (page: Page) => page.locator(".editor-tool-mount:not([hidden])");

/** Centre of each image pixel as the user sees it on the stage. */
const shown = async (canvas: Locator) =>
  await canvas.evaluate((element: HTMLCanvasElement) => {
    const { width, height } = element;
    const data = element
      .getContext("2d")
      ?.getImageData(0, 0, width, height).data;
    return Array.from({ length: 6 }, (_, i) => {
      const x = Math.floor((((i % 3) + 0.5) * width) / 3);
      const y = Math.floor(((Math.floor(i / 3) + 0.5) * height) / 2);
      const at = (y * width + x) * 4;
      return [...(data?.subarray(at, at + 4) ?? [])];
    });
  });

const opaque = (pixels: number[][]) =>
  pixels.filter((_, index) => stored[index]?.[3] === 255);

const cases = [
  { name: "gAMA", metadata: chunk("gAMA", gamma) },
  // Display P3 primaries with the sRGB transfer function.
  { name: "cICP", metadata: chunk("cICP", Buffer.from([12, 13, 0, 1])) },
  { name: "eXIf orientation 6", metadata: chunk("eXIf", orientation) },
];

for (const { name, metadata } of cases) {
  test(`a PNG with ${name} looks the same before and after an edit`, async () => {
    const { page, root, projectFolder, pickPath, close } = await launchApp();
    const bytes = png(metadata);
    try {
      const external = resolve(root, "tagged.png");
      writeFileSync(external, bytes);
      await page
        .getByRole("button", { name: "Create project", exact: true })
        .click();
      await page.getByRole("textbox", { name: "Project name" }).fill("Tagged");
      await pickPath(projectFolder);
      await page.getByRole("button", { name: "Choose folder" }).press("Enter");
      await page.getByRole("button", { name: "Create Project" }).click();
      await pickPath(external);
      await activate(page.getByRole("button", { name: "Import PNG" }).first());
      await activate(page.getByRole("button", { name: "Import and edit" }));
      await expect(editor(page)).toBeVisible();
      await editor(page)
        .getByRole("toolbar", { name: "Editor tools" })
        .getByRole("button", { name: "Eraser", exact: true })
        .click();
      const canvas = active(page).getByRole("img", {
        name: "Eraser draft canvas",
      });
      await expect(canvas).toHaveAttribute("data-interactive", "true");
      const at = async (x: number, y: number) => {
        const rect = await canvas.boundingBox();
        if (rect === null) {
          throw new Error("Eraser canvas hidden");
        }
        return [
          rect.x + ((x + 0.5) * rect.width) / 3,
          rect.y + ((y + 0.5) * rect.height) / 2,
        ] as const;
      };

      // The stage shows the stored samples.
      await expect
        .poll(async () => opaque(await shown(canvas)))
        .toEqual(opaque(stored));

      // The pointer reports the stored colour, also when almost transparent.
      const probe = active(page).locator(".editor-probe");
      await page.mouse.move(...(await at(0, 1)));
      await expect(probe).toContainText("x 0 · y 1");
      await expect(probe).toContainText("#0D7FDD · α 3");

      // Erasing (2, 0) clears exactly that pixel and moves no other colour.
      await active(page)
        .locator(".editor-inspector")
        .getByRole("button", { name: "1 px" })
        .click();
      await page.mouse.move(...(await at(2, 0)));
      await expect(probe).toContainText("#4080C0 · α 255");
      await page.mouse.down();
      await page.mouse.up();
      const erased = stored.map((pixel, index) =>
        index === 2 ? [0, 0, 0, 0] : pixel
      );
      await expect
        .poll(async () => opaque(await shown(canvas)))
        .toEqual(opaque(erased));

      const assets = resolve(projectFolder, "assets");
      const before = readdirSync(assets);
      await editor(page)
        .getByRole("button", { name: "Save as new Candidate" })
        .click();
      await expect(active(page).locator(".editor-lineage")).toContainText(
        "1 stroke erased · saved"
      );
      await expect
        .poll(async () => opaque(await shown(canvas)))
        .toEqual(opaque(erased));
      const [source] = before;
      const saved = readdirSync(assets).find((dir) => !before.includes(dir));
      if (source === undefined || saved === undefined) {
        throw new Error("Missing Source or saved cleanup");
      }
      expect(readFileSync(resolve(assets, source, "source.png"))).toEqual(
        bytes
      );
      const result = PNG.sync.read(
        readFileSync(resolve(assets, saved, "result.png"))
      );
      expect([result.width, result.height]).toEqual([3, 2]);
      // Only alpha is cleared; hidden RGB stays.
      expect([...result.data]).toEqual(
        stored.flatMap((pixel, index) =>
          index === 2 ? [...pixel.slice(0, 3), 0] : pixel
        )
      );
    } finally {
      await close();
    }
  });
}
