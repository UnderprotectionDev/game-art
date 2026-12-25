import { resolve } from "node:path";

import { expect } from "@playwright/test";
import { z } from "zod";

import {
  activate,
  launchApp,
} from "../../../.claude/skills/verify-gameartcraft/harness";
import type { Session } from "../../../.claude/skills/verify-gameartcraft/harness";
import { test } from "./close-app";

const png = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/real-grid/clean-guided.png"
);

/** Stands in for main, which shows a banner only outside a hidden run. */
async function recordNotices(s: Session) {
  await s.app.evaluate(({ ipcMain }) => {
    const notices: unknown[] = [];
    Reflect.set(globalThis, "gacNotices", notices);
    ipcMain.removeHandler("job:finished");
    ipcMain.handle("job:finished", (_event, notice: unknown) => {
      notices.push(notice);
      return true;
    });
  });
}

const notices = async (s: Session): Promise<unknown> =>
  await s.app.evaluate((): unknown => Reflect.get(globalThis, "gacNotices"));

test("a finished job is announced once and a clicked notification waits for the open dialog", async () => {
  const s = await launchApp({ codex: "fake" });
  const { page } = s;
  try {
    await recordNotices(s);
    s.plan(1, "ok", png);
    s.plan(2, "fail");
    await s.pickPath(s.projectFolder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page.getByRole("textbox", { name: "Project name" }).fill("Again");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page.getByLabel("Prompt", { exact: true }).fill("Mossy stone golem");
    await page.getByLabel("Candidate count (1–4)").fill("2");
    await activate(page.getByRole("button", { name: "Generate 2 candidates" }));
    await expect
      .poll(async () => await notices(s), { timeout: 20_000 })
      .toEqual([
        expect.objectContaining({
          title: "1 of 2 images ready to review",
          body: "Mossy stone golem",
        }),
      ]);
    const [job] = z
      .array(z.object({ projectId: z.uuid(), jobId: z.uuid() }))
      .parse(await notices(s));

    await activate(page.getByRole("button", { name: "Shortcuts" }));
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    // Stands in for the click on the system notification.
    await s.app.evaluate(
      ({ BrowserWindow }, command) => {
        BrowserWindow.getAllWindows()[0]?.webContents.send(
          "app:command",
          command
        );
      },
      { type: "job:review", ...job }
    );
    // Behind the dialog the draft is still the open view.
    await page.waitForTimeout(600);
    await expect(page.locator("#generation-prompt")).toBeVisible();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("tab", { name: "Jobs", exact: true })
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      page.getByRole("region", { name: "Candidate review" })
    ).toBeVisible();
    expect(await notices(s)).toHaveLength(1);
  } finally {
    await s.close();
  }
});
