// Throwaway state workbench: Paper's 13.7 to 13.10 on the Warden's directions,
// against a stateful fake Godot core.
import type { Facing, SpriteSheetInput } from "@gameartcraft/contracts";
import { useMemo } from "react";

import east from "../../../../../../../.claude/skills/verify-gameartcraft/journeys/character-art/east.png";
import northEast from "../../../../../../../.claude/skills/verify-gameartcraft/journeys/character-art/north-east.png";
import northWest from "../../../../../../../.claude/skills/verify-gameartcraft/journeys/character-art/north-west.png";
import north from "../../../../../../../.claude/skills/verify-gameartcraft/journeys/character-art/north.png";
import southWest from "../../../../../../../.claude/skills/verify-gameartcraft/journeys/character-art/south-west.png";
import south from "../../../../../../../.claude/skills/verify-gameartcraft/journeys/character-art/south.png";
import west from "../../../../../../../.claude/skills/verify-gameartcraft/journeys/character-art/west.png";
import {
  characterAssetId,
  directionSheet,
  fakeGodotSet,
  jumps,
  walkOf,
  walks,
} from "../../../../../tests/godot-clip-set-fake";
import type {
  FakeGodotSet,
  FakeSetOptions,
} from "../../../../../tests/godot-clip-set-fake";
import { GodotClipSetDelivery } from "../../exports/ui/godot/godot-clip-set-delivery";
import { project } from "../fixtures";
import { mockCore, pending } from "../mock-core";
import { click, staticAction } from "../play";
import type { Scene, StateDef } from "../workbench";
import { LibraryShell, shellHandlers } from "./clip-editor";

const art: Record<Facing, string> = {
  n: north,
  ne: northEast,
  e: east,
  se: southWest,
  s: south,
  sw: southWest,
  w: west,
  nw: northWest,
};

