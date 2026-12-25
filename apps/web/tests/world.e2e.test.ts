import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

/** Scrolls until a section fills the screen and its text has landed. */
async function visit(page: Page, id: string) {
  await page.evaluate((name) => {
    const section = document.querySelector(`#${name}`);
    const top = (section?.getBoundingClientRect().top ?? 0) + scrollY;
    scrollTo({ top: top + innerHeight * 0.6, behavior: "instant" });
  }, id);
}

async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator('.walk[data-ready="true"]')).toBeAttached();
  await expect(page.locator(".loader")).toHaveCount(0);
  // The panels start to work with the first move of the visitor.
  await page.mouse.move(5, 300);
  await page.mouse.move(6, 300);
  await expect(page.locator('.overlay[data-live="true"]')).toBeAttached();
  return errors;
}

/** Reads the wizard's surroundings back from the drawn map. */
async function pixels(page: Page) {
  return await page
    .locator(".map-front canvas")
    .evaluate((canvas) =>
      canvas instanceof HTMLCanvasElement ? canvas.toDataURL() : ""
    );
}

/** The map once nothing on it moves any more. */
async function settled(page: Page) {
  let last = "";
  await expect(async () => {
    const before = last;
    last = await pixels(page);
    expect(last).toBe(before);
  }).toPass({ intervals: [250] });
  return last;
}

test("the scroll dyes the owl, and a click overrides it", async ({ page }) => {
  const errors = await open(page);
  await visit(page, "change");
  const rose = page.getByRole("button", { name: "Rose", exact: true });
  const teal = page.getByRole("button", { name: "Teal", exact: true });
  await expect(rose).toHaveAttribute("aria-pressed", "true");
  await teal.click();
  await expect(teal).toHaveAttribute("aria-pressed", "true");
  await expect(rose).toHaveAttribute("aria-pressed", "false");
  expect(errors).toEqual([]);
});

test("a palette repaints the lane on the map", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  // The map is there before the first scroll, even without a frame loop.
  const { length } = await pixels(page);
  expect(length).toBeGreaterThan(20_000);
  await visit(page, "colours");
  const harvest = page.getByRole("button", { name: "Harvest" });
  await expect(harvest).toBeVisible();
  const before = await pixels(page);
  await harvest.click();
  await expect(harvest).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => await pixels(page)).not.toBe(before);
});

test("the approved owl follows into the later panels", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await visit(page, "library");
  const owl = page
    .locator("#library")
    .getByRole("button", { name: "Courier owl" });
  const read = async () =>
    await owl
      .locator("canvas")
      .evaluate((canvas) =>
        canvas instanceof HTMLCanvasElement ? canvas.toDataURL() : ""
      );
  const before = await read();
  await visit(page, "familiar");
  await page.getByRole("button", { name: /^Snow owl/u }).click();
  await visit(page, "library");
  await expect.poll(read).not.toBe(before);
});

test("the timeline holds a frame and plays on", async ({ page }) => {
  await open(page);
  await visit(page, "flight");
  const frame = page.getByRole("button", { name: "Hold frame 03" });
  await frame.click();
  await expect(frame).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Play the clip" }).click();
  await expect(frame).toHaveAttribute("aria-pressed", "false");
});

