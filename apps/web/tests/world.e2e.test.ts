import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { SOLES } from "../src/features/world/village-fair";
import {
  KERB,
  middleOf,
  POSTS,
  WIZARD,
} from "../src/features/world/village-place";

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

/** Falling flakes in the map: their pale blue is in none of its pictures. */
async function flakes(page: Page) {
  return await page.locator(".map-front canvas").evaluate((canvas) => {
    if (!(canvas instanceof HTMLCanvasElement)) {
      return 0;
    }
    const { data = [] } =
      canvas
        .getContext("2d")
        ?.getImageData(0, 0, canvas.width, canvas.height) ?? {};
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      count +=
        data[i] === 184 && data[i + 1] === 210 && data[i + 2] === 240 ? 1 : 0;
    }
    return count;
  });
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
  // The scroll never stops at this one, so the click has to change the map.
  const coral = page.getByRole("button", { name: "Coral bay" });
  await expect(coral).toBeVisible();
  const before = await pixels(page);
  await coral.click();
  await expect(coral).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => await pixels(page)).not.toBe(before);
});

test("each village preview opens twelve seven-step colour ramps", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await visit(page, "colours");
  const tiles = page.locator("#colours .palettes button");
  await expect(tiles).toHaveCount(10);
  for (const name of await tiles.allTextContents()) {
    // oxlint-disable-next-line no-await-in-loop -- All tiles share one panel.
    await test.step(name, async () => {
      await page.getByRole("button", { name, exact: true }).click();
      const palette = page.getByLabel(`Colours of ${name}`);
      await expect(palette).toBeVisible();
      const ramps = palette.locator("dd");
      await expect(ramps).toHaveCount(12);
      await expect(ramps.locator("i")).toHaveCount(84);
    });
  }
});

test("snow falls over the village, and only lies without motion", async ({
  page,
}) => {
  await open(page);
  await visit(page, "colours");
  const snow = page.getByRole("button", { name: "First snow" });
  // The scroll itself passes through First snow. Pin a non-scrolling
  // palette before clicking so the toggle cannot already be selected.
  const coral = page.getByRole("button", { name: "Coral bay" });
  await coral.click();
  await expect(coral).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => await flakes(page)).toBeLessThan(5);
  await snow.click();
  await expect(snow).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => await flakes(page)).toBeGreaterThan(20);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await visit(page, "colours");
  await coral.click();
  await expect(coral).toHaveAttribute("aria-pressed", "true");
  const plain = await settled(page);
  await snow.click();
  await expect(snow).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => await pixels(page)).not.toBe(plain);
  // The lying snow is one still picture.
  expect(await settled(page)).not.toBe(plain);
  expect(await flakes(page)).toBeLessThan(5);
});

