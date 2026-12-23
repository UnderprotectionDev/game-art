import { readFile } from "node:fs/promises";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("change the prompt on the cartridges, pick a candidate and inspect its real pixels", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const next = page.getByRole("button", { name: "Next sample prompt" });
  await next.click();
  await expect(page.locator(".command")).toContainText("lantern");
  await next.click();
  await expect(page.locator(".command")).toContainText("potion");
  await page.getByRole("button", { name: "Previous sample prompt" }).click();
  await expect(page.locator(".command")).toContainText("lantern");
  const choices = page
    .getByRole("group", { name: "Choose a candidate" })
    .getByRole("radio");
  await choices.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(choices.nth(1)).toBeChecked();
  await page.getByRole("link", { name: "Inspect Lantern 02" }).click();
  const img = page.locator(".studio-viewport img");
  await expect(img).toHaveAttribute("src", "/art/lights/02.png");
  await expect(img).toHaveAttribute("width", "256");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(img).toHaveAttribute("width", "512");
});

test("recolour, clean alpha and save a PNG", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "ruby potion 01" }).click();
  await expect(
    page.getByRole("button", { name: "ruby potion 01" })
  ).toHaveAttribute("aria-pressed", "true");
  await page.locator("#colour .specimen").scrollIntoViewIfNeeded();
  const palette = page.getByRole("group", { name: "Potion colour" });
  const amethyst = page.getByRole("radio", { name: "Amethyst" });
  await palette.locator("label", { has: amethyst }).click();
  await expect(amethyst).toBeChecked();
  await palette.getByRole("radio", { name: "Sapphire" }).focus();
  await page.keyboard.press("Space");
  await expect(page.locator(".bottles img").first()).toHaveAttribute(
    "src",
    "/art/potions/01-blue.png"
  );
  await page.getByRole("button", { name: "Pixel art", exact: true }).click();
  await page.getByRole("button", { name: "Alpha", exact: true }).click();
  const slider = page.getByRole("slider", { name: "Alpha threshold" });
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("73");
  await page
    .getByLabel("Open sample in editor")
    .selectOption({ label: "Crystal" });
  await page.getByRole("button", { name: "Scale", exact: true }).click();
  await page.getByRole("radio", { name: "64 × 64" }).check();
  const saved = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download sample PNG" }).click();
  const download = await saved;
  expect(download.suggestedFilename()).toBe("Crystal-64.png");
  await expect(page.locator("#export img")).toHaveJSProperty(
    "naturalWidth",
    64
  );
});

test("the potion palette opens when a busy page batches observer records", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const Native = window.IntersectionObserver;
    window.IntersectionObserver = class extends Native {
      constructor(
        notify: IntersectionObserverCallback,
        options?: IntersectionObserverInit
      ) {
        let batch: IntersectionObserverEntry[] = [];
        super((entries, observer) => {
          if (batch.length === 0) {
            setTimeout(() => {
              const records = batch;
              batch = [];
              notify(records, observer);
            }, 1000);
          }
          batch.push(...entries);
        }, options);
      }
    };
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.locator("#colour .specimen").scrollIntoViewIfNeeded();
  await expect(
    page.getByRole("group", { name: "Potion colour" })
  ).toBeVisible();
});

test("stop all motion, navigate the mobile page and reach downloads", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Pause motion" }).click();
  await expect(
    page.getByRole("button", { name: "Replay candidates" })
  ).toBeDisabled();
  await expect(page.locator(".pointer-trail")).toHaveCount(0);
  await expect(page.locator(".pin-spacer")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390
  );
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations).toEqual([]);
  await page.getByRole("link", { name: "Download for macOS" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Download for macOS" })
  ).toBeVisible();
});

test("replay the four generated sprites and open a sample from the scene menu", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Replay candidates" }).click();
  await expect(
    page.locator(".candidates figure[aria-busy=true]").first()
  ).toBeAttached();
  await expect(page.locator(".candidates figure[aria-busy=false]")).toHaveCount(
    4
  );
  await page.locator("#library").scrollIntoViewIfNeeded();
  await expect(page.locator(".drag-board, .sprite-archive")).toHaveCount(0);
  await page
    .getByLabel("Open sample in editor")
    .selectOption({ label: "Taxi" });
  await expect(page.locator("#export img")).toHaveAttribute(
    "src",
    "/art/transit/2.png"
  );
  await expect(page.locator(".studio-viewport img")).toBeInViewport();
});

