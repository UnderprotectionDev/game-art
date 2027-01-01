// Throwaway state workbench: Paper's 13.2 and 13.3 on the Walk clip, against a
// stateful fake Godot core.
import type { SpriteSheetInput } from "@gameartcraft/contracts";
import { useMemo } from "react";

import { clipIds } from "../../../../../tests/clip-editor-fake";
import {
  fakeGodot,
  sheetOf,
  walkWithF5,
  walkWithoutF5,
} from "../../../../../tests/godot-clip-fake";
import type {
  FakeGodot,
  FakeGodotOptions,
} from "../../../../../tests/godot-clip-fake";
import type { GodotPlace } from "../../animations/ui/clip-editor/clip-editor-env";
import { GodotClipDelivery } from "../../exports/ui/godot/godot-clip-delivery";
import { project } from "../fixtures";
import { mockCore, pending } from "../mock-core";
import { click, staticAction } from "../play";
import type { Scene, StateDef } from "../workbench";
import { ClipScene, LibraryShell, shellHandlers } from "./clip-editor";
import { approvedPaper, packed } from "./sprite-sheet";

/** Paper's first delivery is of an R2 that leaves F5 out. */
const firstWalk = { ...walkWithoutF5, revision: walkWithF5.revision };

const names: GodotPlace["names"] = {
  effect: false,
  character: "Warden",
  clip: "Walk",
  title: "Warden · Walk",
  base: "R2",
  candidate: "C-211",
  next: "R3",
  asset: "A-15",
};

function godotCore(id: string, godot: FakeGodot) {
  return mockCore(
    {
      ...shellHandlers,
      "clips.spriteSheet": async ({ revisionId }: SpriteSheetInput) =>
        await packed(sheetOf(godot.contentOf(revisionId ?? ""))),
      ...Object.fromEntries(
        Object.entries(godot.handlers).map(([name, handler]) => [
          `exports.${name}`,
          handler,
        ])
      ),
    },
    id
  );
}

function Delivery({
  id,
  godot,
  place,
}: {
  id: string;
  godot: FakeGodot;
  place: GodotPlace;
}) {
  const core = useMemo(() => godotCore(id, godot), [godot, id]);
  return (
    <GodotClipDelivery
      orpc={core}
      project={project}
      place={place}
      chooseGodotRoot={async () => await pending()}
      showDelivery={async () => await pending()}
    />
  );
}

function GodotScene({ id, godot }: { id: string; godot: FakeGodot }) {
  const core = useMemo(() => godotCore(`${id}-shell`, godot), [godot, id]);
  return (
    <LibraryShell core={core}>
      <Delivery
        id={id}
        godot={godot}
        place={{
          assetId: clipIds.assetId,
          revision: walkWithF5.revision,
          names,
          from: "Library",
          onLeave: staticAction,
          onBack: staticAction,
        }}
      />
    </LibraryShell>
  );
}

/** The way in from the sprite sheet of R2. */
const sheetClip = approvedPaper();
const sheetGodot = fakeGodot({ revisions: [firstWalk] });
const fromSheet: StateDef = {
  id: "from-sheet",
  label: "Deliver to Godot…",
  group: "13 Godot delivery",
  render: () => (
    <ClipScene
      id="from-sheet"
      clip={sheetClip}
      openSheet
      handlers={{
        "clips.spriteSheet": async (input: SpriteSheetInput) =>
          await packed(sheetClip.spriteSheet(input)),
      }}
      renderGodot={(place) => (
        <Delivery id="from-sheet-godot" godot={sheetGodot} place={place} />
      )}
    />
  ),
  play: async (root) => {
    await click(root, "button", "Deliver to Godot…");
  },
};

/** A core whose clock is set by hand. */
function dated(options: FakeGodotOptions = {}) {
  let now = new Date("2026-12-18T15:20:00");
  const godot = fakeGodot({ now: () => now, ...options });
  return {
    godot,
    today: (hours: number, minutes: number) => {
      now = new Date();
      now.setHours(hours, minutes);
    },
  };
}

const first = (options?: FakeGodotOptions) =>
  dated({ revisions: [firstWalk], ...options });

/** R1 was delivered on an earlier day. */
function second(options: FakeGodotOptions = {}) {
  const core = dated({
    scenes: { names: ["forest_level.tscn"], complete: true },
    ...options,
  });
  core.godot.deliver(walkWithoutF5);
  return core;
}

/** The second delivery stopped after its picture. */
function halfway(core = second()) {
  core.today(14, 32);
  const id = core.godot.deliver(walkWithF5, 1);
  core.godot.failWrite("animation", "READ_BACK_FAILED");
  core.godot.handlers.advanceGodotClip({
    projectId: project.id,
    deliveryId: id,
  });
  return core.godot;
}

