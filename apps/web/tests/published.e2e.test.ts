import { readdirSync } from "node:fs";

import { expect, test } from "@playwright/test";

test("the published files hold nothing of the Lab", () => {
  const site = new URL("../dist/client/", import.meta.url);
  const folders = readdirSync(site);
  expect(folders).toContain("index.html");
  expect(folders).not.toContain("lab");
  expect(folders).not.toContain("lab-refs");
  // The content hash is random text, so only the name before it counts.
  const names = readdirSync(new URL("assets/", site)).map((file) =>
    file.replace(/-[\w-]{8}\.\w+$/u, "")
  );
  expect(names).toContain("index");
  expect(names.filter((name) => name.includes("lab"))).toEqual([]);
});

test("the 404 game asks no other site for anything", async ({
  page,
  baseURL,
}) => {
  const foreign: string[] = [];
  page.on("request", (request) => {
    const { origin, protocol } = new URL(request.url());
    if (protocol.startsWith("http") && origin !== baseURL) {
      foreign.push(request.url());
    }
  });
  await page.goto("/404/");
  await expect(page.locator(".night-game canvas")).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(foreign).toEqual([]);
});
