import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("static skeleton is readable without JavaScript and accessible", async ({
  browser,
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "GameArtCraft" })
  ).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL: "http://127.0.0.1:4173",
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