test("skip and replay the logo intro, then restart the footer blocks", async ({
  page,
}) => {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(60_000);
  const cartridge = "**/art/emberwood/4-large.png";
  const loading = Promise.withResolvers<undefined>();
  await page.route(cartridge, async (route) => {
    await loading.promise;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const skip = page.getByRole("button", { name: "Skip", exact: true });
  const progress = page.getByRole("progressbar", { name: "Loading" });
  try {
    // Advance through hydration, then keep the intro's fallback timer paused.
    await expect
      .poll(async () => {
        await page.clock.runFor(100);
        return await progress.isVisible();
      })
      .toBe(true);
    await skip.click();
    await expect(skip).toHaveCount(0);
  } finally {
    loading.resolve(undefined);
    await page.clock.resume();
  }
  await page
    .getByRole("button", { name: "Replay startup", exact: true })
    .click();
  await expect(skip).toBeVisible();
  await expect(page.locator(".boot-cart")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(skip).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".boot-screen")).toHaveCount(0);
  await page.getByRole("button", { name: "Replay intro" }).click();
  await expect(skip).toBeVisible();
  await expect(page.locator(".boot-screen")).toHaveAttribute(
    "data-phase",
    "insert"
  );
  await expect(skip).toHaveCount(0);
  await page.evaluate(() => {
    window.scrollTo(0, document.body.scrollHeight);
  });
  const board = page.locator(".blocks canvas");
  await expect(board).toBeVisible();
  await page.getByRole("button", { name: "Drop blocks again" }).click();
  await expect(board).toBeVisible();
  await expect(page.locator("#download .blocks canvas")).toHaveCount(1);
});

test("edit a pixel, compare, undo and finish only the missing lantern", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Pixel art", exact: true }).click();
  const preview = page.locator(".studio-viewport img");
  await expect(preview).toHaveAttribute("width", "256");
  await page.getByRole("button", { name: "Eraser", exact: true }).click();
  const brush = page.locator(".brush");
  const alpha = async () =>
    await preview.evaluate(async (image: HTMLImageElement) => {
      await image.decode();
      const context = document.createElement("canvas").getContext("2d");
      context?.drawImage(image, 0, 0);
      return context?.getImageData(16, 16, 1, 1).data[3];
    });
  const start = await alpha();
  expect(start).toBeGreaterThan(0);
  await brush.click({ position: { x: 132, y: 132 } });
  await expect.poll(alpha).toBe(0);
  const download = page.getByRole("link", { name: "Download sample PNG" });
  await expect(download).toHaveAttribute(
    "href",
    (await preview.getAttribute("src")) ?? "missing"
  );
  await page.getByRole("button", { name: "Before", exact: true }).click();
  await expect.poll(alpha).toBe(start);
  await page.getByRole("button", { name: "After", exact: true }).click();
  await expect.poll(alpha).toBe(0);
  await page.getByRole("button", { name: "Undo eraser stroke" }).click();
  await expect.poll(alpha).toBe(start);
  await page
    .getByRole("button", { name: "Background jobs", exact: true })
    .click();
  const missing = page.locator('.lantern[data-state="failed"]');
  await expect(missing).toHaveCount(1);
  await expect(missing).toContainText("Amethyst");
  await page.getByRole("button", { name: "Retry slot 03" }).click();
  await expect(page.locator('.lantern[data-state="done"]')).toHaveCount(4);
  await expect(page.locator(".batch-summary output")).toHaveText("4 / 4 ready");
  await expect(page.locator(".lantern figure")).toHaveCount(4);
  await page
    .locator("#jobs")
    .getByRole("button", { name: "Replay example" })
    .click();
  await expect(missing).toContainText("Amethyst");
});