test("the library search narrows the shelf", async ({ page }) => {
  await open(page);
  await visit(page, "library");
  await page.getByRole("searchbox").fill("glow");
  await expect(page.locator("#library .shelf button")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Astronomer" })).toHaveCount(0);
  await page.getByRole("button", { name: "Rune sword" }).click();
  await expect(page.getByRole("heading", { name: "Rune sword" })).toBeVisible();
});

test("a tab of the title bar jumps to its stop", async ({ page }) => {
  await open(page);
  const tab = page
    .getByRole("navigation", { name: "Parts of the app" })
    .getByRole("link", { name: "Export", exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute("aria-current", "location");
  await expect(
    page.getByRole("heading", { name: "Off to your engine." })
  ).toBeInViewport();
});

test("the recipe sample can be taken back and approved again", async ({
  page,
}) => {
  await open(page);
  await visit(page, "batch");
  const approved = page.getByRole("button", { name: "Sample approved" });
  await approved.click();
  await page.getByRole("button", { name: "Approve sample" }).click();
  await expect(approved).toBeVisible();
});

test("only the failed slot of a job runs again", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await visit(page, "jobs");
  const slots = page.locator(".job-slots li");
  await expect(slots.last()).toHaveAttribute("data-state", "Verified");
  await page.getByRole("button", { name: "Let S4 fail again" }).click();
  await expect(slots.last()).toHaveAttribute("data-state", "Failed");
  await expect(slots.first()).toHaveAttribute("data-state", "Verified");
  await page.getByRole("button", { name: "Retry S4" }).click();
  await expect(slots.last()).toHaveAttribute("data-state", "Verified");
});

test("one rejected view is drawn again by itself", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await visit(page, "turns");
  const count = page.locator("#turns output");
  await expect(count).toHaveText("8 of 8 approved");
  await page.getByRole("button", { name: "Reject NW again" }).click();
  await expect(count).toHaveText("7 of 8 approved");
  await page.getByRole("button", { name: "Redraw only NW" }).click();
  await expect(count).toHaveText("8 of 8 approved");
});

test("the page wears the HUD kit and its skills answer", async ({ page }) => {
  await open(page);
  const bar = page.getByRole("list", { name: "Action bar" });
  await expect(bar).toHaveCount(0);
  await visit(page, "hud");
  await expect(bar).toBeVisible();
  const briar = bar.getByRole("button", { name: "Briar maw" });
  await briar.click();
  await expect(briar).toHaveAttribute("aria-pressed", "true");
  // The number keys follow once the bar was used.
  await page.keyboard.press("3");
  await expect(
    bar.getByRole("button", { name: "Tidal surge" })
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Take it off" }).click();
  await expect(bar).toHaveCount(0);
});

test("the HUD stays for the magic and then folds into a bag", async ({
  page,
}) => {
  await open(page);
  await visit(page, "hud");
  const bar = page.getByRole("list", { name: "Action bar" });
  const bag = page.getByRole("region", { name: "Inventory" });
  await expect(bar.getByRole("button")).toHaveCount(8);
  await expect(bag).toBeVisible();
  await visit(page, "effects");
  await expect(bar).toBeVisible();
  await expect(page.locator(".unit")).toBeVisible();
  await bar.getByRole("button", { name: "Inventory" }).click();
  await expect(bag).toBeVisible();
  await bar.getByRole("button", { name: "Inventory" }).click();
  await visit(page, "library");
  await expect(bar).toHaveCount(0);
  await expect(bag).toHaveCount(0);
  await page
    .getByRole("list", { name: "Satchel" })
    .getByRole("button", { name: "Inventory" })
    .click();
  await expect(bag).toBeVisible();
});

test("the inventory moves an item to another pocket", async ({ page }) => {
  await open(page);
  await visit(page, "hud");
  const pockets = page.getByRole("list", { name: "Carried" }).locator("button");
  await expect(pockets.nth(0)).toHaveAccessibleName("Red Potion, 24");
  await pockets.nth(0).click();
  await pockets.nth(18).click();
  await expect(pockets.nth(18)).toHaveAccessibleName("Red Potion, 24");
  await expect(pockets.nth(0)).toHaveAccessibleName("Empty pocket 1");
  await page.getByRole("button", { name: "Bag page II" }).click();
  await expect(pockets.nth(0)).toHaveAccessibleName("Empty pocket 21");
});

test("the world map tells about a pin and walks there", async ({ page }) => {
  await open(page);
  await visit(page, "plan");
  await page.getByRole("button", { name: /^Open the world map/u }).click();
  const map = page.getByRole("dialog", { name: "World map" });
  await expect(map).toBeVisible();
  // It opens on the stop the visitor stands at.
  await expect(map.getByRole("heading", { name: "Project" })).toBeVisible();
  await map.getByRole("button", { name: "Next stop" }).click();
  await expect(
    map.getByRole("heading", { name: "Art direction" })
  ).toBeVisible();
  await map.getByRole("button", { name: /^HUD:/u }).focus();
  await map.getByRole("link", { name: "Walk here" }).click();
  await expect(map).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Give it a HUD." })
  ).toBeInViewport();
});

test("a stale delivery is sent again", async ({ page }) => {
  await open(page);
  await visit(page, "export");
  const stale = page.getByText("Out of date");
  await expect(stale).toBeVisible();
  await page.getByRole("button", { name: "Deliver again" }).click();
  await expect(stale).toHaveCount(0);
});

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test(`the ending clears its download button (${reducedMotion})`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion });
    await open(page);
    await page.evaluate(() => {
      scrollTo({ top: document.body.scrollHeight, behavior: "instant" });
    });
    await expect(page.locator(".minimap")).toBeHidden();
    // Without a dead spot: the button itself takes the pointer.
    await page
      .getByRole("contentinfo")
      .getByRole("link", { name: "Download for macOS" })
      .click({ trial: true });
    // The scene comes apart into its drawings and goes back together.
    const valley = page.locator(".stage-deep");
    await page.getByRole("button", { name: "Pull the layers apart" }).click();
    await expect(valley).toHaveAttribute("data-apart", "true");
    await page.getByRole("button", { name: "Put it back together" }).click();
    await expect(valley).toHaveAttribute("data-apart", "false");
  });
}

