import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { z } from "zod";

import {
  createPalette,
  onlyPaletteId,
} from "../../../../apps/desktop/tests/art-direction-helpers";
import {
  jobRow,
  jobStatus,
  openJob,
  slotCard,
} from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, test, launchApp, scratchRoot } from "../harness";
import type { Session } from "../harness";
import {
  approve,
  editor,
  exportPng,
  inspector,
  requests,
  selectAsset,
} from "./mvp-journey-helpers";

const sword = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/target-review/sword-tip-kept.png"
);
const damagedTitle = "Generation is off: the job journal is damaged";
const generateHint =
  "Generation is off: the job journal can't be read. Draft kept.";
const journalPath = (root: string) => resolve(root, "user-data/jobs.sqlite3");

/** One app session on a scratch root that outlives it. */
async function session(root: string, run: (s: Session) => Promise<void>) {
  const s = await launchApp({ codex: "fake", fakeImage: sword, root });
  try {
    await run(s);
  } finally {
    await s.close({ keepRoot: true });
  }
}

async function createProject(s: Session) {
  const { page } = s;
  await s.pickPath(s.projectFolder);
  await activate(
    page.getByRole("button", { name: "Create project", exact: true })
  );
  await page.getByRole("textbox", { name: "Project name" }).fill("Knight");
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await expect(page.getByText("Writable", { exact: true })).toBeVisible();
}

async function openProject(s: Session) {
  await s.pickPath(s.projectFolder);
  await activate(
    s.page.getByRole("button", { name: "Open project…", exact: true })
  );
  await expect(s.page.getByText("Writable", { exact: true })).toBeVisible();
}

async function requestClose(page: Page) {
  await activate(page.getByRole("button", { name: "Project switcher" }));
  await activate(page.getByRole("menuitem", { name: "Close Project" }));
}

async function expectClosed(page: Page) {
  await expect(
    page.getByRole("heading", { name: "Game Art Craft" })
  ).toBeVisible();
}

async function fillDraft(page: Page, prompt: string, count = 1) {
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await page.getByLabel("Prompt", { exact: true }).fill(prompt);
  await page
    .getByRole("group", { name: "Target Size" })
    .getByRole("button", { name: "32", exact: true })
    .click();
  await page.getByLabel("Candidate count (1–4)").fill(String(count));
}

const generateOne = (page: Page) =>
  page.getByRole("button", { name: "Generate 1 candidate", exact: true });

async function generate(page: Page, prompt: string) {
  await fillDraft(page, prompt);
  await activate(generateOne(page));
  await openJob(page, prompt);
  await expect(jobStatus(page, prompt)).toHaveText("1 to review", {
    timeout: 20_000,
  });
}

test("a new result leaves the focused review card in place", async () => {
  const s = await launchApp({ codex: "fake", fakeImage: sword });
  const { page } = s;
  try {
    await createProject(s);
    await generate(page, "Bronze sword");
    s.plan(2, "pending");
    await fillDraft(page, "Silver sword");
    await activate(generateOne(page));
    await expect.poll(() => requests(s)).toBe("2");
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    const overview = page.getByRole("button", {
      name: /^(?:‹ Jobs|Jobs overview)$/u,
    });
    await activate(overview.filter({ visible: true }));
    const cards = page
      .getByRole("region", { name: "Ready to review" })
      .getByRole("button", { name: /^Review /u });
    const bronze = cards.first();
    await expect(bronze).toHaveAccessibleName(/Bronze sword/u);
    await bronze.focus();
    const position = await bronze.boundingBox();
    s.release(2);
    await expect(cards).toHaveCount(2, { timeout: 20_000 });
    await expect(bronze).toBeFocused();
    await expect(bronze).toHaveAccessibleName(/Bronze sword/u);
    expect(await bronze.boundingBox()).toEqual(position);
    await expect(cards.last()).toHaveAccessibleName(/Silver sword/u);
    await activate(bronze);
    await activate(overview.filter({ visible: true }));
    await expect(cards.first()).toHaveAccessibleName(/Silver sword/u);
  } finally {
    await s.close();
  }
});

function withJournal<T>(root: string, run: (database: DatabaseSync) => T): T {
  const database = new DatabaseSync(journalPath(root));
  try {
    return run(database);
  } finally {
    database.close();
  }
}

const storedRow = (root: string, jobId: string) =>
  withJournal(root, (database) =>
    database
      .prepare(
        "SELECT project_id, folder, request_id, job_id, hex(snapshot) AS snapshot FROM jobs WHERE job_id = ?"
      )
      .get(jobId)
  );