test("split compares the remapped sprite without changing the export", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Pixel art", exact: true }).click();
  await page.getByRole("button", { name: "Palette", exact: true }).click();
  await page.getByRole("button", { name: "Jade palette" }).click();
  const image = page.locator(".studio-viewport img");
  const download = page.getByRole("link", { name: "Download sample PNG" });
  await expect(download).toHaveAttribute("href", /^data:image\/png/u);
  const jade = (await download.getAttribute("href")) ?? "missing";
  await page.getByRole("button", { name: "Split", exact: true }).click();
  const divider = page.getByRole("slider", {
    name: "Original and edited split",
  });
  await divider.press("End");
  await expect(image).not.toHaveAttribute("src", jade);
  await expect(download).toHaveAttribute("href", jade);
  await divider.press("Home");
  await expect(image).toHaveAttribute("src", jade);
  await page.getByRole("button", { name: "Eraser", exact: true }).click();
  await page.getByRole("button", { name: "4 px", exact: true }).click();
  await expect(divider).toHaveCount(0);
  await expect(page.locator(".brush span")).toHaveCSS("width", "32px");
});

test("the final download section uncovers one stationary footer without hiding links at the end", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  const footer = page.locator(".footer-reveal");
  const board = footer.locator(".blocks canvas");
  const top = async () =>
    await footer.evaluate((node) => node.getBoundingClientRect().top);
  async function verifyReveal(width: number) {
    await page.setViewportSize({ width, height: 900 });
    await expect(footer).toHaveCSS("position", "sticky");
    await page.evaluate(() => {
      window.scrollTo(
        0,
        document.documentElement.scrollHeight - innerHeight - 140
      );
    });
    await expect(board).toBeInViewport();
    const before = await top();
    const lab = page.locator(".sendoff");
    expect(
      await lab.evaluate((node) => node.getBoundingClientRect().bottom)
    ).toBeGreaterThan(before + 130);
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    expect(Math.abs((await top()) - before)).toBeLessThan(1);
    expect(
      await lab.evaluate((node) => node.getBoundingClientRect().bottom)
    ).toBeLessThanOrEqual(before + 1);
    await footer
      .getByRole("link", { name: "Try editor" })
      .click({ trial: true });
    await expect(board).toHaveCount(1);
    await expect(footer.locator(".footer-brand canvas")).toHaveCount(1);
    expect(
      await footer.evaluate(
        (node) =>
          (node.querySelector(".end-title")?.getBoundingClientRect().bottom ??
            1) <=
          (node.querySelector(".blocks canvas")?.getBoundingClientRect().top ??
            0)
      )
    ).toBeTruthy();
  }
  await verifyReveal(1440);
  await verifyReveal(390);
  await page.setViewportSize({ width: 390, height: 460 });
  await expect(footer).toHaveCSS("position", "relative");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(footer).toHaveCSS("position", "relative");
});

test("HD dock changes real pixels, supports comparison and exports a resized PNG", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const canvas = page.locator(".hd-sheet canvas");
  await page.locator("#zoom").scrollIntoViewIfNeeded();
  await canvas.scrollIntoViewIfNeeded();
  await expect(page.locator(".hd-stage")).toHaveAttribute(
    "data-paper",
    "Sunset"
  );
  await page.getByRole("button", { name: "Grid preview", exact: true }).click();
  await expect(page.locator(".hd-stage")).toHaveAttribute("data-paper", "Grid");
  const alpha = async () =>
    await canvas.evaluate(
      (el: HTMLCanvasElement) =>
        el.getContext("2d")?.getImageData(el.width / 2, el.height / 2, 1, 1)
          .data[3]
    );
  await expect.poll(alpha).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Eraser", exact: true }).click();
  await canvas.evaluate((e) => {
    e.scrollIntoView({ block: "center" });
  });
  await canvas.click();
  await expect.poll(alpha).toBe(0);
  await page.getByRole("button", { name: "Edit Lens", exact: true }).click();
  await expect(canvas).toHaveJSProperty("width", 626);
  await page.getByRole("button", { name: "Edit Koi", exact: true }).click();
  await expect(canvas).toHaveJSProperty("width", 1254);
  await expect.poll(alpha).toBe(0);
  await page.getByRole("button", { name: "Undo HD edit" }).click();
  await expect.poll(alpha).toBeGreaterThan(0);
  await page.getByRole("button", { name: "HD size", exact: true }).click();
  await page.getByRole("button", { name: "512 × 512" }).click();
  await expect(canvas).toHaveJSProperty("width", 512);
  await page.getByRole("button", { name: "Split", exact: true }).click();
  await page.getByLabel("HD comparison").press("ArrowRight");
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export PNG", exact: true }).click();
  const file = await saved;
  expect(file.suggestedFilename()).toBe("Koi-512.png");
});