test("the valley takes over from the shelves without an empty screen", async ({
  page,
}) => {
  await open(page);
  const valley = page.locator(".stage-deep");
  const show = async (left: number) => {
    await page.evaluate((share) => {
      const walk = document.querySelector(".walk");
      const end = (walk?.getBoundingClientRect().bottom ?? 0) + scrollY;
      scrollTo({ top: end - innerHeight * (1 + share), behavior: "instant" });
    }, left);
  };
  // One screen before the end the shelves can still be used.
  await show(1);
  await expect(valley).toHaveCSS("opacity", "0");
  await page.getByRole("button", { name: "PNG", exact: true }).click();
  // Within that same screen the valley is there in full.
  await show(0.1);
  await expect(valley).toHaveCSS("opacity", "1");
  // Its box runs past the right edge of the page; the letters do not.
  await expect(page.locator(".wordmark")).toBeInViewport({ ratio: 0.8 });
  // A new light replaces all drawings at once, and the old ones leave.
  await page.getByRole("button", { name: "Dawn" }).click();
  await expect(valley).toHaveAttribute("data-mood", "Dawn");
  const sky = page.locator(".depth-sky > .paint");
  await expect(sky).toHaveCount(1);
  await expect(sky).toHaveCSS("background-image", /dawn-sky/u);
});

test("a treasure can be picked up from the hoard", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    scrollTo({ top: document.body.scrollHeight, behavior: "instant" });
  });
  const lair = page.locator(".lair");
  const box = await lair.boundingBox();
  const bottom = (box?.y ?? 0) + (box?.height ?? 0);
  let turn = 0;
  // The treasure springs up first, so the hand tries along the hill.
  await expect(async () => {
    turn += 1;
    await page.mouse.up();
    await page.mouse.move(
      20 + ((turn * 37) % 480),
      bottom - 120 - ((turn * 17) % 90)
    );
    expect(await lair.getAttribute("data-grab")).toBe("true");
    await page.mouse.down();
    // Held, it follows the hand and stays there; a passing piece would not.
    await page.mouse.move(420, bottom - 330);
    await page.waitForTimeout(500);
    await page.mouse.move(430, bottom - 340);
    expect(await lair.getAttribute("data-grab")).toBe("true");
  }).toPass({ intervals: [50], timeout: 20_000 });
  await page.mouse.up();
  await expect(async () => {
    await page.mouse.move(700 + (turn % 9), bottom - 350);
    turn += 1;
    expect(await lair.getAttribute("data-grab")).toBe("false");
  }).toPass({ timeout: 5000 });
});

test("the loader shows progress and then leaves", async ({ page }) => {
  const { promise, resolve } = Promise.withResolvers<undefined>();
  await page.route("**/world.json", async (route) => {
    await promise;
    await route.continue();
  });
  await page.goto("/");
  const loader = page.getByRole("progressbar", { name: "Loading the world" });
  await expect(loader).toHaveAttribute("value", /^[1-9]\d?$/u);
  await expect(page.locator(".loader")).toHaveCount(1);
  resolve(undefined);
  await expect(loader).toHaveCount(0);
});

