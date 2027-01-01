import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// The home page is checked stop by stop in world.e2e.test.ts.
for (const path of ["/downloads/", "/404/"]) {
  test(`${path} is readable without JavaScript, accessible and leads home`, async ({
    browser,
    page,
    baseURL,
  }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const accessibility = await new AxeBuilder({ page }).analyze();
    expect(accessibility.violations).toEqual([]);
    const context = await browser.newContext({
      javaScriptEnabled: false,
      baseURL,
      viewport: { width: 390, height: 844 },
    });
    try {
      const staticPage = await context.newPage();
      await staticPage.goto(path);
      await expect(staticPage.getByRole("heading", { level: 1 })).toBeVisible();
      const action = staticPage.locator(".night-action");
      await expect(action).toHaveCSS("background-color", "rgb(255, 123, 56)");
      await expect(action).toBeInViewport();
      // Allow growth over the 99 KiB production baseline while catching a
      // second copy of the full desktop theme on either small page.
      const styles = await staticPage
        .locator('link[rel="stylesheet"]')
        .evaluateAll((links: HTMLLinkElement[]) =>
          links.map((link) => link.href)
        );
      const sheets = await Promise.all(
        styles.map(async (url) => {
          const response = await staticPage.request.get(url);
          expect(response.ok()).toBe(true);
          return await response.body();
        })
      );
      const bytes = sheets.reduce((total, sheet) => total + sheet.length, 0);
      expect(bytes).toBeGreaterThan(0);
      expect(bytes).toBeLessThan(128 * 1024);
      await action.click();
      await expect(
        staticPage.getByRole("heading", { name: "Every game starts empty." })
      ).toBeVisible();
    } finally {
      await context.close();
    }
  });
}

test.describe("small touch screen", () => {
  test.use({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 320, height: 568 },
  });

  test("the board links fit the screen and respond to touch", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/#plan");
    await expect(page.locator(".loader")).toHaveCount(0);
    await expect(page.locator('.overlay[data-live="true"]')).toBeAttached();
    const card = page.getByRole("link", { name: "Marsh tiles" });
    await expect(card).toBeInViewport({ ratio: 1 });
    await card.tap();
    await expect(page.locator("#tiles")).toHaveClass(/is-here/u);
  });

  test("the static tour has working links and explains availability", async ({
    browser,
    baseURL,
  }) => {
    const page = await browser.newPage({
      baseURL,
      isMobile: true,
      hasTouch: true,
      javaScriptEnabled: false,
      viewport: { width: 320, height: 568 },
    });
    try {
      await page.goto("/");
      await expect(page.getByRole("button")).toHaveCount(0);
      await expect(page.getByText(/demo uses prepared art/u)).toBeVisible();
      await expect(page.locator(".panel-note:visible")).toHaveCount(13);
      const heights = await page
        .locator(".beat")
        .evaluateAll((sections) =>
          sections.map((section) => section.clientHeight)
        );
      expect(Math.max(...heights)).toBeLessThan(568);
      const broken = await page
        .locator("a:visible, h2:visible, .panel-note:visible")
        .evaluateAll((nodes) =>
          nodes
            .filter((node) => {
              const rect = node.getBoundingClientRect();
              const href = node.getAttribute("href");
              return (
                rect.left < -1 ||
                rect.right > innerWidth + 1 ||
                (href !== null &&
                  href.startsWith("#") &&
                  !document.querySelector(href))
              );
            })
            .map((node) => node.textContent)
        );
      expect(broken).toEqual([]);
      await page.getByRole("link", { name: "Marsh tiles" }).tap();
      await expect(page.locator("#tiles-title")).toBeInViewport();
      await page.getByRole("link", { name: "Downloads", exact: true }).tap();
      await expect(
        page.getByText(/Apple silicon Macs is not available yet/u)
      ).toBeVisible();
      await expect(page.getByText(/ChatGPT account and Codex/u)).toBeVisible();
      await expect(page.locator("a[download]")).toHaveCount(0);
      await page.getByRole("link", { name: "Walk the world" }).tap();
      await expect(page).toHaveURL("/");
    } finally {
      await page.close();
    }
  });
});