test("a local prompt carries the chosen monitor sprite through to the editor", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const input = page
    .locator(".lcd")
    .getByRole("textbox", { name: "Asset prompt" });
  await page.getByRole("button", { name: "Next monitor sample" }).click();
  await expect(input).toHaveValue("A glowing lantern");
  await page.getByRole("button", { name: "Previous monitor sample" }).click();
  await input.fill("a castle");
  await input.press("Enter");
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(
    page.getByRole("link", { name: "Pick Fox Lance" })
  ).toBeVisible();
  await input.fill("A lantern with a violet flame");
  await page.getByRole("button", { name: "Generate on monitor" }).click();
  await expect(input).toHaveValue("A lantern with a violet flame");
  await page.getByRole("link", { name: "Pick Lantern 03" }).click();
  await expect(page.getByRole("radio", { name: "Lantern 03" })).toBeChecked();
  await page.getByRole("link", { name: "Inspect Lantern 03" }).click();
  await expect(page.locator(".studio-viewport img")).toHaveAttribute(
    "src",
    "/art/lights/03.png"
  );
});

test("match a detail, change sample families and keep the selected sprite", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const prompt = page.getByLabel("Asset prompt");
  await prompt.fill("A violet lantern");
  await prompt.press("Enter");
  await expect(page.getByRole("radio", { name: "Lantern 03" })).toBeChecked();
  await prompt.fill("A blue winged potion");
  await prompt.press("Enter");
  await expect(page.locator(".chosen img")).toHaveAttribute(
    "src",
    "/art/potions/04-blue.png"
  );
  await page
    .locator(".lcd")
    .getByLabel("Sample prompts")
    .selectOption({ label: "Relics" });
  await expect(page.getByRole("radio", { name: "Spellbook" })).toBeChecked();
  await page.getByRole("link", { name: "Inspect Spellbook" }).click();
  await expect(page.locator(".studio-viewport img")).toHaveAttribute(
    "src",
    "/art/items/07.png"
  );
  await page
    .locator(".lcd")
    .getByLabel("Sample prompts")
    .selectOption({ label: "Loot" });
  await expect(page.getByRole("radio", { name: "Crystal" })).toBeChecked();
});

test("fit a PNG, recolour a region, restore a revision and export at 4x", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Import PNG", exact: true }).click();
  await expect(page.getByRole("button", { name: "Upload an image" })).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)"
  );
  await page
    .locator('.drop-file input[type="file"]')
    .setInputFiles("public/art/items/07.png");
  await expect(page.locator("#export h3")).toHaveText("07.png");
  const result = page.locator(".output-file img");
  await expect(result).toHaveAttribute("src", /^data:image/u);
  const initial = await result.getAttribute("src");
  await page.getByRole("button", { name: "Grid", exact: true }).click();
  await page.getByLabel("Offset X").press("ArrowRight");
  await expect(result).not.toHaveAttribute("src", initial ?? "");
  await page.getByRole("button", { name: "Variant", exact: true }).click();
  await page.getByLabel("Target color").fill("#ff7711");
  await page.getByLabel("Apply to").selectOption("Rectangle");
  await page.getByRole("button", { name: "Material", exact: true }).click();
  await page.getByRole("button", { name: "Scale", exact: true }).click();
  await page.getByRole("radio", { name: "128 × 128" }).check();
  await page.getByRole("button", { name: "Save revision" }).click();
  const revision = await result.getAttribute("src");
  await page.getByRole("button", { name: "Cutout", exact: true }).click();
  await page.getByRole("button", { name: "Remove sampled colour" }).click();
  await expect(result).not.toHaveAttribute("src", revision ?? "");
  await page.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(result).toHaveAttribute("src", revision ?? "");
  await expect(result).toHaveJSProperty("naturalWidth", 128);
  await page.getByRole("button", { name: "Back to sample" }).click();
  await expect(result).toHaveAttribute("src", "/art/emberwood/1.png");
});

