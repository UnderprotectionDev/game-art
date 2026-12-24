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
  const ember = page.getByRole("button", { name: "Ember 16" });
  await expect(ember).toBeVisible();
  const before = await pixels(page);
  await ember.click();
  await expect(ember).toHaveAttribute("aria-pressed", "true");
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
  const frost = bar.getByRole("button", { name: "Frost crown" });
  await frost.click();
  await expect(frost).toHaveAttribute("aria-pressed", "true");
  // The number keys follow once the bar was used.
  await page.keyboard.press("3");
  await expect(
    bar.getByRole("button", { name: "Lunar blade" })
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Take it off" }).click();
  await expect(bar).toHaveCount(0);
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
    await page.mouse.move(width * (0.5 + (turn % 5) * 0.1), height * 0.66);
    await expect(tag).toHaveText(/\d+ × \d+/u, { timeout: 200 });
  }).toPass({ timeout: 10_000 });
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
  // A stroke raises everything it passes.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 100, y);
  await page.mouse.move(x + 200, y);
  await page.mouse.up();
  await expect(count).toHaveText(/^(?:8|10) tiles$/u);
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
