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

test("review prompt, switch reference pose, recolour, clean alpha and save a PNG", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByAltText("Proposed surfboard")).toBeAttached();
  await page.locator("#edit").scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  await expect(page.getByAltText("Unchanged van")).toBeAttached();
  await page.locator("#edit").getByRole("button", { name: "Undo" }).click();
  await expect(page.getByAltText("Proposed surfboard")).toBeAttached();
  await page.getByRole("button", { name: "Accept", exact: true }).click();
  await expect(page.getByAltText("Surfboard added")).toHaveAttribute(
    "src",
    "/art/showcase/coupe-1.webp"
  );
  await page.getByAltText("Surfboard added").hover();
  await expect(page.locator("#edit canvas")).toHaveCount(0);
  await page.getByRole("button", { name: "ruby potion 01" }).click();
  await expect(
    page.getByRole("button", { name: "ruby potion 01" })
  ).toHaveAttribute("aria-pressed", "true");
  const pose = page.getByRole("tab", { name: "Rear view" });
  await pose.click();
  await expect(pose).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "Next van view" }).click();
  await expect(page.getByRole("tab", { name: "Side view" })).toHaveAttribute(
    "aria-selected",
    "true"
  );
  await expect(page.getByAltText("Van from the side").last()).toBeVisible();
  await page.locator(".specimen label").nth(2).click();
  await expect(page.getByRole("radio", { name: "Amethyst" })).toBeChecked();
  await page.getByRole("radio", { name: "Sapphire" }).focus();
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
  await page.getByRole("button", { name: "Crystal", exact: true }).click();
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

test("replay the four generated sprites and use the drag view", async ({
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
  await expect(page.locator(".sprite-rush")).toHaveCount(0);
  const board = page.locator(".drag-board");
  await board.hover();
  await expect(board.locator("img")).toHaveCount(196);
  const surface = board.locator(":scope > div > div");
  const position = async () =>
    await surface.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return { x: rect.left, y: rect.top };
    });
  const origin = await position();
  const tile = board.locator("img").first();
  const source = await tile.getAttribute("src");
  await tile.locator("..").click();
  await expect(page.locator("#export img")).toHaveAttribute(
    "src",
    source ?? "missing"
  );
  await expect(page.locator(".editor-flight")).toBeHidden();
  await expect(page.locator(".studio-viewport img")).toBeInViewport();
  await board.hover();
  const start = await position();
  expect(start.x).toBeCloseTo(origin.x, 0);
  await page.mouse.down();
  await page.mouse.move(240, 165, { steps: 12 });
  await page.mouse.up();
  await expect(async () => {
    const end = await position();
    expect(end.x).toBeLessThan(start.x - 80);
    expect(end.y).toBeLessThan(start.y - 60);
  }).toPass({ timeout: 3000 });
});

