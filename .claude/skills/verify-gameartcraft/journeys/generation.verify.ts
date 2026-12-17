import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";
import { z } from "zod";

import {
  inSequence,
  jobRow,
  jobStatus,
  openJob,
  slotCard,
  slotFacts,
} from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, launchApp } from "../harness";
import type { Session } from "../harness";

const png = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/target-review/sword-tip-kept.png"
);
const recordedAttempt = z.object({
  generation: z.object({
    jobId: z.uuid(),
    slotId: z.uuid(),
    attemptId: z.uuid(),
  }),
});
const savedSources = (projectFolder: string) =>
  readdirSync(resolve(projectFolder, "assets")).map((id) => {
    const directory = resolve(projectFolder, "assets", id);
    return {
      id,
      image: readFileSync(resolve(directory, "source.png")),
      record: readFileSync(resolve(directory, "source.generation.json")),
    };
  });

async function generate(s: Session, prompt: string) {
  const { page } = s;
  await s.pickPath(s.projectFolder);
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Project name" }).fill("Knight");
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await page.getByLabel("Prompt", { exact: true }).fill(prompt);
  await page
    .getByRole("group", { name: "Target Size" })
    .getByRole("button", { name: "32", exact: true })
    .click();
  await page.getByLabel("Candidate count (1–4)").fill("4");
  const submit = page.getByRole("button", { name: "Generate 4 candidates" });
  await expect(submit).toBeEnabled();
  await s.capture("generation-settings");
  await activate(submit);
}

test("generates four Candidates and saves each Source with its Generation Record", async () => {
  const s = await launchApp({ codex: "fake", fakeImage: png });
  try {
    const prompt = "Tiny knight with an amber sword";
    await generate(s, prompt);
    await openJob(s.page, prompt);
    await expect(jobStatus(s.page, prompt)).toHaveText("4/4 done");
    await s.capture("four-candidates-ready");

    const sources = savedSources(s.projectFolder);
    const bytes = readFileSync(png);
    expect(sources).toHaveLength(4);
    expect(readFileSync(resolve(s.root, "codex-home/count"), "utf-8")).toBe(
      "4"
    );
    const records = sources.map((source): unknown => {
      expect(source.image).toEqual(bytes);
      const record: unknown = JSON.parse(source.record.toString("utf-8"));
      expect(record).toMatchObject({
        schemaVersion: 1,
        sha256: createHash("sha256").update(source.image).digest("hex"),
        targetSize: { width: 32, height: 32 },
        generation: {
          prompt,
          pngStatus: "verified",
          turnStatus: "completed",
          references: [],
          requestedSettings: {
            candidateCount: 4,
            artType: "pixelArt",
            targetSize: { width: 32, height: 32 },
            grid: "auto",
          },
        },
      });
      return record;
    });
    const attempts = records.map(
      (record) => recordedAttempt.parse(record).generation
    );
    expect(new Set(attempts.map(({ jobId }) => jobId)).size).toBe(1);
    expect(new Set(attempts.map(({ slotId }) => slotId)).size).toBe(4);
    expect(new Set(attempts.map(({ attemptId }) => attemptId)).size).toBe(4);
    expect(records).toEqual(
      expect.arrayContaining(
        [1, 2, 3, 4].map((n) =>
          expect.objectContaining({
            generation: expect.objectContaining({
              threadId: `thread-${n}`,
              turnId: `turn-${n}`,
            }),
          })
        )
      )
    );
    s.note(
      "Four separate fake Codex turns produced four assets/<id>/source.png files and source.generation.json sidecars. Each PNG matches the fixture and its recorded SHA-256. The records share one job ID and have distinct slot, attempt, thread and turn IDs."
    );
  } finally {
    await s.close();
  }
});