test("a window made narrow frames the stop like a phone", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  // A stationary canvas can still show the previous stop during a resize.
  const atChange = async () => {
    await visit(page, "change");
    await expect(
      page.getByRole("button", { name: "Rose", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(
        async () =>
          await page.locator(".map-front canvas").evaluate((canvas) => {
            const { width } = canvas.getBoundingClientRect();
            return width >= innerWidth && width < innerWidth + 8;
          })
      )
      .toBe(true);
    return await settled(page);
  };
  const phone = await atChange();
  await page.setViewportSize({ width: 1440, height: 844 });
  expect(await atChange()).not.toBe(phone);
  await page.setViewportSize({ width: 390, height: 844 });
  await atChange();
  await expect.poll(async () => await settled(page)).toBe(phone);
});

test("the approved owl follows into the library", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await visit(page, "library");
  await expect(
    page.getByRole("heading", { name: "Courier owl" })
  ).toBeVisible();
  const before = await settled(page);
  await visit(page, "familiar");
  await page.getByRole("button", { name: /^Snow owl/u }).click();
  await visit(page, "library");
  await expect.poll(async () => await settled(page)).not.toBe(before);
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

test("the library search lights the assets with a word", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await visit(page, "library");
  const before = await settled(page);
  const library = page.locator("#library");
  await page.getByRole("searchbox").fill("glow");
  await expect(library).toContainText("3 found");
  await expect(
    library.getByRole("heading", { name: "Rune sword" })
  ).toBeVisible();
  await expect.poll(async () => await pixels(page)).not.toBe(before);
  await library.getByRole("button", { name: "Molten heart" }).click();
  await expect(
    library.getByRole("heading", { name: "Molten heart" })
  ).toBeVisible();
});

test("the library plays by itself until it is touched", async ({ page }) => {
  await open(page);
  await visit(page, "library");
  const library = page.locator("#library");
  await expect(library.getByText("Into the fire it goes")).toBeVisible();
  await expect(
    library.getByRole("heading", { name: "Rune sword" })
  ).toBeVisible({ timeout: 12_000 });
  // A press hands the library over: the asset stays where the visitor put it.
  await library.getByRole("button", { name: "Moon harp" }).click();
  const heading = library.getByRole("heading", { level: 3 });
  await page.waitForTimeout(3000);
  await expect(heading).toHaveText("Moon harp");
  await expect(library.getByText("Into the fire it goes")).toHaveCount(0);
});

test("what burns in the library comes back with every version", async ({
  page,
}) => {
  await open(page);
  await visit(page, "library");
  const library = page.locator("#library");
  const source = library.getByRole("button", { name: /^Source/u });
  await library.getByRole("button", { name: "Throw it in the fire" }).click();
  await expect(source).toBeDisabled();
  await expect(library.getByText("Back from the trash")).toBeVisible({
    timeout: 10_000,
  });
  await source.click();
  await expect(source).toHaveAttribute("aria-pressed", "true");
  await expect(
    library.getByText("A courier owl with heavy brows")
  ).toBeVisible();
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
  await expect(
    page.getByRole("heading", { name: "Recipe preview." })
  ).toBeVisible();
  const approved = page.getByRole("button", { name: "Sample approved" });
  await approved.click();
  await page.getByRole("button", { name: "Approve sample" }).click();
  await expect(approved).toBeVisible();
});

test("another saved recipe brings its own sample and its own seven", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await visit(page, "batch");
  const panel = page.locator("#batch");
  const count = panel.locator("output");
  const creatures = panel.getByRole("button", { name: "Creatures" });
  await expect(creatures).toHaveAttribute("aria-pressed", "true");
  await expect(count).toHaveText("7 of 7");
  await expect(panel.locator(".row li").first()).toHaveText("Moon moth");
  const before = await settled(page);
  const potions = panel.getByRole("button", { name: "Potions" });
  await potions.click();
  await expect(potions).toHaveAttribute("aria-pressed", "true");
  await expect(creatures).toHaveAttribute("aria-pressed", "false");
  await expect(panel.locator(".sample")).toContainText("Love potion");
  await expect(panel.locator(".row li").first()).toHaveText("Fire potion");
  await expect.poll(async () => await pixels(page)).not.toBe(before);
  await expect(count).toHaveText("7 of 7");
});

test("a recipe picked while the page moves waits for its sample", async ({
  page,
}) => {
  await open(page);
  await visit(page, "batch");
  const panel = page.locator("#batch");
  await expect(
    panel.getByRole("button", { name: "Sample approved" })
  ).toBeVisible();
  await panel.getByRole("button", { name: "Golems" }).click();
  await panel.getByRole("button", { name: "Approve sample" }).click();
  await expect(
    panel.getByRole("button", { name: "Sample approved" })
  ).toBeVisible();
  // The first of the family comes out alive.
  await expect(panel.locator('.row [data-done="true"]').first()).toHaveText(
    "Cuckoo clock",
    { timeout: 20_000 }
  );
});

test("the recipe machine explains a step and fills the row", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await visit(page, "batch");
  const panel = page.locator("#batch");
  const count = panel.locator("output");
  await expect(count).toHaveText("7 of 7");
  await expect(panel.locator('.row [data-done="true"]')).toHaveCount(7);
  const step = panel.getByRole("button", { name: "Cut out" });
  await step.click();
  await expect(step).toHaveAttribute("aria-pressed", "true");
  await expect(panel.locator('.line [data-busy="true"]')).toHaveText("Cut out");
  await expect(panel.locator("#step-line")).toContainText("pink backdrop");
  await panel.getByRole("button", { name: "Sample approved" }).click();
  await expect(count).toHaveText("0 of 7");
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

test("a slot and its kiln on the map point at each other", async ({ page }) => {
  await page.setViewportSize({ width: 1728, height: 1290 });
  await open(page);
  await visit(page, "jobs");
  const slots = page.locator(".job-slots li");
  await expect(slots.last()).toHaveAttribute("data-state", "Verified");
  // The glass of the third kiln: three CSS pixels to one of the map.
  await page.mouse.move(366 * 3, (1720 - 1503) * 3);
  await expect(slots.nth(2)).toHaveAttribute("data-pointed", "true");
  await expect(page.locator(".walk")).toHaveAttribute("data-touch", "");
  await slots.first().hover();
  await expect(slots.first()).toHaveAttribute("data-pointed", "true");
  await expect(slots.nth(2)).toHaveAttribute("data-pointed", "false");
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

test("the sun hand goes round the views until one is chosen", async ({
  page,
}) => {
  test.slow();

  await page.setViewportSize({ width: 1728, height: 1290 });
  await open(page);
  await visit(page, "turns");
  const awake = page.locator('#turns [data-awake="true"]');
  const seen = new Set<string | null>();
  await expect
    .poll(async () => seen.add(await awake.getAttribute("data-view")).size, {
      timeout: 15_000,
    })
    .toBeGreaterThan(2);
  const east = page.getByRole("button", { name: "NE, face north-east" });
  await east.click();
  await expect(east).toHaveAttribute("aria-pressed", "true");
  await expect(east).toHaveAttribute("data-awake", "true");
  await page.keyboard.press("ArrowRight");
  const north = page.getByRole("button", {
    name: "N, face north",
    exact: true,
  });
  await expect(north).toBeFocused();
  await expect(north).toHaveAttribute("aria-pressed", "true");
  // The wizard on the map turns like a table, one view to the right.
  await page.mouse.move(640, 760);
  await page.mouse.down();
  await page.mouse.move(676, 760, { steps: 4 });
  await page.mouse.up();
  await expect(
    page.getByRole("button", { name: "NW, face north-west" })
  ).toHaveAttribute("aria-pressed", "true");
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
  await page.keyboard.press("8");
  await expect(bar.getByRole("button", { name: "Moth storm" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await page.getByRole("button", { name: "Take it off" }).click();
  await expect(bar).toHaveCount(0);
  // That was a try at this stop; the next one wears the kit again.
  await visit(page, "effects");
  await expect(bar).toBeVisible();
});

test("the window of the kit is pulled and its slots answer", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await visit(page, "hud");
  const kit = page.locator("#hud .kit");
  const slots = kit.getByRole("list", { name: "Skill slot states" });
  const size = kit.getByRole("slider", { name: "Window size" });
  await expect(slots.getByRole("button")).toHaveCount(6);
  await size.press("ArrowUp");
  await size.press("ArrowUp");
  await expect(slots.getByRole("button")).toHaveCount(3);
  await expect(kit).toContainText("The corners keep every pixel");
  const briar = slots.getByRole("button", { name: /^Briar maw/u });
  await briar.click();
  await expect(briar).toHaveAccessibleName("Briar maw, waiting");
  await expect(briar).toHaveAccessibleName("Briar maw, ready");
  await kit.getByRole("button", { name: "Jade" }).click();
  await expect(page.locator(".dock .chrome-bar").first()).toHaveAttribute(
    "style",
    /jade/u
  );
});

test("the HUD stays for the magic and leaves the open road", async ({
  page,
}) => {
  await open(page);
  await visit(page, "hud");
  const bar = page.getByRole("list", { name: "Action bar" });
  const belt = page.getByRole("list", { name: "Belt" });
  const bag = page.getByRole("region", { name: "Character window" });
  await expect(bar.getByRole("button")).toHaveCount(8);
  await expect(belt.getByRole("button")).toHaveCount(4);
  await expect(bag).toBeVisible();
  await visit(page, "effects");
  await expect(bar).toBeVisible();
  await expect(page.locator(".unit")).toBeVisible();
  await expect(bag).toHaveCount(0);
  await belt.getByRole("button", { name: /^Character window/u }).click();
  await expect(bag).toBeVisible();
  // Even an open bag stays behind when the road goes on.
  for (const id of ["library", "batch", "export"]) {
    // oxlint-disable-next-line no-await-in-loop
    await visit(page, id);
    // oxlint-disable-next-line no-await-in-loop
    await expect(bag).toHaveCount(0);
    // oxlint-disable-next-line no-await-in-loop
    await expect(bar).toHaveCount(0);
  }
  // It was opened at that stop only once, so it is closed on the way back.
  await visit(page, "effects");
  await expect(bar).toBeVisible();
  await expect(bag).toHaveCount(0);
});

test("the inventory moves an item and a second press wears it", async ({
  page,
}) => {
  await open(page);
  await visit(page, "hud");
  const pockets = page.getByRole("list", { name: "Carried" }).locator("button");
  const worn = page.getByRole("list", { name: "Worn" });
  await expect(pockets.nth(0)).toHaveAccessibleName("Red Potion, 24");
  await pockets.nth(0).click();
  await pockets.nth(9).click();
  await expect(pockets.nth(9)).toHaveAccessibleName("Red Potion, 24");
  await expect(pockets.nth(0)).toHaveAccessibleName("Swift Boots");
  await pockets.nth(4).hover();
  await expect(page.locator(".item-card:visible")).toContainText(
    "+5 Dexterity"
  );
  await expect(page.locator(".item-card:visible")).toContainText(
    "−4 Intellect"
  );
  await pockets.nth(4).click();
  await pockets.nth(4).click();
  await expect(
    worn.getByRole("button", { name: "Main hand: Violet Wand" })
  ).toBeVisible();
  await expect(pockets.nth(4)).toHaveAccessibleName("Amberroot Staff");
});

test("points and talents change the numbers of the wizard", async ({
  page,
}) => {
  await open(page);
  await visit(page, "hud");
  await page.getByRole("tab", { name: /^Character/u }).click();
  const life = page.locator(".numbers div", { hasText: "Life" }).locator("dd");
  await expect(life).toHaveText("124");
  await page.getByRole("button", { name: "Add a point to Vitality" }).click();
  await expect(life).toContainText("130");
  await page
    .getByRole("button", { name: "Take a point from Vitality" })
    .click();
  await expect(life).toContainText("124");
  await page.getByRole("tab", { name: /^Talents/u }).click();
  const tree = page.getByRole("list", { name: "Talents" });
  await expect(
    tree.getByRole("button", { name: /^Echo/u })
  ).toHaveAccessibleName("Echo, 0 of 2, locked");
  await tree.getByRole("button", { name: /^Wide bloom/u }).click();
  await expect(
    tree.getByRole("button", { name: /^Echo/u })
  ).toHaveAccessibleName("Echo, 0 of 2");
  await page
    .getByRole("region", { name: "Character window" })
    .getByRole("button", { name: "Reset" })
    .click();
  await expect(
    tree.getByRole("button", { name: /^Wide bloom/u })
  ).toHaveAccessibleName("Wide bloom, 0 of 2");
});

test("the world map tells about a pin and walks there", async ({ page }) => {
  await open(page);
  await visit(page, "plan");
  await page.getByRole("button", { name: /^Open the world map/u }).click();
  const map = page.getByRole("dialog", { name: "World map" });
  await expect(map).toBeVisible();
  // The whole island is on the screen: every pin can be seen at once.
  const pins = await map.locator(".pin").all();
  await Promise.all(
    pins.map(async (pin) => {
      await expect(pin).toBeInViewport({ ratio: 1 });
    })
  );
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

/** The lamp left of the wizard on the street canvas, from its middle. */
async function lampPlace(page: Page) {
  const width = await page
    .locator(".feast-front")
    .evaluate((canvas) =>
      canvas instanceof HTMLCanvasElement ? canvas.width : 0
    );
  const x = POSTS.find((post) => post > WIZARD - 60 && post < WIZARD) ?? 0;
  return { x: x - middleOf(width), y: SOLES + KERB - 61 };
}

test("the street of the valley answers a click", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const end = document.querySelector(".walk")?.getBoundingClientRect().bottom;
    scrollTo({
      top: (end ?? 0) + scrollY - innerHeight * 1.05,
      behavior: "instant",
    });
  });
  const street = page.locator(".feast-street");
  /** The lamp beside the square: its place on the page, and its light. */
  const lamp = async () =>
    await street.evaluate(
      (canvas, post) => {
        if (!(canvas instanceof HTMLCanvasElement)) {
          return { x: 0, y: 0, light: 0 };
        }
        const box = canvas.getBoundingClientRect();
        const size = box.width / canvas.width;
        const column = canvas.width / 2 + post.x;
        const flame = canvas
          .getContext("2d")
          ?.getImageData(column - 15, post.y + 20, 6, 6).data;
        return {
          x: box.left + column * size,
          y: box.top + (post.y + 3) * size,
          light: flame?.reduce((sum, value) => sum + value, 0) ?? 0,
        };
      },
      await lampPlace(page)
    );
  await expect(async () => {
    const now = await lamp();
    expect(now.light).toBeGreaterThan(20_000);
  }).toPass();
  const { light } = await lamp();
  // A lantern that floats by takes the click first, so the hand tries again.
  await expect(async () => {
    const { x, y } = await lamp();
    await page.mouse.click(x, y);
    await page.waitForTimeout(200);
    const now = await lamp();
    expect(now.light).toBeLessThan(light * 0.8);
  }).toPass({ intervals: [300] });
  // The pointer shows that there is something to click.
  await expect(page.locator(".stage-deep")).toHaveAttribute("data-hot", "");
});

test("a treasure can be picked up from the hoard", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await page.evaluate(() => {
    scrollTo({ top: document.body.scrollHeight, behavior: "instant" });
  });
  const lair = page.locator(".lair");
  const box = await lair.boundingBox();
  const bottom = (box?.y ?? 0) + (box?.height ?? 0);
  let turn = 0;
  // Reduced motion keeps the treasure in place between hover and press.
  await expect(async () => {
    turn += 1;
    await page.mouse.up();
    await page.mouse.move(
      20 + ((turn * 37) % 480),
      bottom - 120 - ((turn * 17) % 90)
    );
    expect(await lair.getAttribute("data-grab")).toBe("true");
    await page.mouse.down();
    // The hand stays closed over empty space only while it holds a piece.
    await page.mouse.move(700, bottom - 350);
    expect(await lair.getAttribute("data-grab")).toBe("true");
  }).toPass({ intervals: [50], timeout: 20_000 });
  await page.mouse.up();
  await expect(async () => {
    await page.mouse.move(700 + (turn % 9), bottom - 350);
    turn += 1;
    expect(await lair.getAttribute("data-grab")).toBe("false");
  }).toPass({ timeout: 5000 });
});

test("the thieves in the hoard freeze while the dragon looks", async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() => {
    scrollTo({ top: document.body.scrollHeight, behavior: "instant" });
  });
  const hall = page.locator(".lair canvas");
  // They come one by one, and all of them start to fill their sacks.
  await expect(hall).toHaveAttribute("data-thieves", "fill fill fill", {
    timeout: 25_000,
  });
  await expect(hall).toHaveAttribute("data-thieves", "freeze freeze freeze", {
    timeout: 10_000,
  });
  // The eye closes again and the work goes on.
  await expect(hall).toHaveAttribute("data-thieves", "fill fill fill", {
    timeout: 10_000,
  });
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

test("a missing loader canvas context does not block the page", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const canvas = document.querySelector(".loader canvas");
      if (canvas) {
        Object.defineProperty(canvas, "getContext", {
          value: () => {
            document.documentElement.dataset.loaderContext = "unavailable";
            return null;
          },
        });
        observer.disconnect();
      }
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute(
    "data-loader-context",
    "unavailable"
  );
  await expect(page.locator('.walk[data-ready="true"]')).toBeAttached();
  await expect(page.locator(".loader")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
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

const gateOf = (page: Page, format: string) =>
  page.getByRole("button", {
    name: new RegExp(`^Gate to your engine, ${format}\\.`, "u"),
  });

test("a picked format sails to the gate and unpacks there", async ({
  page,
}) => {
  const errors = await open(page);
  await visit(page, "export");
  await expect(gateOf(page, "Godot 4")).toBeVisible();
  await page.getByRole("button", { name: "PNG", exact: true }).click();
  // The old goods stay until the ship has brought the new ones.
  await expect(gateOf(page, "Godot 4")).toBeVisible();
  await expect(gateOf(page, "PNG")).toBeVisible({ timeout: 30_000 });
  expect(errors).toEqual([]);
});

test("every export format changes what stands behind the gate", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await visit(page, "export");
  await expect(gateOf(page, "Godot 4")).toBeVisible();
  const seen = new Set([await settled(page)]);
  for (const format of ["PNG", "Sheet", "Aseprite"]) {
    // oxlint-disable-next-line no-await-in-loop
    await page.getByRole("button", { name: format, exact: true }).click();
    // oxlint-disable-next-line no-await-in-loop
    await expect(gateOf(page, format)).toBeVisible();
    if (format !== "PNG") {
      // oxlint-disable-next-line no-await-in-loop
      await expect(page.locator("#export .receipt")).toContainText(
        format === "Sheet" ? "JSON planned" : "Aseprite planned"
      );
    }
    // oxlint-disable-next-line no-await-in-loop
    seen.add(await settled(page));
  }
  expect(seen.size).toBe(4);
});

test("delivering again replaces the owl behind the gate", async ({ page }) => {
  await open(page);
  await visit(page, "export");
  const old = page.getByRole("button", {
    name: /The owl in it is out of date/u,
  });
  await expect(old).toBeVisible();
  await page.getByRole("button", { name: "Deliver again" }).click();
  // The order alone changes nothing there; the ship has to arrive first.
  await expect(old).toBeVisible();
  await expect(old).toHaveCount(0, { timeout: 30_000 });
  await expect(gateOf(page, "Godot 4")).toBeVisible();
  await page.getByRole("button", { name: "Change the owl" }).click();
  await expect(old).toBeVisible();
});

test("a delivered owl looks different, also without motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await visit(page, "export");
  await expect(gateOf(page, "Godot 4")).toBeVisible();
  const before = await settled(page);
  await page.getByRole("button", { name: "Deliver again" }).click();
  await expect.poll(async () => await pixels(page)).not.toBe(before);
});

test("the game behind the gate takes the keys only after a click", async ({
  page,
}) => {
  await open(page);
  await visit(page, "export");
  const game = gateOf(page, "Godot 4");
  const top = async () => await page.evaluate(() => scrollY);
  const start = await top();
  // By keyboard alone the page still scrolls until Enter starts the game.
  await game.focus();
  await page.keyboard.press("ArrowUp");
  await expect.poll(top).toBeLessThan(start);
  // A key scrolls the page smoothly, and the rest of it would move the page on.
  let last = start;
  await expect
    .poll(async () => {
      const moved = (await top()) - last;
      last += moved;
      return moved;
    })
    .toBe(0);
  await page.keyboard.press("Enter");
  await expect(game).toHaveAttribute("aria-pressed", "true");
  const before = await top();
  await page.keyboard.press("ArrowDown", { delay: 300 });
  await page.keyboard.press("Space");
  await expect(game).toBeFocused();
  expect(await top()).toBe(before);
  await page.keyboard.press("Escape");
  await expect(game).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("ArrowUp");
  await expect.poll(top).toBeLessThan(before);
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

test("every flying clip has twelve frames of one single body", async ({
  page,
}) => {
  await open(page);
  // The sheet starts with two rows per owl, at rest and in flight; nine more
  // clips of each follow.
  const faults = await page.evaluate(async () => {
    const response = await fetch("/art/world/owls.webp");
    const image = await createImageBitmap(await response.blob());
    const { width, height } = image;
    const context = new OffscreenCanvas(width, height).getContext("2d");
    if (!context || width !== 768 || height !== 44 * 64) {
      return [`${width} × ${height}`];
    }
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, width, height);
    const isInk = (x: number, y: number) =>
      (data[(y * width + x) * 4 + 3] ?? 0) > 0;
    /** Number of separate pieces in one cell. */
    const bodies = (left: number, top: number) => {
      const seen = new Set<number>();
      let count = 0;
      for (let start = 0; start < 4096; start += 1) {
        if (
          seen.has(start) ||
          !isInk(left + (start % 64), top + Math.floor(start / 64))
        ) {
          continue;
        }
        count += 1;
        const queue = [start];
        seen.add(start);
        for (const at of queue) {
          for (let near = 0; near < 9; near += 1) {
            const x = (at % 64) + (near % 3) - 1;
            const y = Math.floor(at / 64) + Math.floor(near / 3) - 1;
            const next = y * 64 + x;
            if (
              x >= 0 &&
              x < 64 &&
              y >= 0 &&
              y < 64 &&
              !seen.has(next) &&
              isInk(left + x, top + y)
            ) {
              seen.add(next);
              queue.push(next);
            }
          }
        }
      }
      return count;
    };
    const wrong: string[] = [];
    for (let row = 1; row < 44; row += row < 7 ? 2 : 1) {
      for (let frame = 0; frame < 12; frame += 1) {
        const count = bodies(frame * 64, row * 64);
        if (count !== 1) {
          wrong.push(`row ${row}, frame ${frame + 1}: ${count}`);
        }
      }
    }
    return wrong;
  });
  expect(faults).toEqual([]);
  await visit(page, "flight");
  const flight = page.locator("#flight");
  for (const name of ["Glide", "Loop", "Roll", "Land", "Take off", "Hoot"]) {
    // oxlint-disable-next-line no-await-in-loop
    await flight.getByRole("button", { name, exact: true }).click();
    // oxlint-disable-next-line no-await-in-loop
    await expect(flight.locator(".film button")).toHaveCount(12);
    // oxlint-disable-next-line no-await-in-loop
    await expect(flight.locator('.film [data-running="true"]')).toHaveCount(1);
  }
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
  await workshop.getByRole("button", { name: "Scarf", exact: true }).click();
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

test("wiping the frozen mirror turns the picture into true pixels", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = await open(page);
  await visit(page, "grid");
  const colours = async () => {
    const text = await page.locator("#grid dd").first().textContent();
    return Number((text ?? "").replaceAll(",", ""));
  };
  await expect.poll(colours).toBeGreaterThan(5000);
  // The glass stands right of the wizard. Five strokes clear most of it, and
  // the rest falls off by itself.
  for (const y of [170, 250, 330, 410, 490, 540]) {
    // oxlint-disable-next-line no-await-in-loop
    await page.mouse.move(770, y, { steps: 4 });
    // oxlint-disable-next-line no-await-in-loop
    await page.mouse.move(1190, y, { steps: 16 });
  }
  await expect.poll(colours).toBeLessThan(64);
  await expect(page.locator("#grid dl")).toContainText("64 × 64");
  // The keyboard reaches the picture as it came, and the finished sprite.
  const picture = page.getByRole("button", { name: "Source", exact: true });
  await picture.focus();
  await page.keyboard.press("Enter");
  await expect.poll(colours).toBeGreaterThan(5000);
  await page.getByRole("button", { name: "Prepared", exact: true }).click();
  await expect.poll(colours).toBeLessThan(64);
  expect(errors).toEqual([]);
});

test("an outfit stays on the owl at the later stops", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const read = async (selector: string) =>
    await page
      .locator(selector)
      .first()
      .evaluate((node) =>
        node instanceof HTMLCanvasElement ? node.toDataURL() : ""
      );
  const stops = [
    ["flight", "#flight .film button:nth-child(5) canvas:last-child"],
    // Here the owl itself works the machine, on the map.
    ["batch", ".map-front canvas"],
  ] as const;
  const seen: string[] = [];
  for (const name of ["Goggles", "Lantern"]) {
    // oxlint-disable-next-line no-await-in-loop
    await visit(page, "change");
    // oxlint-disable-next-line no-await-in-loop
    await page
      .locator("#change")
      .getByRole("button", { name, exact: true })
      .click();
    for (const [stop, canvas] of stops) {
      // oxlint-disable-next-line no-await-in-loop
      await visit(page, stop);
      // oxlint-disable-next-line no-await-in-loop
      await expect
        .poll(async () => {
          const url = await read(canvas);
          return url.length > 900 && !seen.includes(url);
        })
        .toBe(true);
      // oxlint-disable-next-line no-await-in-loop
      seen.push(await read(canvas));
    }
  }
  expect(new Set(seen).size).toBe(4);
});

/** Whether a place of the first screen, in map pixels, is still only grass. */
async function isGrass(page: Page, x: number, y: number) {
  return await page.locator(".map-back canvas").evaluate(
    (canvas, [left = 0, top = 0]) => {
      const data =
        canvas instanceof HTMLCanvasElement
          ? [
              ...(canvas.getContext("2d")?.getImageData(left, top, 12, 12)
                .data ?? []),
            ]
          : [];
      let green = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [red = 0, leaf = 0, blue = 0] = data.slice(i, i + 3);
        green += leaf > red && leaf > blue ? 1 : 0;
      }
      return green > 130;
    },
    [x, y]
  );
}

/** The first screen the moment its loader has gone. */
async function begin(page: Page) {
  await page.setViewportSize({ width: 1728, height: 1290 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator('.walk[data-ready="true"]')).toBeAttached();
  // Observe the first uncovered frame before the pencil starts drawing.
  await page.waitForFunction(() => !document.querySelector(".loader"), null, {
    polling: "raf",
    timeout: 5000,
  });
  return errors;
}

test("the world opens under the mouse, far from the road, and stays", async ({
  page,
}) => {
  const errors = await begin(page);
  // Three CSS pixels are one of the map: the roof of the mill, and the lake.
  const roof = async () => await isGrass(page, 130, 70);
  const lake = async () => await isGrass(page, 480, 215);
  await page.mouse.move(700, 900);
  expect(await roof()).toBe(true);
  // Two events only: the way between them has to open as well.
  await page.mouse.move(120, 220);
  await page.mouse.move(700, 220);
  await expect.poll(roof).toBe(false);
  expect(await lake()).toBe(true);
  await page.mouse.move(900, 1000);
  await page.waitForTimeout(1500);
  expect(await roof()).toBe(false);
  await page.mouse.click(1440, 650);
  await expect.poll(lake).toBe(false);
  // Coming back from further down shows the same place.
  await visit(page, "colours");
  await expect(page.locator("#colours")).toHaveClass(/is-here/u);
  await page.evaluate(() => {
    scrollTo({ top: 0, behavior: "instant" });
  });
  await expect.poll(roof, { timeout: 10_000 }).toBe(false);
  expect(errors).toEqual([]);
});

test("the pencil opens the world without a pointer", async ({ page }) => {
  test.slow();

  const errors = await begin(page);
  const bridge = async () => await isGrass(page, 375, 150);
  const mill = async () => await isGrass(page, 130, 70);
  const road = async () => await isGrass(page, 260, 400);
  expect(await bridge()).toBe(true);
  // What is around the wizard comes first, the rest follows by itself.
  await expect.poll(bridge, { timeout: 15_000 }).toBe(false);
  expect(await mill()).toBe(true);
  await expect.poll(mill, { timeout: 40_000 }).toBe(false);
  await expect.poll(road, { timeout: 40_000 }).toBe(false);
  expect(errors).toEqual([]);
});

test("eight spell sheets and their held frames reach the arena", async ({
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
    "Meteor fall",
    "Ice lotus",
    "Clock rift",
    "Moth storm",
  ]) {
    // oxlint-disable-next-line no-await-in-loop
    await panel.getByRole("button", { name, exact: true }).click();
    // oxlint-disable-next-line no-await-in-loop
    pictures.add(await settled(page));
  }
  expect(pictures.size).toBe(8);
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

test("the notice board points at its pieces and leads to their stops", async ({
  page,
}) => {
  await open(page);
  await visit(page, "plan");
  await expect(page.locator("#plan .card")).toHaveCount(7);
  const kilns = page.locator('#plan a[href="#jobs"]');
  await expect(kilns).toBeVisible();
  await kilns.hover();
  await expect(page.locator("#plan output")).toHaveText("Dragonet");
  // The words of the story light up with their card.
  await expect(
    page.getByRole("button", { name: "four kilns" })
  ).toHaveAttribute("data-open", "true");
  await kilns.click();
  await expect(page).toHaveURL(/#jobs$/u);
});

test("an owl in the tree can be chosen on the map itself", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await visit(page, "familiar");
  const owlet = page.getByRole("button", { name: /^Grey owlet/u });
  await expect(async () => {
    // The lower right hollow, once the walk has come to rest.
    await page.mouse.click(1335, 610);
    await expect(owlet).toHaveAttribute("aria-pressed", "true", {
      timeout: 400,
    });
  }).toPass();
});

test("the flight crosses four lands and comes down in the marsh", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const fly = async (share: number) => {
    await page.evaluate((screens) => {
      const section = document.querySelector("#flight");
      const top = (section?.getBoundingClientRect().top ?? 0) + scrollY;
      scrollTo({ top: top + innerHeight * screens, behavior: "instant" });
    }, share);
    return await settled(page);
  };
  const lands = [
    await fly(0.6),
    await fly(1.4),
    await fly(2.2),
    await fly(2.9),
  ];
  expect(new Set(lands).size).toBe(4);
  await visit(page, "tiles");
  await expect(page.locator(".zone-name")).toHaveText("Moonmarsh");
});

test("a clip of the owl moves the sky beside it, and the next one lets go", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await visit(page, "flight");
  await settled(page);
  // The right edge of the sky: the owl itself never gets there.
  const beside = async () =>
    await page.locator(".map-front canvas").evaluate((canvas) => {
      const copy = document.createElement("canvas");
      if (!(canvas instanceof HTMLCanvasElement)) {
        return "";
      }
      const left = Math.round(canvas.width * 0.8);
      copy.width = canvas.width - left;
      copy.height = Math.round(canvas.height * 0.6);
      copy.getContext("2d")?.drawImage(canvas, -left, 0);
      return copy.toDataURL();
    });
  // By keyboard: the sky leans after a mouse on its way to the button.
  const press = async (name: string) => {
    await page
      .locator("#flight")
      .getByRole("button", { name, exact: true })
      .press("Enter");
  };
  const calm = await beside();
  // The balloon comes for its letter, the mill island to be frozen.
  await press("Carry");
  await expect.poll(beside).not.toBe(calm);
  const delivered = await beside();
  await press("Ice cast");
  await expect.poll(beside).not.toBe(delivered);
  await press("Fly");
  await expect.poll(beside).toBe(calm);
});
