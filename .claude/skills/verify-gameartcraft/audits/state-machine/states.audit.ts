import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { activate, launchApp, test } from "../../harness";
import type { Session } from "../../harness";

// Every state of the five workbench components (apps/desktop/src/renderer/
// features/_states). STATES_SCENES filters scenes, STATES_ONLY filters states.
const out = process.env.UX_OUT ?? "";
const images = resolve(
  import.meta.dirname,
  "../../../../../apps/desktop/src/renderer/features/_states/images"
);
const wanted = (process.env.STATES_SCENES ?? "")
  .split(",")
  .filter((entry) => entry !== "");
const only = (process.env.STATES_ONLY ?? "")
  .split(",")
  .filter((entry) => entry !== "");

async function seedProject(s: Session) {
  const { page, projectFolder } = s;
  await s.pickPath(projectFolder);
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Project name" })
    .fill("Ormancı Platformer");
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await expect(
    page.getByRole("tab", { name: "Library", exact: true })
  ).toBeVisible();
  for (const file of [
    "knight-128.png",
    "knight-opaque-160.png",
    "hd-cliff-1024.png",
  ]) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
    await s.pickPath(resolve(images, file));
    // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    const custom = page.getByRole("button", { name: "Custom" });
    // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
    if (await custom.isVisible().catch(() => false)) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      await activate(custom);
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      await page.getByRole("spinbutton", { name: "Sprite width" }).fill("32");
      // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
      await page.getByRole("spinbutton", { name: "Sprite height" }).fill("32");
    }
    // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
    await activate(page.getByRole("button", { name: "Import and edit" }));
    // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
    await expect(
      page.getByRole("region", { name: "Image editor" })
    ).toBeVisible();
    // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
    await page
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();
    // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
    await expect(
      page.getByRole("button", { name: "Import PNG" }).first()
    ).toBeVisible();
  }
}

interface SceneInfo {
  id: string;
  width: number;
  height: number;
  states: { id: string }[];
}

declare global {
  interface Window {
    __statesScenes?: SceneInfo[];
  }
}

async function sceneList(page: Page) {
  await page.evaluate(() => {
    location.hash = "__states=jobs-rail&__hide";
  });
  await page.waitForTimeout(300);
  return await page.evaluate(() => {
    const scenes = window.__statesScenes;
    if (scenes === undefined) {
      throw new TypeError("state scenes are not registered");
    }
    return scenes;
  });
}

test("state-machine: capture every state", async () => {
  const s = await launchApp();
  try {
    const { app, page } = s;
    // The harness cuts the network. Here each state says whether it is online.
    await page.context().setOffline(false);
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
    });
    const needsProject = wanted.length === 0 || wanted.includes("editor");
    if (needsProject) {
      await seedProject(s);
    }
    const scenes = await sceneList(page);
    const lines: string[] = [];
    for (const scene of scenes) {
      if (wanted.length > 0 && !wanted.includes(scene.id)) {
        continue;
      }
      const folder = resolve(out, scene.id);
      mkdirSync(folder, { recursive: true });
      let index = 0;
      for (const state of scene.states) {
        index += 1;
        if (only.length > 0 && !only.includes(state.id)) {
          continue;
        }
        // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
        await page.evaluate(
          ({ sceneId, stateId }) => {
            location.hash = `__states=${sceneId}&__state=${stateId}&__hide`;
          },
          { sceneId: scene.id, stateId: state.id }
        );
        const stage = page.locator(
          `.state-stage[data-scene="${scene.id}"][data-state="${state.id}"]`
        );
        let note = "ok";
        try {
          // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
          await expect(stage).toHaveAttribute("data-ready", "true", {
            timeout: 30_000,
          });
        } catch {
          note = "not ready (play step failed?)";
        }
        // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
        await page.mouse.move(0, 0);
        const file = resolve(
          folder,
          `${String(index).padStart(2, "0")}-${state.id}.png`
        );
        // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
        await stage.screenshot({
          path: file,
          animations: "disabled",
          caret: "hide",
        });
        lines.push(`${scene.id}/${state.id}: ${note}`);
      }
    }
    writeFileSync(resolve(out, "states.txt"), `${lines.join("\n")}\n`);
  } finally {
    await s.close();
  }
});
