import { createHash } from "node:crypto";
import {
  copyFileSync,
  cpSync,
  existsSync,
  readdirSync,
  readFileSync,
  unlinkSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import { z } from "zod";

import {
  inSequence,
  jobRow,
  jobStatus,
  openJob,
  slotCard,
  slotFacts,
} from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, launchApp, test } from "../harness";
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
    threadId: z.string(),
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
  await page.getByLabel("Prompt", { exact: true }).press("Control+Enter");
}

test("generates four Candidates and saves each Source with its Generation Record", async () => {
  const s = await launchApp({ codex: "fake", fakeImage: png });
  try {
    const prompt = "Tiny knight with an amber sword";
    await generate(s, prompt);
    await openJob(s.page, prompt);
    await expect(jobStatus(s.page, prompt)).toHaveText("4 to review", {
      timeout: 20_000,
    });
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
          sentSettings: {
            prompt: expect.stringContaining(
              "logical size of 32 x 32 pixels. Use a clear silhouette"
            ),
          },
          requestedSettings: {
            candidateCount: 4,
            artType: "pixelArt",
            targetSize: { width: 32, height: 32 },
            grid: "auto",
          },
        },
      });
      copyFileSync(
        resolve(s.projectFolder, "assets", source.id, "source.generation.json"),
        test.info().outputPath(`${source.id}.generation.json`)
      );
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
      "Four separate fake Codex turns produced four Source PNGs and Generation Records. Each PNG matches the fixture and its recorded SHA-256. The records capture the selected 32 x 32 logical size and sprite direction in the sent prompt. They share one job ID and have distinct slot, attempt, thread and turn IDs."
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
      page.getByRole("heading", { name: "Generation interrupted", exact: true })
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
    await expect(jobStatus(page, prompt)).toHaveText("4 to review");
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
    await expect(jobStatus(page, prompt)).toHaveText("1 to review");
    await s.capture("job-cancelled");
    const rail = page.getByRole("navigation", { name: "Generation jobs" });
    await rail.getByRole("button", { name: /^Running 0$/u }).click();
    await s.capture("cancelled-outside-running");
    await expect(
      rail.getByRole("status", { name: "Selected job filter" })
    ).toContainText("outside Running");
    await rail.getByRole("button", { name: /^All/u }).click();
    await rail.getByRole("button", { name: "Active 1", exact: true }).click();
    await expect(rail.locator(".jobs-rail-row")).toHaveCount(1);
    await expect(
      rail.getByRole("status", { name: "Selected job filter" })
    ).toHaveCount(0);
    await slotCard(page, 1).click();
    await page.getByRole("button", { name: /^Review C-/u }).click();
    await activate(page.getByRole("button", { name: "Open in Editor" }));
    const editor = page.getByRole("region", { name: "Image editor" });
    await expect(editor).toBeVisible();
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await expect(editor).toBeVisible();
    await s.capture("cancelled-job-editor-after-return");
    await editor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Jobs" })
      .click();
    await expect(editor).toBeHidden();
    await rail.getByRole("button", { name: "Jobs overview" }).click();
    await expect(
      rail.getByRole("button", { name: "Jobs overview" })
    ).toHaveAttribute("aria-pressed", "true");

    await activate(page.getByRole("button", { name: "Project switcher" }));
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await s.pickPath(s.projectFolder);
    await activate(page.getByRole("button", { name: "Open Project" }));
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Active 1", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(jobRow(page, prompt)).toHaveCount(1);
    await openJob(page, prompt);
    await expect(jobStatus(page, prompt)).toHaveText("1 to review");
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

test("keeps the Jobs eraser draft across the Library tab", async () => {
  const s = await launchApp({ codex: "fake", fakeImage: png });
  try {
    const { page } = s;
    const prompt = "Knight cleanup draft";
    await generate(s, prompt);
    await openJob(page, prompt);
    await expect(jobStatus(page, prompt)).toHaveText("4 to review");
    await slotCard(page, 1).click();
    await page.getByRole("button", { name: /^Review C-/u }).click();
    await activate(page.getByRole("button", { name: "Open in Editor" }));
    const editor = page.getByRole("region", { name: "Image editor" });
    await expect(editor).toBeVisible();
    await editor.getByRole("button", { name: "Grid", exact: true }).click();
    await editor.getByRole("button", { name: "Apply grid" }).click();
    await expect(
      editor.locator(".editor-tool-mount:not([hidden])").getByLabel("Lineage")
    ).toContainText(/Grid 32×32 (?:· .*)?· saved/u);
    await editor.getByRole("button", { name: "Eraser", exact: true }).click();
    const canvas = editor.getByRole("img", { name: "Eraser draft canvas" });
    await expect(canvas).toHaveAttribute("data-interactive", "true");
    const pixel = async () =>
      await canvas.evaluate((element: HTMLCanvasElement) => [
        ...(element
          .getContext("2d")
          ?.getImageData(
            Math.floor((element.width * 16.5) / 32),
            Math.floor((element.height * 16.5) / 32),
            1,
            1
          ).data ?? []),
      ]);
    await expect.poll(pixel).toEqual([220, 40, 30, 255]);
    const box = await canvas.boundingBox();
    if (box === null) {
      throw new Error("Missing Jobs eraser canvas");
    }
    await page.mouse.click(
      box.x + (box.width * 16.5) / 32,
      box.y + (box.height * 16.5) / 32
    );
    await page.mouse.move(0, 0);
    await expect(editor.getByText("1 stroke", { exact: true })).toBeVisible();
    await expect.poll(pixel).toEqual([0, 0, 0, 0]);
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await expect(editor).toBeHidden();
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await expect(editor.getByText("1 stroke", { exact: true })).toBeVisible();
    await expect.poll(pixel).toEqual([0, 0, 0, 0]);
    await s.capture("jobs-eraser-draft-after-return");
    await editor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Jobs" })
      .click();
    const leave = page.getByRole("alertdialog", {
      name: "Leave without saving?",
    });
    await expect(
      leave.getByRole("button", { name: "Keep editing" })
    ).toBeFocused();
    await s.capture("jobs-eraser-leave-confirmation");
    await leave.getByRole("button", { name: "Discard draft" }).click();
    await expect(editor).toBeHidden();
    s.note(
      "The same edited pixel stayed transparent after the Library–Jobs tab round trip. The Jobs breadcrumb asked before discarding the draft."
    );
  } finally {
    await s.close();
  }
});

