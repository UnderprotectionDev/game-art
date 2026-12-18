import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("static skeleton is readable without JavaScript and accessible", async ({
  browser,
  page,
  baseURL,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "GameArtCraft" })
  ).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL,
  });
  try {
    const staticPage = await context.newPage();
    await staticPage.goto("/");
    await expect(
      staticPage.getByRole("heading", { name: "GameArtCraft" })
    ).toBeVisible();
  } finally {
    await context.close();
  }
});