test("night follows the cartridge into the world and returns to daylight", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Night", exact: true })
    .first()
    .click();
  await page.getByRole("link", { name: "Pick Fox Guard" }).click();
  const world = page.locator(".emberwood");
  const toggle = world.getByRole("button", { name: "Night", exact: true });
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await world.getByRole("button", { name: "Day", exact: true }).click();
  await expect(page.locator(".landing")).toHaveAttribute("data-night", "false");
  await expect(
    world.getByRole("button", { name: "Fox Guard", exact: true })
  ).toHaveAttribute("aria-pressed", "true");
  const study = world.locator(".pixel-study");
  await study.scrollIntoViewIfNeeded();
  await expect(study).toBeEnabled();
  await expect(study).toContainText("64 × 64 PX");
  await expect(study.locator("img")).toHaveJSProperty("naturalWidth", 256);
  const pixels = async () =>
    await study
      .locator("canvas")
      .evaluate((node: HTMLCanvasElement) => node.toDataURL());
  const original = await pixels();
  await study.click();
  await expect.poll(pixels).not.toBe(original);
  await study.click();
  await expect.poll(pixels).toBe(original);
  await expect(page.locator("#hd")).toHaveCount(0);
});

test("every collection contains distinct editable sprites", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page.locator(".pointer-trail canvas")).toHaveCount(1);
  await page.getByRole("button", { name: "AI Edit", exact: true }).click();
  await expect(page.locator(".ship-caption")).toContainText("AI Edit");
  async function trySample(prompt: string, choice: string) {
    const input = page.getByLabel("Asset prompt");
    await input.fill(prompt);
    await input.press("Enter");
    await expect(
      page.getByRole("radio", { name: choice, exact: true })
    ).toBeChecked();
  }
  await trySample("red cottage", "Red cottage");
  await trySample("chocolate cake", "Chocolate cake");
  await trySample("space shuttle", "Shuttle");
  const menu = page.getByLabel("Open sample in editor");
  const paths = await menu
    .locator("optgroup option")
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("value")));
  expect(new Set(paths).size).toBe(196);
  await menu.selectOption({ label: "Blue cottage" });
  await expect(page.locator("#export img")).toHaveAttribute(
    "src",
    "/art/grove/3.png"
  );
});

