import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { openJob } from "../../../../../apps/desktop/tests/jobs-ui-helpers";
import { test } from "../../harness";
import {
  judge,
  launchAudit,
  mark,
  playbackRate,
  record,
  startProbe,
  stopProbe,
} from "./probe";
import type { Audit } from "./probe";

/**
 * Interrupt every overlay halfway. Slow runs use the DevTools animation
 * playback rate (0.1, a 120ms animation takes 1.2s) so 30% / 70% are exact;
 * full-speed runs repeat the same input at real timing.
 */

interface Overlay {
  name: string;
  popup: string;
  open: () => Promise<void>;
  close: () => Promise<void>;
  /** Present when the overlay has a trigger focus should return to. */
  trigger?: Locator;
}

async function tap(page: Page, target: Locator) {
  const box = await target.boundingBox();
  if (box === null) {
    throw new Error("target has no box");
  }
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

async function settle(page: Page, popup: string) {
  await expect
    .poll(
      async () =>
        await page.evaluate((sel) => {
          const el = document.querySelector(sel);
          if (el === null) {
            return "gone";
          }
          return el.getAnimations().length === 0 ? "still" : "moving";
        }, popup)
    )
    .not.toBe("moving");
}

async function closeWhileOpening(
  a: Audit,
  o: Overlay,
  rate: number,
  fraction: number
) {
  const { page } = a;
  await playbackRate(a, rate);
  const label = `${o.name}-close-at-${Math.round(fraction * 100)}-rate-${rate}`;
  await startProbe(page, o.popup);
  await mark(page, "open");
  await o.open();
  await page.waitForTimeout(Math.max(0, 120 / rate) * fraction);
  await mark(page, "interrupt");
  await o.close();
  await page.waitForTimeout(1600 / Math.max(rate, 0.1) / 10 + 200);
  await settle(page, o.popup);
  const samples = await stopProbe(page);
  const gone = await page.locator(o.popup).count();
  const focus =
    o.trigger === undefined
      ? undefined
      : await o.trigger.evaluate((el) => el === document.activeElement);
  const verdict = judge(samples, "interrupt", "closing");
  record(label, samples, {
    ...verdict,
    closed: gone === 0,
    focusOnTrigger: focus,
  });
  await playbackRate(a, 1);
  return { verdict, closed: gone === 0, focus };
}

async function openWhileClosing(a: Audit, o: Overlay, rate: number) {
  const { page } = a;
  await playbackRate(a, rate);
  await o.open();
  await page.locator(o.popup).waitFor();
  await settle(page, o.popup);
  const label = `${o.name}-reopen-at-50-rate-${rate}`;
  await startProbe(page, o.popup);
  await o.close();
  await page.waitForTimeout((120 / rate) * 0.5);
  await mark(page, "interrupt");
  await o.open();
  await page.waitForTimeout(1600 / Math.max(rate, 0.1) / 10 + 200);
  await settle(page, o.popup);
  const samples = await stopProbe(page);
  const verdict = judge(samples, "interrupt", "opening");
  const open = await page.locator(o.popup).count();
  record(label, samples, { ...verdict, open: open > 0 });
  await playbackRate(a, 1);
  await o.close();
  await settle(page, o.popup);
  await expect(page.locator(o.popup)).toHaveCount(0);
  return { verdict, open: open > 0 };
}

/** Click something behind the overlay while it closes; the click must land. */
async function clickBehindWhileClosing(
  a: Audit,
  o: Overlay,
  rate: number,
  behind: Locator,
  landed: () => Promise<boolean>
) {
  const { page } = a;
  // Measured first: a modal overlay hides the page from the accessibility tree.
  const box = await behind.boundingBox();
  if (box === null) {
    throw new Error("behind target has no box");
  }
  await o.open();
  await page.locator(o.popup).waitFor();
  await settle(page, o.popup);
  await playbackRate(a, rate);
  const label = `${o.name}-click-behind-rate-${rate}`;
  await startProbe(page, o.popup);
  await o.close();
  await page.waitForTimeout((120 / rate) * 0.3);
  await mark(page, "click");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(1600 / Math.max(rate, 0.1) / 10 + 200);
  const samples = await stopProbe(page);
  await page.screenshot({ path: test.info().outputPath(`${label}.png`) });
  const ok = await landed();
  const after = await page.evaluate((sel) => {
    const blocked = document.querySelectorAll("[inert], [aria-hidden='true']");
    return {
      popupStillThere: document.querySelector(sel) !== null,
      inertOrHidden: blocked.length,
    };
  }, o.popup);
  record(label, samples, { clickLanded: ok, ...after });
  await playbackRate(a, 1);
  return ok;
}

async function createProject(a: Audit) {
  const { page } = a;
  await a.pickPath(a.projectFolder);
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Project name" })
    .fill("Ormancı Platformer — Kuzey Kalesi");
  await page.getByRole("button", { name: "Choose folder" }).click();
  await page.getByRole("button", { name: "Create Project" }).click();
  await expect(page.getByText("Writable", { exact: true })).toBeVisible();
}

function quitDialog(page: Page): Overlay {
  return {
    name: "quit-confirmation",
    popup: '[data-slot="alert-dialog-content"]',
    open: async () => {
      await page.evaluate(() => {
        const channel = new MessageChannel();
        window.postMessage(
          {
            type: "app:confirm-quit",
            impact: {
              projectName: "Ormancı Platformer — Kuzey Kalesi",
              // An idle project without drafts closes without a dialog.
              activeJobIds: ["243a6476-6c89-483a-b850-7823c1338dbe"],
            },
          },
          "*",
          [channel.port2]
        );
      });
    },
    close: async () => {
      await page.keyboard.press("Escape");
    },
  };
}

test("overlays turn around halfway instead of jumping", async () => {
  const a = await launchAudit();
  const { page } = a;
  const out: Record<string, unknown> = {};
  try {
    await createProject(a);
    await page.getByRole("tab", { name: "Generate", exact: true }).click();

    const switcher = page.getByRole("button", { name: "Project switcher" });
    const menu: Overlay = {
      name: "project-switcher-menu",
      popup: '[data-slot="dropdown-menu-content"]',
      trigger: switcher,
      open: async () => {
        await tap(page, switcher);
      },
      close: async () => {
        await page.keyboard.press("Escape");
      },
    };
    const capability = page.getByRole("button", { name: "What's sent" });
    const popover: Overlay = {
      name: "capability-popover",
      popup: '[data-slot="popover-content"]',
      trigger: capability,
      open: async () => {
        await tap(page, capability);
      },
      close: async () => {
        await page.keyboard.press("Escape");
      },
    };
    const quit = quitDialog(page);

    for (const o of [menu, popover, quit]) {
      for (const [rate, fraction] of [
        [0.1, 0.3],
        [0.1, 0.7],
        [1, 0.3],
        [1, 0.7],
      ] as const) {
        out[`${o.name} close@${fraction} rate ${rate}`] =
          // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
          await closeWhileOpening(a, o, rate, fraction);
      }
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      out[`${o.name} reopen@0.5 rate 0.1`] = await openWhileClosing(a, o, 0.1);
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      out[`${o.name} reopen@0.5 rate 1`] = await openWhileClosing(a, o, 1);
    }

    // Toggle five times inside a second: ends in the state of the last click.
    for (const o of [menu, popover]) {
      const { trigger } = o;
      if (trigger === undefined) {
        throw new TypeError("overlay has no trigger");
      }
      for (let i = 0; i < 5; i += 1) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
        await tap(page, trigger);
        // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
        await page.waitForTimeout(150);
      }
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      await settle(page, o.popup);
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      const open = await page.locator(o.popup).count();
      out[`${o.name} toggle x5`] = { endsOpen: open > 0 };
      record(`${o.name}-toggle-x5`, [], { endsOpen: open > 0 });
      if (open > 0) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
        await page.keyboard.press("Escape");
        // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
        await settle(page, o.popup);
      }
    }

    // Click behind while closing: the Jobs tab sits behind every overlay.
    const jobsTab = page.getByRole("tab", { name: "Jobs", exact: true });
    const generateTab = page.getByRole("tab", {
      name: "Generate",
      exact: true,
    });
    for (const rate of [0.1, 1]) {
      for (const o of [quit, menu, popover]) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
        await generateTab.click();
        // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
        await expect(generateTab).toHaveAttribute("aria-selected", "true");
        out[`${o.name} click-behind rate ${rate}`] = {
          // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
          landed: await clickBehindWhileClosing(
            a,
            o,
            rate,
            jobsTab,
            async () =>
              await page.evaluate(() =>
                [...document.querySelectorAll("[role=tab]")].some(
                  (tab) =>
                    tab.textContent?.trim().startsWith("Jobs") &&
                    tab.getAttribute("aria-selected") === "true"
                )
              )
          ),
        };
        // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
        await settle(page, o.popup);
      }
    }

    // Third tab before the second settles: Generate → Jobs → Library.
    await generateTab.click();
    const libraryTab = page.getByRole("tab", { name: "Library", exact: true });
    await tap(page, jobsTab);
    await tap(page, libraryTab);
    await tap(page, generateTab);
    await tap(page, jobsTab);
    await tap(page, libraryTab);
    await page.waitForTimeout(300);
    out["workspace tabs x5"] = {
      endsOnLibrary:
        (await libraryTab.getAttribute("aria-selected")) === "true",
    };

    // Reduced motion: overlays appear and leave with no motion at all.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await generateTab.click();
    out["project-switcher-menu reduced close@0.3"] = await closeWhileOpening(
      a,
      { ...menu, name: "project-switcher-menu-reduced" },
      1,
      0.3
    );
    out["quit reduced close@0.3"] = await closeWhileOpening(
      a,
      { ...quit, name: "quit-confirmation-reduced" },
      1,
      0.3
    );
    await page.emulateMedia({ reducedMotion: "no-preference" });

    // Cancel job dialog while a request is in flight (fake Codex holds it).
    for (let n = 1; n <= 4; n += 1) {
      a.plan(n, "pending");
    }
    await generateTab.click();
    await page.getByLabel("Prompt", { exact: true }).fill("Knight idle");
    await page
      .getByRole("button", { name: /^Generate [1-4] candidates?$/u })
      .click();
    await openJob(page, "Knight idle");
    const cancel = page.getByRole("button", { name: "Cancel job" });
    await expect(cancel).toBeVisible();
    const cancelDialog: Overlay = {
      name: "cancel-job-dialog-in-flight",
      popup: '[data-slot="alert-dialog-content"]',
      trigger: cancel,
      open: async () => {
        await tap(page, cancel);
      },
      close: async () => {
        await page.keyboard.press("Escape");
      },
    };
    for (const [rate, fraction] of [
      [0.1, 0.3],
      [0.1, 0.7],
      [1, 0.3],
    ] as const) {
      out[`cancel-job close@${fraction} rate ${rate}`] =
        // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
        await closeWhileOpening(a, cancelDialog, rate, fraction);
    }
    out["cancel-job reopen@0.5 rate 0.1"] = await openWhileClosing(
      a,
      cancelDialog,
      0.1
    );
    for (let n = 1; n <= 4; n += 1) {
      a.release(n);
    }
  } finally {
    record("summary", [], out);
    console.log(JSON.stringify(out, null, 1));
    await a.close();
  }
});
