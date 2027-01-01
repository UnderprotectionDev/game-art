import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

export async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  await expect
    .poll(
      async () => {
        if (
          await target.evaluate((element) => element === document.activeElement)
        ) {
          return true;
        }
        await page.keyboard.press("Tab");
        return false;
      },
      { intervals: [30], message: `Tab should reach ${target.toString()}` }
    )
    .toBe(true);
}

/** Jobs rail row for the job whose prompt starts with `title`. */
export function jobRow(page: Page, title: string | RegExp) {
  return page
    .getByRole("navigation", { name: "Generation jobs" })
    .locator(".jobs-rail-row", { hasText: title });
}

/** Short rail status, e.g. "2 to review", "4/4 done", "1 failed", "cancelled". */
export function jobStatus(page: Page, title: string | RegExp) {
  return jobRow(page, title).locator(".jobs-rail-status");
}

export async function showJobHistory(page: Page) {
  await page
    .getByRole("navigation", { name: "Generation jobs" })
    .getByRole("button", { name: /^All/u })
    .click();
}

/** Opens the Jobs view and the job detail for `title`. */
export async function openJob(page: Page, title: string | RegExp) {
  await page.getByRole("tab", { name: "Jobs", exact: true }).click();
  await showJobHistory(page);
  await jobRow(page, title).first().click();
  await expect(page.getByRole("region", { name: "Slots" })).toBeVisible();
}

/** Slot card in the job detail or review tray. */
export function slotCard(page: Page, ordinal: number) {
  return page.getByRole("button", {
    name: new RegExp(`^Slot ${ordinal}(?: · Approved · .+)?$`, "u"),
  });
}

/** The selected slot's inspector facts. */
export function slotFacts(page: Page): Locator {
  return page.getByRole("list", { name: "Slot facts" });
}

/** Opens the single review of the selected slot's Candidate. */
export async function reviewSelected(page: Page) {
  await page.getByRole("button", { name: /^(?:Review|View) C-/u }).click();
  const single = page.getByRole("button", { name: "Single", exact: true });
  if ((await single.getAttribute("aria-pressed")) === "false") {
    await single.click();
  }
}

/** The approval trigger of the reviewed or compared Candidate. */
export function approveButton(page: Page) {
  return page.getByRole("button", { name: /^Keep C-/u });
}

export async function reviewedResultId(page: Page) {
  const id = await page
    .getByRole("region", { name: "Candidate review" })
    .getAttribute("data-result-id");
  if (id === null) {
    throw new Error("No Candidate is selected for review");
  }
  return id;
}

/** Approves the reviewed Candidate through the approval dialog and returns
 * the dialog so callers can inspect the saved state. */
export async function approveReviewed(page: Page, timeout = 20_000) {
  const approve = approveButton(page);
  await expect(approve).toBeEnabled({ timeout });
  await approve.click();
  const dialog = page.getByRole("dialog", { name: "Approve new Asset" });
  await dialog.getByLabel("Asset name").fill("Asset test");
  await dialog.getByRole("button", { name: "Approve new Asset" }).click();
  await expect(dialog.getByText("Approved", { exact: true })).toBeVisible();
  return dialog;
}

/** Runs UI steps one after another; each step depends on the previous view. */
export async function inSequence<T>(
  items: readonly T[],
  step: (item: T) => Promise<void>
): Promise<void> {
  const [first, ...rest] = items;
  if (items.length === 0 || first === undefined) {
    return;
  }
  await step(first);
  await inSequence(rest, step);
}

/** Device pixels drawn for each image pixel; both axes must agree. */
export async function drawnScale(
  image: Locator,
  width: number,
  height = width
) {
  const drawn = await image.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return {
      width: box.width * window.devicePixelRatio,
      height: box.height * window.devicePixelRatio,
    };
  });
  const scale = drawn.width / width;
  expect(drawn.height / height).toBeCloseTo(scale, 2);
  return scale;
}