async function loaded(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** The knight in every cell, one row up in the even ones. */
async function sheetPicture(
  godot: FakeGodotSet,
  revisionId: string | null = ""
) {
  const clip = godot.revisionOf(revisionId ?? "");
  const sheet = directionSheet(clip);
  const canvas = document.createElement("canvas");
  canvas.width = sheet.width;
  canvas.height = sheet.height;
  const context = canvas.getContext("2d");
  const image = await loaded(art[clip.facing]);
  const { cell, pivot } = clip;
  for (const [index, { rootOffset, repeats, id }] of clip.frames.entries()) {
    const step = rootOffset === 0 && repeats === null && id % 2 === 0 ? 1 : 0;
    context?.save();
    context?.translate(
      index * cell.width + pivot.x,
      pivot.y - 60 - rootOffset - step
    );
    if (clip.facing === "se") {
      context?.scale(-1, 1);
    }
    context?.drawImage(image, -32, 0);
    context?.restore();
  }
  return { ...sheet, picture: canvas.toDataURL("image/png") };
}

function SetScene({ id, godot }: { id: string; godot: FakeGodotSet }) {
  const core = useMemo(
    () =>
      mockCore(
        {
          ...shellHandlers,
          "clips.spriteSheet": async ({ revisionId }: SpriteSheetInput) =>
            await sheetPicture(godot, revisionId),
          ...Object.fromEntries(
            Object.entries(godot.handlers).map(([name, handler]) => [
              `exports.${name}`,
              handler,
            ])
          ),
        },
        id
      ),
    [godot, id]
  );
  const [first] = godot.deliveries();
  return (
    <LibraryShell core={core}>
      <GodotClipSetDelivery
        orpc={core}
        project={project}
        place={{
          characterAssetId,
          characterName: "Warden",
          action:
            first?.action ??
            (godot.resourceName.includes("jump") ? "Jump" : "Walk"),
          from: "Library",
          onLeave: staticAction,
          onBack: staticAction,
        }}
        chooseGodotRoot={async () => await pending()}
        showDelivery={async () => await pending()}
      />
    </LibraryShell>
  );
}

function dated(options: FakeSetOptions = {}) {
  let now = new Date("2026-12-18T15:20:00");
  const godot = fakeGodotSet({ now: () => now, ...options });
  return {
    godot,
    today: (hours: number, minutes: number) => {
      now = new Date();
      now.setHours(hours, minutes);
    },
  };
}

const redrawn = walkOf("nw", 2, 8);

/** Eight walks are in Godot, and north-west is approved again. */
function changed(options: FakeSetOptions = {}) {
  const core = dated({
    scenes: { names: ["forest_level.tscn"], complete: true },
    ...options,
  });
  core.godot.deliver();
  core.godot.approve(redrawn);
  core.today(14, 32);
  return core;
}

function retimed() {
  const { godot } = changed();
  godot.retime("nw", { 1: 240, 5: 240 });
  return godot;
}

const longStep = (godot: FakeGodotSet, files: number) => {
  const { advanceGodotClipSet } = godot.handlers;
  godot.handlers.advanceGodotClipSet = (input) =>
    (godot
      .deliveries()[0]
      ?.files.filter(({ state: written }) => written === "written").length ??
      0) >= files
      ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- This file is never done here.
        (pending() as never)
      : advanceGodotClipSet(input);
  return godot;
};

/** The first delivery stopped after its first pictures. */
function halfFirst(files = 3) {
  const { godot, today } = dated();
  today(14, 32);
  godot.deliver(null, files);
  return godot;
}

const state = (
  id: string,
  label: string,
  make: () => FakeGodotSet,
  play?: StateDef["play"]
): StateDef => {
  let made: FakeGodotSet | undefined;
  return {
    id,
    label,
    group: "13 Godot directions",
    render: () => {
      made ??= make();
      return <SetScene id={id} godot={made} />;
    },
    play,
  };
};

const openTab = (name: string) => async (root: HTMLElement) => {
  await click(root, '[role="tab"]', name);
};
const press = (name: string) => async (root: HTMLElement) => {
  await click(root, "button", name);
};
const jumpCore = () =>
  dated({ action: "Jump", character: "Knight", clips: jumps });

export const godotClipSetScene: Scene = {
  id: "godot-clip-set",
  title: "Godot direction set delivery",
  width: 1440,
  height: 900,
  states: [
    state("first", "13.7 Eight walks", () => dated().godot),
    state("jump", "13.8 Jump", () => jumpCore().godot),
    state("redelivery", "13.9 One direction", () => changed().godot),
    state("receipt", "13.10 Receipt", () => {
      const { godot, today } = changed();
      today(14, 36);
      godot.deliver();
      return godot;
    }),
    state(
      "writing",
      "13.9 Writing",
      () => longStep(changed().godot, 1),
      press("Redeliver walk_nw")
    ),
    state("failed", "13.9 Not finished", () => {
      const { godot } = changed();
      godot.failWrite(godot.resourceName, "READ_BACK_FAILED");
      const deliveryId = godot.deliver(null, 1);
      godot.handlers.advanceGodotClipSet({ projectId: project.id, deliveryId });
      return godot;
    }),
    state("stopped", "13.9 Stopped", () => {
      const { godot } = changed();
      godot.giveBack(godot.deliver(null, 1));
      return godot;
    }),
    state("checked", "13.9 Check recorded", () => {
      const { godot } = changed();
      godot.check(godot.deliver(), {
        import: "ok",
        order: "ok",
        timing: "ok",
        footLine: "ok",
        trimmedEdges: "unchecked",
      });
      return godot;
    }),
    state("edited", "13.9 Edited outside", retimed),
    state(
      "directions",
      "Pick the directions",
      () => changed().godot,
      openTab("Directions")
    ),
    state(
      "jump-directions",
      "Jump, directions",
      () => jumpCore().godot,
      openTab("Directions")
    ),
    state("playback", "Playback", () => dated().godot, openTab("Playback")),
    state(
      "partly",
      "Five approved",
      () => dated({ clips: walks.slice(0, 5) }).godot
    ),
    state(
      "first-writing",
      "First delivery, writing",
      () => longStep(dated().godot, 4),
      press("Deliver 9 files")
    ),
    state("first-failed", "First delivery, not finished", () => halfFirst()),
    state("first-stopped", "First delivery, stopped", () => {
      const godot = halfFirst();
      godot.giveBack(godot.deliveries()[0].deliveryId);
      return godot;
    }),
    state("first-receipt", "First receipt", () => {
      const { godot, today } = dated();
      today(14, 36);
      godot.deliver();
      return godot;
    }),
    state("many", "Three directions", () => {
      const { godot } = changed();
      godot.approve(walkOf("n", 2, 8));
      godot.approve(walkOf("e", 2, 8));
      return godot;
    }),
    state(
      "newer",
      "Newer, not picked",
      () => {
        const { godot } = changed();
        godot.approve(walkOf("n", 2, 8));
        return godot;
      },
      async (root) => {
        await click(root, '[role="tab"]', "Directions");
        await click(root, 'button.godot-card[aria-label^="North, "]');
        await click(root, '[role="tab"]', "Compare");
      }
    ),
    state("loses", "An edit would be lost", () => {
      const { godot } = changed();
      godot.rework("e");
      return godot;
    }),
  ],
};
