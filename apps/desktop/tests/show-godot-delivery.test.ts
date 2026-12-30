import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, toNamespacedPath } from "node:path";

import type { BrowserWindow } from "electron";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installConnection } from "../src/main/ipc/connection";
import type { DesktopStateStore } from "../src/main/state/desktop-state";

type Handler = (event: unknown, input: unknown) => Promise<unknown>;

const electron = vi.hoisted(() => ({
  handlers: new Map<string, Handler>(),
  showItemInFolder: vi.fn<(file: string) => void>(),
  openPath: vi.fn<(file: string) => Promise<string>>(),
  removeHandler: vi.fn<(name: string) => void>(),
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- the stub replaces only what the connection uses of Electron.
vi.mock("electron", () => ({
  dialog: {},
  ipcMain: {
    on: () => null,
    handle: (name: string, handler: Handler) =>
      electron.handlers.set(name, handler),
    removeHandler: electron.removeHandler,
    removeListener: () => null,
  },
  shell: {
    showItemInFolder: electron.showItemInFolder,
    openPath: electron.openPath,
  },
}));

const url = "file:///index.html";
const input = {
  projectId: "019b56f0-0000-4000-8000-000000000003",
  deliveryId: "019b56f0-0000-4000-8000-000000000011",
};

const pictureInput = {
  projectId: input.projectId,
  kitId: "019b56f0-0000-4000-8000-000000000012",
  piece: "waiting",
};

const refuse = async () => await Promise.resolve(false);
const none = async () => await Promise.resolve(null);

function connect(path: string | null) {
  const mainFrame = { url };
  const webContents = { mainFrame, getURL: () => url };
  const getPath = vi
    .fn<Parameters<typeof installConnection>[12]>()
    .mockResolvedValue(path);
  const getPicture = vi
    .fn<Parameters<typeof installConnection>[13]>()
    .mockResolvedValue(path);
  const closing: (() => void)[] = [];
  installConnection(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the sender check reads the window here.
    {
      webContents,
      once: (_event: string, closed: () => void) => {
        closing.push(closed);
      },
    } as unknown as BrowserWindow,
    url,
    vi.fn<() => void>(),
    vi.fn<() => void>(),
    refuse,
    refuse,
    refuse,
    refuse,
    refuse,
    none,
    none,
    none,
    getPath,
    getPicture,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- showing a file does not read the desktop state.
    {} as DesktopStateStore,
    () => false
  );
  const show = async (value: unknown, senderFrame: unknown = mainFrame) =>
    await electron.handlers.get("godot:show-delivery")?.(
      { sender: webContents, senderFrame },
      value
    );
  const open = async (value: unknown, senderFrame: unknown = mainFrame) =>
    await electron.handlers.get("godot:open-ui-kit-picture")?.(
      { sender: webContents, senderFrame },
      value
    );
  return {
    getPath,
    getPicture,
    show,
    open,
    close: () => {
      for (const closed of closing) {
        closed();
      }
    },
  };
}

describe("show a Godot delivery in its folder", () => {
  let folder = "";
  beforeEach(() => {
    folder = realpathSync.native(mkdtempSync(join(tmpdir(), "gac-show-")));
    electron.handlers.clear();
    electron.showItemInFolder.mockClear();
  });
  afterEach(() => {
    rmSync(folder, { recursive: true });
  });

  it("shows the file the core names for the delivery", async () => {
    const file = join(folder, "knight_walk.tres");
    writeFileSync(file, "");
    const { getPath, show } = connect(file);
    await expect(show(input)).resolves.toBeTruthy();
    expect(getPath).toHaveBeenCalledWith(input);
    expect(electron.showItemInFolder).toHaveBeenCalledWith(file);
  });

  it("shows nothing when neither file is there", async () => {
    await expect(connect(null).show(input)).resolves.toBeFalsy();
    await expect(
      connect(join(folder, "gone.tres")).show(input)
    ).resolves.toBeFalsy();
    const directory = join(folder, "knight_walk.tres");
    mkdirSync(directory);
    await expect(connect(directory).show(input)).resolves.toBeFalsy();
    expect(electron.showItemInFolder).not.toHaveBeenCalled();
  });

  it("takes no path from the page and answers no other frame", async () => {
    const { getPath, show } = connect(join(folder, "knight_walk.tres"));
    await expect(
      show({ ...input, path: "C:/Windows/notepad.exe" })
    ).rejects.toThrow("path");
    await expect(show(input, { url })).resolves.toBeFalsy();
    expect(getPath).not.toHaveBeenCalled();
  });
});

describe("open a delivered UI kit picture", () => {
  let folder = "";
  beforeEach(() => {
    folder = realpathSync.native(mkdtempSync(join(tmpdir(), "gac-open-")));
    electron.handlers.clear();
    electron.openPath.mockReset().mockResolvedValue("");
    electron.removeHandler.mockClear();
  });
  afterEach(() => {
    rmSync(folder, { recursive: true });
  });

  it("opens the file the core names for the piece", async () => {
    const file = join(folder, "ui_waiting.png");
    writeFileSync(file, "");
    // Rust names it with the Windows namespace prefix, which the shell refuses.
    const { getPicture, open } = connect(toNamespacedPath(file));
    await expect(open(pictureInput)).resolves.toBeTruthy();
    expect(getPicture).toHaveBeenCalledWith(pictureInput);
    expect(electron.openPath).toHaveBeenCalledWith(file);
    electron.openPath.mockResolvedValue("No app opens this file");
    await expect(open(pictureInput)).resolves.toBeFalsy();
  });

  it("opens nothing when the core names no file or it is gone", async () => {
    await expect(connect(null).open(pictureInput)).resolves.toBeFalsy();
    await expect(
      connect(join(folder, "gone.png")).open(pictureInput)
    ).resolves.toBeFalsy();
    await expect(connect(folder).open(pictureInput)).resolves.toBeFalsy();
    expect(electron.openPath).not.toHaveBeenCalled();
  });

  it("takes no path from the page and answers no other frame", async () => {
    const { getPicture, open, close } = connect(join(folder, "ui_waiting.png"));
    await expect(
      open({ ...pictureInput, path: "C:/Windows/notepad.exe" })
    ).rejects.toThrow("path");
    await expect(open(pictureInput, { url })).resolves.toBeFalsy();
    expect(getPicture).not.toHaveBeenCalled();
    close();
    expect(electron.removeHandler).toHaveBeenCalledWith(
      "godot:open-ui-kit-picture"
    );
  });
});
