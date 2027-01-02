import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createDesktopState } from "../src/main/state/desktop-state";
import { restoredBounds } from "../src/main/state/window-bounds";

// oxlint-disable-next-line vitest/prefer-import-in-mock -- only the display list is needed
vi.mock("electron", () => ({
  screen: {
    getAllDisplays: () => [
      { workArea: { x: 0, y: 25, width: 1512, height: 920 } },
    ],
    getPrimaryDisplay: () => ({
      workArea: { x: 0, y: 25, width: 1512, height: 920 },
    }),
  },
}));

let userData = "";

function project(name: string) {
  const folder = path.join(userData, name);
  mkdirSync(folder);
  writeFileSync(path.join(folder, "gameartcraft.json"), "{}");
  return { name, folder };
}

describe("desktop state", () => {
  beforeEach(() => {
    userData = mkdtempSync(path.join(tmpdir(), "gac-desktop-state-"));
  });
  afterEach(() => {
    rmSync(userData, { recursive: true, force: true });
  });

  it("remembers the chosen Codex across launches while the file exists", () => {
    const executable = path.join(userData, "codex");
    writeFileSync(executable, "");
    createDesktopState(userData).rememberCodexExecutable(executable);
    expect(createDesktopState(userData).codexExecutable()).toBe(executable);
    rmSync(executable);
    expect(createDesktopState(userData).codexExecutable()).toBeUndefined();
  });

  it("keeps the newest eight projects across launches and lists each folder once", () => {
    const state = createDesktopState(userData);
    const projects = Array.from({ length: 9 }, (_, index) =>
      project(`project-${index}`)
    );
    for (const opened of projects) {
      state.remember(opened);
    }
    state.remember({
      name: "project-4",
      folder: path.join(userData, "project-4"),
    });
    const names = createDesktopState(userData)
      .recentProjects()
      .map(({ name }) => name);
    expect(names).toStrictEqual([
      "project-4",
      "project-8",
      "project-7",
      "project-6",
      "project-5",
      "project-3",
      "project-2",
      "project-1",
    ]);
  });

  it("keeps an unreachable folder listed and removes only the entry when forgotten", () => {
    const state = createDesktopState(userData);
    const here = path.join(userData, "here");
    const away = path.join(userData, "away");
    state.remember(project("here"));
    state.remember(project("away"));
    rmSync(away, { recursive: true });
    expect(
      state.recentProjects().map(({ name, available }) => [name, available])
    ).toStrictEqual([
      ["away", false],
      ["here", true],
    ]);
    state.forget(here);
    expect(state.isRecent(here)).toBeFalsy();
    expect(existsSync(path.join(here, "gameartcraft.json"))).toBeTruthy();
  });

  it("starts from defaults when the file is damaged and keeps the readable part", () => {
    const file = path.join(userData, "desktop-state.json");
    writeFileSync(file, "{ not json");
    expect(createDesktopState(userData).recentProjects()).toStrictEqual([]);
    const window = { x: 10, y: 40, width: 900, height: 700, maximized: false };
    writeFileSync(file, JSON.stringify({ recentProjects: "?", window }));
    const state = createDesktopState(userData);
    expect(state.windowBounds()).toStrictEqual(window);
    state.rememberWindow({ ...window, width: 1000 });
    expect(JSON.parse(readFileSync(file, "utf-8"))).toStrictEqual({
      recentProjects: [],
      window: { ...window, width: 1000 },
    });
  });
});

describe("shared desktop state", () => {
  beforeEach(() => {
    userData = mkdtempSync(path.join(tmpdir(), "gac-desktop-state-"));
  });
  afterEach(() => {
    rmSync(userData, { recursive: true, force: true });
  });

  it("drops only the unreadable entry of a readable list", () => {
    const good = {
      name: "good",
      folder: "/good",
      openedAt: "2026-12-25T00:00:00.000Z",
    };
    writeFileSync(
      path.join(userData, "desktop-state.json"),
      JSON.stringify({ recentProjects: [{ name: 4 }, good] })
    );
    expect(
      createDesktopState(userData)
        .recentProjects()
        .map(({ name }) => name)
    ).toStrictEqual(["good"]);
  });

  it("keeps what another instance saved and tells the menu about changes", () => {
    const first = createDesktopState(userData);
    const second = createDesktopState(userData);
    const changed = vi.fn<() => void>();
    first.onRecentChange(changed);
    first.remember(project("one"));
    second.rememberWindow({
      x: 0,
      y: 30,
      width: 900,
      height: 700,
      maximized: false,
    });
    expect(changed).toHaveBeenCalledOnce();
    const reopened = createDesktopState(userData);
    expect(reopened.recentProjects().map(({ name }) => name)).toStrictEqual([
      "one",
    ]);
    expect(reopened.windowBounds()?.width).toBe(900);
  });
});

describe("restored window", () => {
  const saved = { x: 100, y: 60, width: 900, height: 700, maximized: false };

  it("returns to its place on a connected display", () => {
    expect(restoredBounds(saved)).toStrictEqual({
      x: 100,
      y: 60,
      width: 900,
      height: 700,
    });
  });

  it("fits a window from a larger display to the one it opens on", () => {
    const large = { ...saved, width: 2400, height: 1400 };
    expect(restoredBounds({ ...large, x: 4000 })).toStrictEqual({
      width: 1512,
      height: 920,
    });
    // Mostly left of the display: the smaller window must not end up outside.
    expect(restoredBounds({ ...large, x: -2100 })).toStrictEqual({
      x: 0,
      y: 25,
      width: 1512,
      height: 920,
    });
  });

  it("keeps only the size when its display is gone", () => {
    expect(restoredBounds({ ...saved, x: 2400 })).toStrictEqual({
      width: 900,
      height: 700,
    });
    expect(restoredBounds(undefined)).toStrictEqual({
      width: 1440,
      height: 900,
    });
  });
});
