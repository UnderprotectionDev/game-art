import { existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  jobStatus,
  openJob,
  slotCard,
} from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, test, launchApp } from "../harness";
import type { Session } from "../harness";
import { requests } from "./mvp-journey-helpers";

async function startJob(s: Session, prompt: string, count: number) {
  const { page } = s;
  await s.pickPath(s.projectFolder);
  await activate(
    page.getByRole("button", { name: "Create project", exact: true })
  );
  await page.getByRole("textbox", { name: "Project name" }).fill("Unsent");
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await expect(page.getByText("Writable", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await page.getByLabel("Prompt", { exact: true }).fill(prompt);
  await page.getByLabel("Candidate count (1–4)").fill(String(count));
  await activate(
    page.getByRole("button", {
      name: `Generate ${count} candidates`,
      exact: true,
    })
  );
  await openJob(page, prompt);
}

const resume = (page: Page, count: number) =>
  page.getByRole("button", { name: `Continue · send ${count} requests` });

async function closeWithWaitingSlots(disable: boolean) {
  const s = await launchApp({ codex: "fake" });
  const { page } = s;
  const prompt = "Knight on a lost connection";
  const signIn = (email: string) => {
    writeFileSync(resolve(s.root, "codex-home/account"), email);
  };
  try {
    signIn("a@example.invalid");
    s.plan(1, "pending");
    await startJob(s, prompt, 4);
    await expect
      .poll(() => existsSync(resolve(s.root, "codex-home/count")))
      .toBe(true);
    signIn("b@example.invalid");
    s.release(1);

    await expect(jobStatus(page, prompt)).toHaveText("3 waiting", {
      timeout: 20_000,
    });
    await expect(slotCard(page, 1).locator("img")).toBeVisible();
    await expect(page.getByText("3 slots were not sent")).toBeVisible();
    await expect(resume(page, 3)).toBeDisabled();
    await expect(page.getByRole("button", { name: /^Retry S/u })).toHaveCount(
      0
    );
    expect(requests(s)).toBe("1");
    await s.capture("three-slots-not-sent");

    // Nothing is lost by closing, so nothing is asked.
    await activate(page.getByRole("button", { name: "Project switcher" }));
    await activate(page.getByRole("menuitem", { name: "Close Project" }));
    await s.pickPath(s.projectFolder);
    await activate(
      page.getByRole("button", { name: "Open project…", exact: true })
    );
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    await openJob(page, prompt);
    await expect(page.getByText("3 slots were not sent")).toBeVisible();
    expect(requests(s)).toBe("1");
    await s.capture("still-waiting-after-reopening");

    signIn("a@example.invalid");
    await activate(
      page.getByRole("button", { name: "AI Connection", exact: true })
    );
    const connection = page.getByRole("region", {
      name: "AI Connection",
      exact: true,
    });
    if (disable) {
      const toggle = connection.getByRole("switch", { name: "Enable Codex" });
      await activate(toggle);
      await expect(toggle).toHaveAttribute("aria-checked", "false");
      await activate(toggle);
      await expect(toggle).toHaveAttribute("aria-checked", "true");
      await activate(page.getByRole("button", { name: /^Back to/u }));
      await expect(page.getByText(/slots were not sent/u)).toHaveCount(0);
      await expect(resume(page, 3)).toHaveCount(0);
      expect(requests(s)).toBe("1");
      await s.capture("unsent-slots-cancelled");
      return;
    }
    await activate(
      connection.getByRole("button", { name: "Recheck", exact: true })
    );
    await activate(page.getByRole("button", { name: /^Back to/u }));
    await expect(resume(page, 3)).toBeEnabled({ timeout: 20_000 });
    expect(requests(s)).toBe("1");
    await s.capture("connection-back-awaits-continue");

    await activate(resume(page, 3));
    await expect(jobStatus(page, prompt)).toHaveText("4 to review", {
      timeout: 30_000,
    });
    await expect(page.getByText(/not sent/u)).toHaveCount(0);
    expect(requests(s)).toBe("4");
    await s.capture("one-continue-finished-the-job");
    s.note("One request before the loss, three after one Continue.");
  } finally {
    await s.close();
  }
}

test("a connection lost during a job leaves unsent slots waiting for one Continue", async () => {
  await closeWithWaitingSlots(false);
});

test("turning Codex off cancels paused slots after reopening", async () => {
  await closeWithWaitingSlots(true);
});

test("Continue stays available after another process reopened the usage limit", async () => {
  const s = await launchApp({ codex: "fake" });
  const { page } = s;
  const prompt = "Knight on a shared journal";
  try {
    s.plan(1, "image-limit");
    await startJob(s, prompt, 3);
    await expect(
      page.getByRole("button", { name: "Recheck", exact: true })
    ).toBeVisible({ timeout: 20_000 });
    await s.capture("stopped-at-the-limit");

    // What a second process writes when its user rechecks and continues.
    const journal = new DatabaseSync(
      resolve(s.root, "user-data/jobs.sqlite3"),
      { timeout: 10_000 }
    );
    journal.exec(
      `UPDATE usage_limit SET status = '{"state":"available"}', epoch = epoch + 1`
    );
    journal.close();

    // The idle app re-reads the usage limit every 30 seconds.
    await expect(page.getByText("2 slots were not sent")).toBeVisible({
      timeout: 45_000,
    });
    expect(requests(s)).toBe("1");
    await s.capture("continue-after-the-other-process");
    await activate(resume(page, 2));
    await expect.poll(() => requests(s), { timeout: 30_000 }).toBe("3");
    await expect(slotCard(page, 3).locator("img")).toBeVisible({
      timeout: 20_000,
    });
    await s.capture("both-slots-continued");
  } finally {
    await s.close();
  }
});