test("a damaged job journal closes only generation until the user sets it aside", async () => {
  const root = scratchRoot();
  const garbage = Buffer.alloc(8192, "This is not a job journal. ");
  try {
    mkdirSync(resolve(root, "user-data"));
    writeFileSync(journalPath(root), garbage);

    // Local work from an empty folder to an exported PNG, then Close and Quit.
    await session(root, async (s) => {
      const { page } = s;
      await createProject(s);
      await page
        .getByRole("tab", { name: "Art Direction", exact: true })
        .click();
      await createPalette(page, "Knight palette", ["#132B5B", "#FFD447"]);
      await page.getByRole("tab", { name: "Library", exact: true }).click();
      const source = resolve(root, "knight-source.png");
      copyFileSync(sword, source);
      await s.pickPath(source);
      await activate(page.getByRole("button", { name: "Import PNG" }).first());
      await page.getByRole("button", { name: "Custom" }).press("Enter");
      await page.getByRole("spinbutton", { name: "Sprite width" }).fill("32");
      await page.getByRole("spinbutton", { name: "Sprite height" }).fill("32");
      await activate(page.getByRole("button", { name: "Import and edit" }));
      await expect(editor(page)).toBeVisible();
      await inspector(page)
        .getByLabel("Grid palette")
        .selectOption(onlyPaletteId(s.projectFolder));
      await activate(
        inspector(page).getByRole("button", { name: "Apply grid" })
      );
      await expect(
        page.locator(".editor-tool-mount:not([hidden])").getByLabel("Lineage")
      ).toContainText(/Grid 32×32 (?:· .*)?· saved/u);
      await approve(
        s,
        editor(page).getByRole("button", { name: /^Keep C-/u }),
        "Knight 32"
      );
      await activate(
        editor(page)
          .getByRole("navigation", { name: "Editor location" })
          .getByRole("button", { name: "Library" })
      );
      await exportPng(
        s,
        await selectAsset(page, "Knight 32"),
        "knight-32.png",
        32,
        32
      );
      s.note(
        "With a damaged journal the project was created, a PNG imported, edited, approved and exported at 32 × 32."
      );

      await fillDraft(page, "A tiny knight");
      await expect(page.getByText(damagedTitle)).toBeVisible();
      await expect(page.getByText(generateHint, { exact: true })).toBeVisible();
      await expect(generateOne(page)).toBeDisabled();
      await expect(page.getByText(/usage limit/iu)).toHaveCount(0);
      await s.capture("generate-off-damaged-journal");
      await page.getByRole("tab", { name: "Jobs", exact: true }).click();
      await expect(page.getByText(damagedTitle)).toBeVisible();
      await s.capture("jobs-damaged-journal");

      await requestClose(page);
      const dialog = page.getByRole("alertdialog", { name: "Close Knight?" });
      await expect(dialog).toContainText(
        "The current job status could not be verified."
      );
      await activate(
        dialog.getByRole("button", { name: "Stop jobs and close" })
      );
      await expectClosed(page);
      expect(readFileSync(journalPath(root))).toEqual(garbage);
      expect(existsSync(resolve(root, "codex-home/count"))).toBe(false);
      s.note(
        "Close and Quit finished. The damaged journal kept its bytes and no AI request was sent."
      );
    });

    // Reopen, set the journal aside and generate again.
    await session(root, async (s) => {
      const { page } = s;
      await openProject(s);
      await page.getByRole("tab", { name: "Generate", exact: true }).click();
      await activate(page.getByRole("button", { name: "Set journal aside…" }));
      const dialog = page.getByRole("alertdialog", {
        name: "Set the damaged journal aside?",
      });
      await expect(dialog).toContainText(
        "Some requests may have an unknown result. They may have reached ChatGPT and used your limit."
      );
      await s.capture("confirm-set-aside");
      await activate(dialog.getByRole("button", { name: "Keep it" }));
      await expect(dialog).toBeHidden();
      expect(readFileSync(journalPath(root))).toEqual(garbage);
      await activate(page.getByRole("button", { name: "Set journal aside…" }));
      await activate(dialog.getByRole("button", { name: "Set aside" }));

      const kept = page.getByText(/^The old journal is kept as /u);
      await expect(kept).toBeVisible();
      const keptFile = /jobs\.sqlite3\.damaged-\d{8}-\d{6}-\d{3}/u.exec(
        (await kept.textContent()) ?? ""
      )?.[0];
      if (keptFile === undefined) {
        throw new Error("The notice does not name the kept journal file");
      }
      expect(readFileSync(resolve(root, "user-data", keptFile))).toEqual(
        garbage
      );
      await expect(page.getByText(damagedTitle)).toBeHidden();
      await s.capture("journal-set-aside");
      expect(existsSync(resolve(root, "codex-home/count"))).toBe(false);

      const prompt = "Tiny knight with an amber sword";
      await generate(page, prompt);
      expect(requests(s)).toBe("1");
      await s.capture("generated-after-set-aside");
      s.note(
        `The old journal is byte-identical at user-data/${keptFile}. Nothing was sent until Generate, which sent one request.`
      );
      await requestClose(page);
      await expectClosed(page);
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("one damaged job row is reported while the other job stays usable", async () => {
  const root = scratchRoot();
  const healthy = "Healthy knight";
  const broken = "Broken wizard";
  try {
    await session(root, async (s) => {
      await createProject(s);
      await generate(s.page, healthy);
      await generate(s.page, broken);
      await requestClose(s.page);
      await expectClosed(s.page);
    });

    const jobId = withJournal(root, (database) => {
      const row = z
        .object({ job_id: z.string() })
        .parse(
          database
            .prepare(
              "SELECT job_id FROM jobs WHERE json_extract(snapshot, '$.request.prompt') = ?"
            )
            .get(broken)
        );
      database
        .prepare(
          "UPDATE jobs SET snapshot = substr(snapshot, 1, 40) WHERE job_id = ?"
        )
        .run(row.job_id);
      return row.job_id;
    });
    const before = storedRow(root, jobId);
    expect(before).toBeDefined();

    await session(root, async (s) => {
      const { page } = s;
      await openProject(s);
      await openJob(page, healthy);
      await expect(jobStatus(page, healthy)).toHaveText("1 to review");
      await expect(slotCard(page, 1).locator("img")).toBeVisible();
      await expect(jobRow(page, broken)).toHaveCount(0);
      const notice = page
        .getByRole("status")
        .filter({ hasText: "1 job couldn't be read" });
      await expect(notice).toBeVisible();
      await activate(notice.getByRole("button", { name: "Show job IDs" }));
      await expect(
        notice.getByRole("list", { name: "Damaged jobs" })
      ).toHaveText(jobId);
      await s.capture("damaged-job-reported");

      await fillDraft(page, "Another knight");
      await expect(generateOne(page)).toBeEnabled();
      await s.capture("generation-stays-on");
      expect(requests(s)).toBe("2");
      await requestClose(page);
      await expectClosed(page);
    });
    expect(storedRow(root, jobId)).toEqual(before);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a PNG that arrives while the journal is locked is kept and joins its attempt", async () => {
  const root = scratchRoot();
  const prompt = "Knight behind a locked journal";
  try {
    await session(root, async (s) => {
      const { page } = s;
      await createProject(s);
      s.plan(1, "pending");
      await fillDraft(page, prompt, 2);
      await activate(
        page.getByRole("button", { name: "Generate 2 candidates", exact: true })
      );
      await expect
        .poll(() => existsSync(resolve(root, "codex-home/count")))
        .toBe(true);
      await openJob(page, prompt);

      const alert = page
        .getByRole("alert")
        .filter({ hasText: "The job journal can't be saved right now." });
      const lock = new DatabaseSync(journalPath(root), { timeout: 10_000 });
      try {
        lock.exec("BEGIN IMMEDIATE");
        s.release(1);
        await expect(slotCard(page, 1).locator("img")).toBeVisible({
          timeout: 20_000,
        });
        await expect(alert).toBeVisible();
        await expect(
          page.getByRole("button", { name: /^Retry S/u })
        ).toHaveCount(0);
        await s.capture("candidate-while-journal-locked");
        // Longer than one SQLite busy timeout: the second slot must not start.
        await page.waitForTimeout(6000);
        expect(requests(s)).toBe("1");
        const stored = z
          .object({ candidate: z.null() })
          .parse(
            lock
              .prepare(
                "SELECT json_extract(snapshot, '$.slots[0].attempts[0].candidate') AS candidate FROM jobs"
              )
              .get()
          );
        expect(stored.candidate).toBeNull();
        s.note(
          "The PNG was a Candidate while the journal row still had none. Only one request was sent."
        );
      } finally {
        lock.close();
      }

      await expect(jobStatus(page, prompt)).toHaveText("2 to review", {
        timeout: 20_000,
      });
      await expect(alert).toHaveCount(0);
      expect(requests(s)).toBe("2");
      await s.capture("journal-writable-again");
      await requestClose(page);
      await expectClosed(page);
    });
    const attempts = withJournal(root, (database) =>
      database
        .prepare(
          "SELECT json_array_length(snapshot, '$.slots[0].attempts') AS first, json_array_length(snapshot, '$.slots[1].attempts') AS second, json_extract(snapshot, '$.slots[0].attempts[0].terminal') AS terminal FROM jobs"
        )
        .get()
    );
    expect(attempts).toEqual({ first: 1, second: 1, terminal: "completed" });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