test("a map that cannot load still leaves a readable page", async ({
  page,
}) => {
  await page.route("**/world/terrain.webp", async (route) => {
    await route.abort();
  });
  await page.goto("/");
  await expect(page.locator(".loader")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("a piece on the export fleet tells its name and size", async ({
  page,
}) => {
  await open(page);
  await visit(page, "export");
  const tag = page.locator(".piece-tag");
  await expect(tag).toHaveCount(0);
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  let turn = 0;
  // The fleet moves, so the pointer goes along it until it meets a piece.
  await expect(async () => {
    turn += 1;
    await page.mouse.move(width * (0.45 + (turn % 5) * 0.075), height * 0.55);
    await expect(tag).toHaveText(/\d+ × \d+/u, { timeout: 200 });
  }).toPass({ timeout: 10_000, intervals: [100, 150, 200] });
});

test("stationary cargo reports its original dimensions", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await visit(page, "export");
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  await page.mouse.move(width * 0.49, height * 0.56);
  await expect(page.locator(".piece-tag")).toHaveText(/Mimic chest52 × 53/u);
});

test("the lake takes land from the brush and loses it again", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await visit(page, "tiles");
  const count = page.locator("#tiles output");
  await expect(count).toHaveText(/\d+ tiles/u);
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(count).toHaveText("Open water");
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  const x = width * 0.7;
  const y = height * 0.45;
  await page.mouse.click(x, y);
  await expect(count).toHaveText("4 tiles");
  await page.mouse.click(x, y);
  await expect(count).toHaveText("Open water");
  await page.getByRole("button", { name: "Erase", exact: true }).click();
  await page.mouse.click(x, y);
  await expect(count).toHaveText("Open water");
  await page.getByRole("button", { name: "Draw", exact: true }).click();
  // A stroke raises everything it passes.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 100, y);
  await page.mouse.move(x + 200, y);
  await page.mouse.up();
  await expect(count).toHaveText(/^(?:8|10) tiles$/u);
  await page.getByRole("button", { name: "Erase", exact: true }).click();
  await page.mouse.move(x - 70, y);
  await page.mouse.down();
  await page.mouse.move(x, y);
  await page.mouse.move(x + 100, y);
  await page.mouse.move(x + 200, y);
  await page.mouse.up();
  await expect(count).toHaveText("Open water");
});

test("the page fits a phone and never scrolls sideways", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth
  );
  expect(extra).toBeLessThanOrEqual(0);
});

test("the home page is accessible and readable without JavaScript", async ({
  browser,
  page,
  baseURL,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });

  // Fifteen axe scans run close to the default 30 seconds on CI runners.
  test.setTimeout(90_000);

  await open(page);
  for (const id of [
    "",
    "plan",
    "colours",
    "familiar",
    "jobs",
    "grid",
    "change",
    "turns",
    "flight",
    "tiles",
    "hud",
    "effects",
    "library",
    "batch",
    "export",
  ]) {
    if (id) {
      // oxlint-disable-next-line no-await-in-loop
      await visit(page, id);
    }
    // Contrast only counts once the colour transitions are over.
    // oxlint-disable-next-line no-await-in-loop
    await page.waitForFunction(() => document.getAnimations().length === 0);
    // oxlint-disable-next-line no-await-in-loop
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
  }
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL,
  });
  try {
    const staticPage = await context.newPage();
    await staticPage.goto("/");
    await expect(staticPage.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(staticPage.getByRole("heading", { level: 2 })).toHaveCount(15);
    await expect(
      staticPage.getByText(
        "AI generation needs a ChatGPT account and Codex on your Mac."
      )
    ).toBeVisible();
  } finally {
    await context.close();
  }
});

test("story links focus the matching map destination", async ({ page }) => {
  await open(page);
  await visit(page, "plan");
  await page.getByRole("button", { name: "a flooded road" }).click();
  const map = page.getByRole("dialog", { name: "World map" });
  await expect(map.getByRole("link", { name: "Walk here" })).toHaveAttribute(
    "href",
    "#tiles"
  );
  await expect(map.locator('.pin[aria-pressed="true"]')).toBeInViewport();
});