test("scrub the art reel and reset on a new set", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  const reel = page.locator("#generate");
  const slider = reel.getByRole("slider");
  await slider.press("End");
  await expect(reel.locator(".reel-object img")).toHaveAttribute(
    "src",
    "/art/showcase/turn-7.webp"
  );
  await reel.getByRole("button", { name: "AI Edit" }).click();
  await expect(slider).toHaveCount(0);
  await reel.getByRole("button", { name: "Play slideshow" }).click();
  await expect(
    reel.getByRole("button", { name: /original|edited/iu })
  ).toHaveCount(0);
  const input = reel.locator(".ship-source img");
  await expect(input).toHaveAttribute("src", "/art/showcase/fleet-pixel-0.png");
  await expect(reel.locator(".ship-prompt")).toContainText("koi balloon");
  const options = reel.locator(".ship-copy button");
  await expect(options).toHaveCount(2);
  expect(await input.evaluate((el) => el.clientWidth)).toBeGreaterThanOrEqual(
    135
  );
  expect(
    await options.first().evaluate((el) => el.clientWidth)
  ).toBeLessThanOrEqual(68);
  const ship = reel.locator(".ship-window > img");
  await reel.getByRole("button", { name: "Next edit" }).click();
  await expect(ship).toHaveAttribute("src", "/art/showcase/fleet-pixel-2.png");
  await expect(ship).toHaveCSS("image-rendering", "pixelated");
  await reel.getByRole("button", { name: "HD Art" }).click();
  await expect(ship).toHaveAttribute("src", "/art/showcase/fleet-2.webp");
  await expect(input).toHaveAttribute("src", "/art/showcase/fleet-0.webp");
  await expect(reel.locator(".ship-caption")).toContainText("Sunken ruins");
  await expect(reel.locator(".ship-prompt")).toContainText("salvage claw");
  await reel.getByRole("button", { name: "Pixel Art" }).click();
  await expect(ship).toHaveAttribute("src", "/art/showcase/fleet-pixel-2.png");
  await expect(reel.locator("a[download]")).toHaveCount(0);
  await reel.getByRole("button", { name: "HD Art" }).click();
  await reel.getByRole("button", { name: "Next edit" }).press("Enter");
  await expect(reel.locator(".ship-prompt")).toContainText("raven wings");
  await expect(ship).toHaveAttribute("src", "/art/showcase/fleet-3.webp");
  await expect(
    page.locator(".souvenirs,.studio-step,.variations,.methods")
  ).toHaveCount(0);
});

test("the four monitor results travel to the cartridges and return on reverse scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1350, height: 875 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  const copies = page.locator(".transfer img:visible");
  await page.evaluate(() => {
    window.scrollTo({ top: 310, behavior: "instant" });
  });
  await expect(copies).toHaveCount(4);
  await page.locator(".candidates").evaluate((node) => {
    node.scrollIntoView({ block: "center", behavior: "instant" });
  });
  await expect(copies).toHaveCount(0);
  await expect(page.locator(".cartridge figure").first()).toHaveCSS(
    "opacity",
    "1"
  );
  await page.evaluate(() => {
    window.scrollTo({ top: 310, behavior: "instant" });
  });
  await expect(copies).toHaveCount(4);
  await page.evaluate(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  await expect(copies).toHaveCount(0);
  await expect(page.locator(".roll figure").first()).toHaveCSS("opacity", "1");
});

test("hero objects open the corresponding examples", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const prompt = page.getByRole("textbox", { name: "Asset prompt" });
  const draft = await prompt.inputValue();
  await page.locator(".exhibit-bot").hover();
  await expect(page.locator(".exhibit-screen img")).toHaveCount(4);
  await prompt.hover();
  await expect(page.locator(".exhibit-screen")).toHaveCount(0);
  await expect(prompt).toHaveValue(draft);
  async function visitExample(name: string, mode: string) {
    await page.locator(".exhibits").getByRole("link", { name }).click();
    await expect(
      page.locator(".reel-head button[aria-pressed=true]")
    ).toContainText(mode);
  }
  await visitExample("8 Views", "8 Views");
  await visitExample("AI Edit", "AI Edit");
  await visitExample("Background jobs", "Background jobs");
  await visitExample("PNG Reference", "PNG Reference");
  const reel = page.locator(".reel");
  const source = reel.locator(".reference-brief img");
  const result = reel.locator(".class-result img");
  await expect(result).toHaveAttribute("src", "/art/showcase/cinder-1.webp");
  await reel.getByRole("button", { name: /Mage/u }).click();
  await expect(result).toHaveAttribute("src", "/art/showcase/cinder-2.webp");
  await reel.getByRole("button", { name: /Ranger/u }).press("Enter");
  await expect(result).toHaveAttribute("src", "/art/showcase/cinder-3.webp");
  await expect(source).toHaveAttribute("src", "/art/showcase/cinder-0.webp");
  await expect(reel.locator("a[download],.ship-edit")).toHaveCount(0);
  await expect(page.locator(".studio-mail")).toHaveAttribute(
    "href",
    "mailto:contact@underprotection.dev"
  );
});

