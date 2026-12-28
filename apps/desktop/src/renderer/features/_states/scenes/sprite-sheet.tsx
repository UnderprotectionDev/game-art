// Throwaway state workbench: the sprite sheet of Paper's Walk clip.
import type { SpriteSheet } from "@gameartcraft/contracts";

import {
  approvePaperEdit,
  paperClip,
} from "../../../../../tests/clip-editor-fake";
import type {
  FakeClip,
  FakeClipOptions,
} from "../../../../../tests/clip-editor-fake";
import { fail, pending } from "../mock-core";
import type { Handlers } from "../mock-core";
import { click, find, tick } from "../play";
import type { Scene, StateDef } from "../workbench";
import { ClipScene, clipArt } from "./clip-editor";

async function loaded(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** Packs the frames' pictures as the core would. */
export async function packed(sheet: SpriteSheet): Promise<SpriteSheet> {
  const { frames, canvas: cell } = sheet.track;
  const visible = frames.filter(({ hidden }) => !hidden);
  const canvas = document.createElement("canvas");
  canvas.width = sheet.width;
  canvas.height = sheet.height;
  const context = canvas.getContext("2d");
  const pictures = await Promise.all(
    visible.map(
      async ({ id }) =>
        await loaded(clipArt[(id - 1) % clipArt.length] ?? clipArt[0] ?? "")
    )
  );
  for (const [index, image] of pictures.entries()) {
    const { position } = visible[index] ?? { position: { x: 0, y: 0 } };
    context?.drawImage(image, index * cell.width + position.x, position.y);
  }
  return { ...sheet, picture: canvas.toDataURL("image/png") };
}

const movedPivot = {
  type: "setPivot",
  frame: 2,
  pivot: { x: 47, y: 90 },
} as const;

/** R2 as Paper packs it: F4 stands on the ground line. */
export function approvedPaper(options: Partial<FakeClipOptions> = {}) {
  const clip = paperClip(options, clipArt);
  clip.place(4, { x: 0, y: 2 });
  return approvePaperEdit(clip);
}

function paperSheet(options: Partial<FakeClipOptions> = {}) {
  const clip = approvedPaper(options);
  clip.prepare(movedPivot);
  return clip;
}

function longSheet() {
  const clip = paperClip({}, clipArt);
  for (let step = 0; step < 24; step += 1) {
    clip.prepare({ type: "repeat", frame: (step % 8) + 1 });
  }
  return approvePaperEdit(clip);
}

const state = (
  id: string,
  label: string,
  make: () => { clip: FakeClip; handlers?: Handlers; openSheet?: boolean },
  play?: StateDef["play"]
): StateDef => {
  let made: ReturnType<typeof make> | undefined;
  return {
    id,
    label,
    group: "12.4 Sprite sheet",
    render: () => {
      made ??= make();
      const { clip, handlers, openSheet = true } = made;
      return (
        <ClipScene
          id={id}
          clip={clip}
          openSheet={openSheet}
          handlers={{
            "clips.spriteSheet": async (
              input: Parameters<FakeClip["spriteSheet"]>[0]
            ) => await packed(clip.spriteSheet(input)),
            ...handlers,
          }}
        />
      );
    },
    play,
  };
};

const thirdCell = async (root: HTMLElement) => {
  await click(root, '[data-cell="2"]');
  root.querySelector<HTMLElement>("h1")?.focus();
};

const unwritten = (reason: "DISK_FULL" | "WRITE_FAILED") => () => {
  const clip = paperSheet();
  clip.failWrites(reason);
  return { clip };
};

export const spriteSheetScene: Scene = {
  id: "sprite-sheet",
  title: "Sprite sheet",
  width: 1440,
  height: 900,
  states: [
    state(
      "cells",
      "12.4-a Cells and pivot",
      () => ({ clip: paperSheet() }),
      thirdCell
    ),
    state(
      "true-size",
      "12.4-b True size",
      () => ({ clip: paperSheet() }),
      async (root) => {
        await thirdCell(root);
        await click(root, '[aria-label="Actual pixels"]');
      }
    ),
    state(
      "light",
      "12.4-c Light ground",
      () => ({ clip: paperSheet() }),
      async (root) => {
        await thirdCell(root);
        await click(root, '[role="radio"][aria-label="Light"]');
      }
    ),
    state("failed", "12.4-d Disk is full", unwritten("DISK_FULL")),
    state("write-failed", "Folder can't be written", unwritten("WRITE_FAILED")),
    state("entry", "12.3 R2 saved, Make sheet", () => ({
      clip: approvedPaper(),
      openSheet: false,
    })),
    state("current", "R2 without a working edit", () => ({
      clip: approvedPaper(),
    })),
    state("every-frame", "R1 with no hidden frame", () => ({
      clip: paperClip({}, clipArt),
    })),
    state(
      "revisions",
      "Choosing a Revision",
      () => ({ clip: paperSheet() }),
      async (root) => {
        const select = await find(root, '[role="combobox"]');
        select.dispatchEvent(
          new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })
        );
        await tick(200);
      }
    ),
    state(
      "playing",
      "Playing",
      () => ({ clip: paperSheet() }),
      async (root) => {
        await click(root, '[aria-label="Play"]');
      }
    ),
    state(
      "many-cells",
      "31 cells, the last one shown",
      () => ({ clip: longSheet() }),
      async (root) => {
        await click(root, '[aria-label="Previous cell"]');
      }
    ),
    state("soft-edges", "Partly clear pixels", () => {
      const clip = paperSheet();
      return {
        clip,
        handlers: {
          "clips.spriteSheet": async (
            input: Parameters<FakeClip["spriteSheet"]>[0]
          ) => ({
            ...(await packed(clip.spriteSheet(input))),
            hardEdges: false,
          }),
        },
      };
    }),
    state("loading", "Making the sheet", () => ({
      clip: paperSheet(),
      handlers: { "clips.spriteSheet": async () => await pending() },
    })),
    state("unreadable", "Sheet can't be read", () => ({
      clip: paperSheet(),
      handlers: { "clips.spriteSheet": fail("CLIP_UNAVAILABLE") },
    })),
  ],
};