test("the snow owl has its own delivery and resting frames", async ({
  page,
}) => {
  await open(page);
  await visit(page, "familiar");
  await page.getByRole("button", { name: /^Snow owl/u }).click();
  await visit(page, "flight");
  const frames = page.locator("#flight .film button");
  const read = async () =>
    await frames
      .first()
      .locator("canvas")
      .last()
      .evaluate((node) =>
        node instanceof HTMLCanvasElement ? node.toDataURL() : ""
      );
  await expect
    .poll(async () => {
      const url = await read();
      return url.length;
    })
    .toBeGreaterThan(500);
  const fly = await read();
  await page.getByRole("button", { name: "Carry", exact: true }).click();
  await expect.poll(read).not.toBe(fly);
  await page.getByRole("button", { name: "Rest", exact: true }).click();
  await expect(frames).toHaveCount(4);
  await frames.last().click();
  await expect(frames.last()).toHaveAttribute("data-running", "true");
});

test("the workshop preserves the original and the three new actions have distinct poses", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await visit(page, "change");
  const workshop = page.locator("#change");
  const read = async (selector: string) =>
    await page
      .locator(selector)
      .evaluate((node) =>
        node instanceof HTMLCanvasElement ? node.toDataURL() : ""
      );
  const original = "#change figure:first-child canvas";
  const result = "#change figure:last-child canvas";
  await expect
    .poll(async () => {
      const url = await read(original);
      return url.length;
    })
    .toBeGreaterThan(500);
  const before = await read(original);
  await workshop.getByRole("button", { name: "Teal", exact: true }).click();
  await expect.poll(async () => await read(result)).not.toBe(before);
  const teal = await read(result);
  await workshop.getByRole("button", { name: "Rose Satchel" }).click();
  await expect.poll(async () => await read(result)).not.toBe(teal);
  expect(await read(original)).toBe(before);
  await workshop.getByRole("button", { name: "Reset" }).click();
  await expect.poll(async () => await read(result)).toBe(before);
  await visit(page, "flight");
  const pose = "#flight .film button:nth-child(5) canvas:last-child";
  const seen = new Set([await read(pose)]);
  for (const name of ["Dive", "Blink", "Ice cast"]) {
    // oxlint-disable-next-line no-await-in-loop
    await page
      .locator("#flight")
      .getByRole("button", { name, exact: true })
      .click();
    // oxlint-disable-next-line no-await-in-loop
    await expect.poll(async () => !seen.has(await read(pose))).toBe(true);
    // oxlint-disable-next-line no-await-in-loop
    seen.add(await read(pose));
  }
  expect(seen.size).toBe(4);
});

test("the opening road appears under the mouse and returns to grass", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page);
  // At 3× zoom this patch is inside the road bend above the wizard.
  const onRoad = async () =>
    await page.locator(".map-back canvas").evaluate((canvas) => {
      if (!(canvas instanceof HTMLCanvasElement)) {
        return false;
      }
      const patchData = canvas
        .getContext("2d")
        ?.getImageData(350, 55, 30, 30).data;
      if (!patchData) {
        return false;
      }
      let earth = 0;
      for (let i = 0; i < patchData.length; i += 4) {
        if ((patchData[i] ?? 0) > (patchData[i + 1] ?? 0) + 20) {
          earth += 1;
        }
      }
      return earth > 450;
    });
  await expect.poll(onRoad).toBe(false);
  await page.mouse.move(1104, 207);
  await expect.poll(onRoad).toBe(true);
  await page.mouse.move(30, 30);
  await expect.poll(onRoad).toBe(false);
});

test("four new spell sheets and their held frames reach the arena", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await visit(page, "effects");
  const panel = page.locator("#effects");
  const pictures = new Set<string>();
  for (const name of [
    "Thunderclap",
    "Briar maw",
    "Tidal surge",
    "Soul reaper",
  ]) {
    // oxlint-disable-next-line no-await-in-loop
    await panel.getByRole("button", { name, exact: true }).click();
    // oxlint-disable-next-line no-await-in-loop
    pictures.add(await settled(page));
  }
  expect(pictures.size).toBe(4);
  const peak = await settled(page);
  const first = panel.getByRole("button", {
    name: "Hold frame 1",
    exact: true,
  });
  await first.click();
  await expect.poll(async () => await pixels(page)).not.toBe(peak);
  await first.click();
  await expect.poll(async () => await pixels(page)).toBe(peak);
});