test("opens a job with a missing Source and exports a healthy Revision", async () => {
  const s = await launchApp({ codex: "fake", fakeImage: png });
  try {
    const { page } = s;
    const prompt = "Knight with a missing Source";
    await generate(s, prompt);
    await openJob(page, prompt);
    await expect(jobStatus(page, prompt)).toHaveText("4 to review");

    const before = savedSources(s.projectFolder);
    const first = before.find(({ record }) => {
      const value: unknown = JSON.parse(record.toString("utf-8"));
      return recordedAttempt.parse(value).generation.threadId === "thread-1";
    });
    if (first === undefined) {
      throw new Error("Missing first Attempt fixture");
    }
    await activate(page.getByRole("button", { name: "Project switcher" }));
    await activate(page.getByRole("menuitem", { name: "Close Project" }));
    await expect(
      page.getByRole("button", { name: "Open Project" })
    ).toBeVisible();

    const missing = resolve(s.projectFolder, "assets", first.id, "source.png");
    unlinkSync(missing);
    const fixture = resolve(
      import.meta.dirname,
      "../../../../crates/core/tests/fixtures/approved-knight/assets/knight"
    );
    const healthy = resolve(s.projectFolder, "assets", "knight");
    cpSync(fixture, healthy, { recursive: true });

    await s.pickPath(s.projectFolder);
    await activate(page.getByRole("button", { name: "Open Project" }));
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    await openJob(page, prompt);
    await expect(jobStatus(page, prompt)).toHaveText("PNG error");
    await slotCard(page, 1).click();
    await expect(
      page.getByRole("button", { name: /Retry (?:slot 1|S1)/iu })
    ).toHaveCount(0);
    await inSequence([2, 3, 4], async (ordinal) => {
      await expect(slotCard(page, ordinal).locator("img")).toBeVisible();
    });
    await s.capture("damaged-source-job");

    await activate(page.getByRole("tab", { name: "Library", exact: true }));
    await activate(page.getByRole("button", { name: /^All assets/u }));
    await page.getByRole("button", { name: /^Asset 81ca6336/u }).press("Space");
    await activate(
      page
        .getByRole("complementary", { name: "Selected result" })
        .getByRole("article", { name: /^Revision /u })
        .getByRole("button", { name: "Review export", exact: true })
    );
    const panel = page.getByRole("region", { name: "PNG export" });
    const output = resolve(s.root, "recovered-project.png");
    await s.saveTo(output);
    await activate(
      panel.getByRole("button", { name: "Export PNG", exact: true })
    );
    await expect(
      panel.getByRole("heading", { name: "Decoded from disk" })
    ).toBeVisible();
    await s.capture("healthy-revision-exported");

    expect(readFileSync(output)).toEqual(
      readFileSync(resolve(fixture, "revision.png"))
    );
    copyFileSync(output, test.info().outputPath("healthy-revision.png"));
    expect(readFileSync(resolve(healthy, "revision.png"))).toEqual(
      readFileSync(resolve(fixture, "revision.png"))
    );
    expect(readFileSync(resolve(healthy, "revision.generation.json"))).toEqual(
      readFileSync(resolve(fixture, "revision.generation.json"))
    );
    expect(existsSync(missing)).toBe(false);
    for (const source of before) {
      const directory = resolve(s.projectFolder, "assets", source.id);
      expect(
        readFileSync(resolve(directory, "source.generation.json"))
      ).toEqual(source.record);
      if (source.id !== first.id) {
        expect(readFileSync(resolve(directory, "source.png"))).toEqual(
          source.image
        );
      }
    }
    expect(readFileSync(resolve(s.root, "codex-home/count"), "utf-8")).toBe(
      "4"
    );
  } finally {
    await s.close();
  }
});
