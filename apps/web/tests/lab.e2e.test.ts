import { readdirSync } from "node:fs";

import { expect, test } from "@playwright/test";

test("every Lab demo is linked and prerendered without JavaScript", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  try {
    await page.goto("/lab/");
    const demos = readdirSync(
      new URL("../src/features/lab/demos/", import.meta.url)
    )
      .filter((file) => file.endsWith(".lab.tsx"))
      .map((file) => `/lab/${file.slice(0, -".lab.tsx".length)}`);
    const links = await page
      .getByRole("main")
      .getByRole("link")
      .evaluateAll((items) => items.map((item) => item.getAttribute("href")));
    expect(links).toHaveLength(demos.length);
    expect(new Set(links)).toEqual(new Set(demos));
    await Promise.all(
      demos.map(async (path) => {
        const response = await page.request.get(`${path}/`);
        expect(response.ok(), path).toBe(true);
        expect(await response.text(), path).toContain(" · Lab</title>");
      })
    );
  } finally {
    await page.close();
  }
});

test("a demo loads on demand and Replay resets its controls", async ({
  page,
}) => {
  await page.goto("/lab/");
  await page
    .getByRole("main")
    .getByRole("link", { name: /AutoAdvanceTabs/u })
    .click();
  await expect(page).toHaveTitle("AutoAdvanceTabs · Lab");
  const tabs = page.getByRole("tab");
  await expect(tabs).toHaveCount(2);
  await page.getByRole("radio", { name: "4" }).check();
  await expect(tabs).toHaveCount(4);
  await page.getByRole("button", { name: "Replay" }).click();
  await expect(tabs).toHaveCount(2);
});
