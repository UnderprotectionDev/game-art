import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { activate, launchApp, scratchRoot } from "../harness";
import type { Session } from "../harness";

const openConnection = async (s: Session) => {
  await activate(
    s.page.getByRole("button", { name: "AI Connection", exact: true })
  );
  const connection = s.page.getByRole("region", {
    name: "AI Connection",
    exact: true,
  });
  await expect(connection).toBeVisible();
  return {
    connection,
    limit: connection.getByRole("region", { name: "Generation usage limit" }),
  };
};

const generate = async (s: Session, prompt: string) => {
  await s.page.getByRole("tab", { name: "Generate", exact: true }).click();
  await s.page.getByLabel("Prompt", { exact: true }).fill(prompt);
  await s.page.getByLabel("Candidate count (1–4)").fill("1");
  await activate(
    s.page.getByRole("button", { name: "Generate 1 candidate", exact: true })
  );
};

test("a full image limit follows its account and does not block another one", async () => {
  const root = scratchRoot();
  const count = resolve(root, "codex-home/count");
  const submissions = () =>
    existsSync(count) ? Number(readFileSync(count, "utf-8")) : 0;
  const signIn = (email: string) => {
    writeFileSync(resolve(root, "codex-home/account"), email);
  };

  try {
    const first = await launchApp({ codex: "fake", root });
    try {
      signIn("a@example.invalid");
      first.plan(1, "image-limit");
      const { page } = first;
      await first.pickPath(first.projectFolder);
      await activate(
        page.getByRole("button", { name: "Create project", exact: true })
      );
      await page
        .getByRole("textbox", { name: "Project name" })
        .fill("Two accounts");
      await activate(page.getByRole("button", { name: "Choose folder" }));
      await activate(page.getByRole("button", { name: "Create Project" }));
      const { connection } = await openConnection(first);
      await activate(
        connection.getByRole("button", { name: "Recheck", exact: true })
      );
      await generate(first, "Knight");
      await expect.poll(submissions).toBe(1);
      const { limit } = await openConnection(first);
      await expect(limit.getByText(/Reported reset/u)).toBeVisible();
      await first.capture("account-a-image-limit");
    } finally {
      await first.close({ keepRoot: true });
    }

    signIn("b@example.invalid");
    const second = await launchApp({ codex: "fake", root });
    try {
      await second.pickPath(second.projectFolder);
      await activate(
        second.page.getByRole("button", { name: "Open project…", exact: true })
      );
      const { limit } = await openConnection(second);
      await expect(limit.getByText(/Reset unknown/u)).toBeVisible();
      await second.capture("account-b-before-recheck");
      await activate(
        limit.getByRole("button", { name: "Recheck usage limit" })
      );
      const resume = limit.getByRole("button", { name: "Continue generation" });
      await expect(resume).toBeEnabled();
      expect(submissions()).toBe(1);
      await second.capture("account-b-awaits-continue");
      await activate(resume);
      await expect(limit).toHaveCount(0);
      await generate(second, "Wizard");
      await expect.poll(submissions).toBe(2);
      await second.capture("account-b-generates");

      signIn("a@example.invalid");
      const back = await openConnection(second);
      await activate(
        back.connection.getByRole("button", { name: "Recheck", exact: true })
      );
      await expect(back.limit.getByText(/Reported reset/u)).toBeVisible();
      await second.capture("account-a-limit-restored");
      expect(submissions()).toBe(2);
      second.note("Requests: A 1 (stopped at its image limit), B 1.");
    } finally {
      await second.close({ keepRoot: true });
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