test("shows background progress and retries only the provider-interrupted slot", async () => {
  const s = await launchApp({ codex: "fake", fakeImage: png });
  try {
    const { page } = s;
    const prompt = "Firefly keeper";
    const count = resolve(s.root, "codex-home/count");
    s.plan(2, "pending");
    s.plan(4, "interrupted");
    await generate(s, prompt);
    await openJob(page, prompt);
    await expect(slotCard(page, 2)).toContainText("Drawing…");
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    const activity = page.getByRole("button", {
      name: /Firefly keeper 1\/4 ready · Open Jobs/u,
    });
    await expect(activity).toBeVisible();
    await s.capture("background-progress");
    await activity.click();
    await expect(slotCard(page, 2)).toContainText("Drawing…");
    await expect.poll(() => readFileSync(count, "utf-8")).toBe("2");
    s.release(2);
    await expect(jobStatus(page, prompt)).toHaveText("S4 failed");
    await slotCard(page, 4).click();
    await expect(slotFacts(page)).toContainText("Cut off");
    await expect(
      page.getByText("Turn interrupted", { exact: true })
    ).toBeVisible();
    await s.capture("three-ready-one-interrupted");
    const before = savedSources(s.projectFolder);
    expect(before).toHaveLength(3);
    expect(readFileSync(count, "utf-8")).toBe("4");

    const retry = page.getByRole("button", {
      name: "Retry S4 · 1 new AI request",
    });
    await expect(page.getByRole("button", { name: /^Retry S/u })).toHaveCount(
      1
    );
    await activate(retry);
    await expect(jobStatus(page, prompt)).toHaveText("4/4 done");
    await expect(jobRow(page, prompt)).toHaveCount(1);
    const inspector = page.getByRole("complementary", {
      name: "Slot inspector",
    });
    await expect(inspector).toContainText("Attempt 2");
    await s.capture("failed-slot-retried");
    await inSequence([1, 2, 3], async (slot) => {
      await slotCard(page, slot).click();
      await expect(inspector).toContainText("Attempt 1");
    });
    const after = savedSources(s.projectFolder);
    expect(after).toHaveLength(4);
    expect(after).toEqual(expect.arrayContaining(before));
    expect(readFileSync(count, "utf-8")).toBe("5");
    s.note(
      "Only one additional fake Codex request ran. The three successful Source PNGs and their Generation Record sidecars stayed byte-for-byte unchanged after the fourth Source was written."
    );
  } finally {
    await s.close();
  }
});

test("cancels queued slots and preserves the completed Candidate after reopening", async () => {
  const s = await launchApp({ codex: "fake", fakeImage: png });
  try {
    const { page } = s;
    const prompt = "Glowshroom cluster";
    const count = resolve(s.root, "codex-home/count");
    s.plan(2, "pending");
    await generate(s, prompt);
    await openJob(page, prompt);
    await expect(slotCard(page, 2)).toContainText("Drawing…");
    await expect.poll(() => readFileSync(count, "utf-8")).toBe("2");
    const before = savedSources(s.projectFolder);
    expect(before).toHaveLength(1);
    await activate(page.getByRole("button", { name: "Cancel job" }));
    const dialog = page.getByRole("alertdialog", { name: /^Cancel J-/u });
    await expect(dialog).toBeVisible();
    await s.capture("confirm-cancellation");
    await activate(dialog.getByRole("button", { name: /^Cancel J-/u }));
    await expect(jobStatus(page, prompt)).toHaveText("cancelled");
    await s.capture("job-cancelled");

    await activate(page.getByRole("button", { name: "Project switcher" }));
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await s.pickPath(s.projectFolder);
    await activate(page.getByRole("button", { name: "Open Project" }));
    await openJob(page, prompt);
    await expect(jobStatus(page, prompt)).toHaveText("cancelled");
    await expect(slotCard(page, 1).locator("img")).toBeVisible();
    await inSequence([3, 4], async (slot) => {
      await slotCard(page, slot).click();
      await expect(slotFacts(page)).toContainText("Not sent");
    });
    expect(savedSources(s.projectFolder)).toEqual(before);
    expect(readFileSync(count, "utf-8")).toBe("2");
    s.note(
      "Reopening recovered the cancelled job and its completed Candidate. Its Source and Generation Record stayed byte-for-byte unchanged, and no queued slot reached fake Codex."
    );
    await s.capture("cancelled-job-reopened");
  } finally {
    await s.close();
  }
});