const state = (
  id: string,
  label: string,
  make: () => FakeGodot,
  play?: StateDef["play"]
): StateDef => {
  let made: FakeGodot | undefined;
  return {
    id,
    label,
    group: "13 Godot delivery",
    render: () => {
      made ??= make();
      return <GodotScene id={id} godot={made} />;
    },
    play,
  };
};

const deliver = async (root: HTMLElement) => {
  await click(root, "button", "Deliver 2 files");
};
const openTab = (name: string) => async (root: HTMLElement) => {
  await click(root, '[role="tab"]', name);
};

function checked() {
  const { godot } = first();
  godot.check(godot.deliver(firstWalk), {
    import: "ok",
    order: "ok",
    timing: "ok",
    footLine: "ok",
    trimmedEdges: "unchecked",
  });
  return godot;
}

function edited(change: Parameters<FakeGodot["edit"]>[0]) {
  const { godot } = second();
  godot.edit(change);
  return godot;
}

/** Someone held F1 and F6 longer in Godot. */
const longer = walkWithoutF5.frames.map((frame) =>
  frame.durationMs === 160 ? { ...frame, durationMs: 240 } : frame
);

function receipt() {
  const { godot, today } = second();
  today(14, 36);
  godot.deliver(walkWithF5);
  return godot;
}

export const godotClipScene: Scene = {
  id: "godot-clip",
  title: "Godot clip delivery",
  width: 1440,
  height: 900,
  states: [
    fromSheet,
    state("first", "13.2 Single walk", () => first().godot),
    state(
      "writing",
      "13.2 Writing",
      () => {
        const { godot } = first();
        const { advanceGodotClip } = godot.handlers;
        godot.handlers.advanceGodotClip = (input) =>
          godot.deliveries()[0]?.picture.state === "written"
            ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The second file is never done here.
              (pending() as never)
            : advanceGodotClip(input);
        return godot;
      },
      deliver
    ),
    state("checked", "13.2 Check recorded", checked),
    state("redelivery", "13.3 Redelivery", () => second().godot),
    state("receipt", "13.3 Receipt", receipt),
    state("edited", "13.3 Edited outside", () =>
      edited({
        animation: "edited",
        timing: longer,
      })
    ),
    state("failed", "13.3 Not finished", () => halfway()),
    state("stopped", "13.3 Stopped", () => {
      const { godot, today } = second();
      today(14, 32);
      godot.giveBack(godot.deliver(walkWithF5, 1));
      return godot;
    }),
    state(
      "check-form",
      "Record my check",
      receipt,
      async (root: HTMLElement) => {
        await click(root, "button", "Record my check");
        await click(root, '[data-answer="ok"] [role="radio"]');
      }
    ),
    state("playback", "Playback", () => second().godot, openTab("Playback")),
    state(
      "compare-open",
      "Not finished, compared",
      () => halfway(),
      openTab("Compare")
    ),
    state(
      "soft-default",
      "Project without nearest filter",
      () => first({ nearestFilter: false }).godot
    ),
    state("first-receipt", "First receipt", () => {
      const { godot, today } = first();
      today(14, 36);
      godot.deliver(firstWalk);
      return godot;
    }),
    state("first-failed", "First delivery not finished", () => {
      const { godot, today } = first();
      today(14, 32);
      const deliveryId = godot.deliver(firstWalk, 1);
      godot.failWrite("animation", "DISK_FULL");
      godot.handlers.advanceGodotClip({ projectId: project.id, deliveryId });
      return godot;
    }),
    state("first-stopped", "First delivery stopped", () => {
      const { godot, today } = first();
      today(14, 32);
      godot.giveBack(godot.deliver(firstWalk, 1));
      return godot;
    }),
    state("edited-other", "More than the timing edited", () =>
      edited({ animation: "edited" })
    ),
    state("missing", "Both files missing", () =>
      edited({ animation: "missing", picture: "missing" })
    ),
    state("kept-timing", "Kept timing, new Revision", () => {
      const { godot } = second();
      godot.edit({ animation: "edited", timing: longer });
      godot.deliver(walkWithoutF5, 2, "godot");
      return godot;
    }),
    state("foreign", "Both files changed while open", () => {
      const godot = halfway();
      godot.find({ picture: "other", animation: "missing" });
      return godot;
    }),
    state("left", "Files left alone", () => {
      const godot = halfway();
      godot.find({ animation: "other" });
      godot.giveBack(godot.deliveries()[0].deliveryId);
      return godot;
    }),
    state(
      "refused",
      "Delivery refused",
      () => {
        const { godot } = first();
        godot.refuse("startGodotClip", "FILE_OCCUPIED");
        return godot;
      },
      deliver
    ),
    state("unreadable", "Files can't be checked", () => {
      const { godot } = first();
      godot.refuse("godotClip", "HISTORY_UNREADABLE");
      return godot;
    }),
  ],
};
