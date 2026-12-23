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
    });
    try {
      const staticPage = await context.newPage();
      await staticPage.goto(path);
      await expect(staticPage.getByRole("heading", { level: 1 })).toBeVisible();
      await staticPage.locator(".night-action").click();
      await expect(
        staticPage.getByRole("heading", { name: "Every game starts empty." })
      ).toBeVisible();
    } finally {
      await context.close();
    }
  });
}