test("a cartridge hero joins the scene and the chosen tree opens in the editor", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("link", { name: "Pick Fox Guard" }).click();
  const world = page.locator(".emberwood");
  await expect(
    world.getByRole("button", { name: "Fox Guard", exact: true })
  ).toHaveAttribute("aria-pressed", "true");
  await world.getByRole("button", { name: "Tree", exact: true }).click();
  await world.getByRole("button", { name: "Pink cherry" }).click();
  await expect(world.locator("[data-layer='0']")).toHaveAccessibleName(
    "Choose Hero: Fox Guard"
  );
  await world.getByRole("button", { name: "Edit Pink cherry" }).click();
  await expect(page.locator(".studio-viewport img")).toHaveAttribute(
    "src",
    "/art/emberwood/8.png"
  );
  const saved = page.waitForEvent("download");
  await world.getByRole("link", { name: /Sprite sheet/u }).click();
  const download = await saved;
  const bytes = await readFile(await download.path());
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([256, 256]);
});

test("follow the three landmarks, replay and switch village buildings", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const stage = page.locator(".wood-stage");
  async function visit(layer: number) {
    const point = stage.locator("[data-target=true]");
    await expect(point).toHaveAttribute("data-layer", String(layer));
    await point.click();
  }
  await visit(1);
  await visit(3);
  await visit(2);
  await expect(
    stage.getByRole("link", { name: /Trail complete/u })
  ).toHaveAttribute("href", "#generate");
  await stage.getByRole("button", { name: "Replay", exact: true }).click();
  await expect(stage.locator(".trail-task")).toContainText("0 / 3");
  const world = page.locator(".emberwood");
  await world.getByRole("button", { name: "Building", exact: true }).click();
  await world.getByRole("button", { name: "Windmill", exact: true }).click();
  await expect(stage.locator("[data-layer='2']")).toHaveAccessibleName(
    "Choose Building: Windmill"
  );
});

test("turnaround advances on screen and respects manual controls", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  const reel = page.locator("#generate");
  const reelBody = reel.locator(".reel-body");
  await reelBody.scrollIntoViewIfNeeded();
  const position = reel.getByRole("slider");
  await expect(position).toHaveAttribute("max", "7");
  await expect(position).not.toHaveValue("0");
  await reel.getByRole("button", { name: "Pause slideshow" }).click();
  await expect(
    reel.getByRole("button", { name: "Play slideshow" })
  ).toBeVisible();
  await position.press("End");
  await expect(position).toHaveValue("7");
  await reel.getByRole("button", { name: "Play slideshow" }).click();
  await reelBody.scrollIntoViewIfNeeded();
  await expect(reel.locator(".reel-title")).toHaveText("Motion");
  await reel.getByRole("button", { name: "Run", exact: true }).click();
  await expect(reel.locator(".runner-leg")).toHaveCount(2);
  await expect(
    reel.locator(".runner-leg").first().locator("g").first()
  ).toHaveAttribute("transform", /rotate/u);
  await reel.getByRole("button", { name: "Sleep", exact: true }).click();
  await expect(reel.locator(".sleep-notes i").first()).toBeVisible();
  await expect(reel.locator(".sleep-notes i").first()).toHaveCSS(
    "animation-name",
    "snore"
  );
  await reel.getByRole("button", { name: "AI Edit", exact: true }).click();
  await reel.getByRole("button", { name: "Next edit" }).click();
  await expect(
    reel.getByRole("button", { name: "Play slideshow" })
  ).toBeVisible();
  await expect(reel.locator(".ship-caption h2")).toHaveText("Salvage sub");
  await expect(reel.locator(".ship-caption p")).toContainText("salvage claw");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(reel.locator(".reel-status button")).toHaveCount(0);
  await expect(reel.locator(".ship-window > img")).toHaveAttribute(
    "alt",
    "Salvage sub"
  );
});