test("skip and replay the logo intro, then restart the footer blocks", async ({
  page,
}) => {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(60_000);
  const cartridge = "**/art/chests/04.png";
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
  await page.getByRole("button", { name: "Loading", exact: true }).click();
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

test("the panorama uncovers one stationary footer without hiding links at the end", async ({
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
    const panorama = page.locator("#hd");
    expect(
      await panorama.evaluate((node) => node.getBoundingClientRect().bottom)
    ).toBeGreaterThan(before + 130);
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    expect(Math.abs((await top()) - before)).toBeLessThan(1);
    expect(
      await panorama.evaluate((node) => node.getBoundingClientRect().bottom)
    ).toBeLessThanOrEqual(before + 1);
    await footer
      .getByRole("link", { name: "Try editor" })
      .click({ trial: true });
    await expect(board).toHaveCount(1);
    await expect(footer.locator(".footer-brand canvas")).toHaveCount(1);
    expect(
      await footer.evaluate(
        (node) =>
          (node.querySelector(".footer-top")?.getBoundingClientRect().bottom ??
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
  await expect(page.getByRole("link", { name: "Pick Chest 03" })).toBeVisible();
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
  await expect(result).toHaveAttribute("src", "/art/lights/02.png");
});

test("HD sample exports the chosen frame", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const hydration = Promise.withResolvers<undefined>();
  await page.route("**/assets/index-*.js", async (route) => {
    await hydration.promise;
    await route.continue();
  });
  const dimensions = page.getByLabel("HD dimensions");
  await page.goto("/", { waitUntil: "commit" });
  try {
    await expect(dimensions).toBeDisabled();
  } finally {
    hydration.resolve(undefined);
  }
  await dimensions.selectOption("1024 × 1024");
  await expect(dimensions).toHaveValue("1024 × 1024");
  await page.getByRole("button", { name: "Fit", exact: true }).click();
  await expect(page.getByAltText("HD export preview")).toHaveCSS(
    "object-fit",
    "contain"
  );
  const save = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save HD PNG" }).click();
  const downloaded = await save;
  expect(downloaded.suggestedFilename()).toBe("Aqueduct-1024x1024.png");
  const png = await readFile(await downloaded.path());
  expect(png.toString("ascii", 12, 16)).toBe("IHDR");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1024, 1024]);
});

test("every collection contains distinct editable sprites", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page.locator(".pointer-trail canvas")).toHaveCount(1);
  await page.getByRole("button", { name: "AI Edit", exact: true }).click();
  await expect(page.locator("#feature-stage")).toContainText("wings");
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
  const seen = new Set<string>();
  await page
    .getByRole("button", { name: "Browse sprites by keyboard" })
    .press("Enter");
  const images = page.locator(".inventory img");
  await expect(images).toHaveCount(196);
  const urls = await images.evaluateAll(
    async (nodes) =>
      await Promise.all(
        nodes.map(async (node) => {
          if (!(node instanceof HTMLImageElement)) {
            throw new TypeError("Missing sprite");
          }
          const img = node;
          await img.decode();
          return [img.src, img.naturalWidth, img.naturalHeight] as const;
        })
      )
  );
  for (const [src, width, height] of urls) {
    expect([width, height]).toEqual([32, 32]);
    seen.add(src);
  }
  await images.nth(2).click();
  await expect(page.locator("#export img")).toHaveAttribute(
    "src",
    new URL(urls[2][0]).pathname
  );
  expect(seen.size).toBe(196);
});

test("studio scenes switch samples and reveal transparency", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const scene = page.locator("#generate");
  const choose = async (name: string) => {
    await scene.getByRole("button", { name, exact: true }).click();
  };
  async function checkScene(tab: string, choice: string, original: string) {
    await choose(tab);
    const prompt = scene.locator(".sample-prompt");
    const initial = (await prompt.textContent()) ?? "";
    await choose(choice);
    await expect(prompt).not.toHaveText(initial);
    await expect(
      scene.locator(".scene-choices [aria-pressed=true]")
    ).toHaveText(choice);
    if (tab === "AI Edit") {
      await expect(scene.locator(".air-parade > img")).toHaveAttribute(
        "src",
        "/art/showcase/fleet-2.webp"
      );
    }
    if (tab === "Project style") {
      await expect(scene.locator(".sample-set img")).toHaveCount(9);
    }
    await choose(original);
    await expect(prompt).toHaveText(initial);
    await expect(
      scene.locator(".scene-choices [aria-pressed=true]")
    ).toHaveText(original);
  }
  await checkScene("Text to image", "Maple", "Island");
  await checkScene("PNG reference", "Leap", "Reference");
  await checkScene("AI Edit", "Wings", "Balloon");
  await checkScene("Project style", "Orbit", "Bakery");
  await choose("Offline tools");
  const handle = scene.getByRole("slider");
  await handle.press("End");
  await expect(handle).toHaveValue("100");
  await handle.press("Home");
  await expect(handle).toHaveValue("0");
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