test("check transparency and edit the brewed sprite", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.locator("#zoom").scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: /Check transparency/u }).click();
  await expect(page.locator(".hd-stage")).toHaveAttribute("data-paper", "Grid");
  await page.getByRole("button", { name: /View in scene/u }).click();
  await expect(page.locator(".hd-stage")).toHaveAttribute(
    "data-paper",
    "Sunset"
  );
  await page.getByRole("button", { name: "ruby potion 02" }).click();
  await page.locator(".specimen label").nth(2).click();
  await expect(page.locator(".recipe a[download]")).toHaveAttribute(
    "href",
    "/art/potions/02-violet.png"
  );
  await page.getByRole("link", { name: /Edit pixels/u }).click();
  await expect(page.locator(".studio-viewport img")).toHaveAttribute(
    "src",
    "/art/potions/02-violet.png"
  );
});

test("a red hooded knight keeps the chosen loadout", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const input = page.getByLabel("Asset prompt");
  await expect(input).toHaveValue("A fox knight in a red hood");
  await input.fill("A fox scout in a red hood");
  await input.press("Enter");
  await expect(page.locator(".roll a")).toHaveCount(4);
  async function pick(name: string) {
    await page.getByRole("link", { name: `Pick ${name}` }).click();
    await expect(page.getByRole("radio", { name })).toBeChecked();
    await expect(
      page.locator(".emberwood [data-layer='0']")
    ).toHaveAccessibleName(`Choose Hero: ${name}`);
  }
  await pick("Fox Blade");
  await pick("Fox Guard");
  await pick("Fox Lance");
  await pick("Fox Hammer");
  await page.getByRole("link", { name: "Inspect Fox Hammer" }).click();
  await expect(page.locator(".studio-viewport img")).toHaveAttribute(
    "src",
    "/art/emberwood/4.png"
  );
});

test("a chosen sprite stays available after exploring the three routes", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("link", { name: "Pick Fox Lance" }).click();
  await page.locator(".bar").getByRole("link", { name: "AI Edit" }).click();
  const stage = page.locator(".ship-window");
  await expect(stage).toContainText("Cloudport");
  await page.getByRole("button", { name: "Next edit" }).click();
  await expect(stage).toContainText("Sunken ruins");
  await page.getByRole("button", { name: "Next edit" }).click();
  await expect(stage).toContainText("Aurora pass");
  await stage.getByRole("button", { name: "Next edit" }).click();
  await expect(stage).toContainText("Cloudport");
  await stage.getByRole("button", { name: "Previous edit" }).click();
  await expect(stage).toContainText("Aurora pass");
  await page.getByRole("button", { name: "Pixel art", exact: true }).click();
  await expect(page.locator(".studio-viewport img")).toHaveAttribute(
    "src",
    "/art/emberwood/3.png"
  );
  await expect(page.locator(".takeaway")).toHaveAttribute(
    "href",
    "/art/emberwood/3.png"
  );
});

test("pixel trail samples long moves, clears on idle and skips the editor", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  const trail = page.locator(".pointer-trail canvas");
  await expect(trail).toBeVisible();
  // A running clock can fade the trail before a slow machine reads it.
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(60_000);
  async function stroke(selector: string) {
    await page
      .locator(selector)
      .first()
      .evaluate((target) => {
        for (const clientX of [10, 410]) {
          target.dispatchEvent(
            new PointerEvent("pointermove", {
              pointerType: "mouse",
              clientX,
              clientY: 100,
              bubbles: true,
            })
          );
        }
      });
    await page.clock.runFor(40);
  }
  const width = async () =>
    await trail.evaluate((canvas: HTMLCanvasElement) => {
      const ink = canvas.getContext("2d")?.getImageData(0, 30, 220, 40).data;
      if (!ink) {
        throw new Error("Missing trail context");
      }
      const columns = new Set<number>();
      for (let i = 3; i < ink.length; i += 4) {
        if (ink[i]) {
          columns.add(Math.floor(i / 4) % 220);
        }
      }
      return columns.size ? Math.max(...columns) - Math.min(...columns) : 0;
    });
  await stroke("body");
  const span = await width();
  expect(span).toBeGreaterThan(35);
  expect(span).toBeLessThan(75);
  await stroke(".studio");
  expect(await width()).toBe(0);
  await stroke("body");
  expect(await width()).toBeGreaterThan(0);
  await page.clock.runFor(260);
  expect(await width()).toBe(0);
});
