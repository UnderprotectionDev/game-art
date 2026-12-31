// Throwaway state workbench: Paper's 13.5 manifest screens of a UI kit,
// against a stateful fake Godot core.
import type { DrawNineSliceInput, UiKitPiece } from "@gameartcraft/contracts";
import { useMemo } from "react";

import {
  buttonStates,
  fakeUiKitGodot,
  kitIds,
  kitMargins,
  kitPicture,
} from "../../../../../tests/godot-ui-kit-fake";
import type {
  FakeUiKitGodot,
  FakeUiKitOptions,
} from "../../../../../tests/godot-ui-kit-fake";
import { GodotUiKitDelivery } from "../../exports/ui/godot/godot-ui-kit-delivery";
import { ProjectCreation } from "../../projects/ui/project-creation";
import { project } from "../fixtures";
import { mockCore, pending } from "../mock-core";
import { click, staticAction } from "../play";
import type { Scene, StateDef } from "../workbench";

const fills = {
  "0a30": "#38092a",
  "0a31": "#d9951c",
  "0a32": "#625d58",
  "0a33": "#3c516e",
  "0a34": null,
  "0a35": "#4c6b3a",
} as const;

/** A brass frame around the colour of its piece, like Paper's pictures. */
function painted(revisionId: string) {
  const piece = Object.entries(fills).find(([id]) => revisionId.startsWith(id));
  const block = piece?.[0] === "0a30" || piece?.[0] === "0a34";
  const [width, height] = block ? [48, 48] : [72, 24];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) {
    const layers = [
      ["#3b2110", 0],
      ["#b8791f", 1],
      ["#6b3d12", 2],
    ] as const;
    for (const [color, inset] of layers) {
      context.fillStyle = color;
      context.fillRect(inset, inset, width - inset * 2, height - inset * 2);
    }
    context.clearRect(3, 3, width - 6, height - 6);
    if (piece?.[1]) {
      const [, fill] = piece;
      context.fillStyle = fill;
      context.fillRect(3, 3, width - 6, height - 6);
    }
    if (!revisionId.endsWith("1")) {
      context.fillStyle = "#e8c063";
      context.fillRect(width / 2 - 4, 7, 8, 2);
      context.fillRect(width / 2 - 2, 9, 4, 6);
      context.fillRect(width / 2 - 4, 15, 8, 2);
    }
  }
  return canvas;
}

/** Corners as they are, the rest stretched, like the core draws it. */
function drawNineSlice({
  revisionId,
  width,
  height,
  settings: { left, top, right, bottom },
}: DrawNineSliceInput) {
  const source = painted(revisionId);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) {
    context.imageSmoothingEnabled = false;
    const columns = [
      [0, left, 0, left],
      [left, source.width - left - right, left, width - left - right],
      [source.width - right, right, width - right, right],
    ] as const;
    const rows = [
      [0, top, 0, top],
      [top, source.height - top - bottom, top, height - top - bottom],
      [source.height - bottom, bottom, height - bottom, bottom],
    ] as const;
    for (const [x, w, toX, toW] of columns) {
      for (const [y, h, toY, toH] of rows) {
        context.drawImage(source, x, y, w, h, toX, toY, toW, toH);
      }
    }
  }
  return { width, height, image: canvas.toDataURL("image/png") };
}

function Delivery({ id, godot }: { id: string; godot: FakeUiKitGodot }) {
  const core = useMemo(
    () =>
      mockCore(
        {
          "projects.current": () => project,
          "jobs.list": () => [],
          "library.list": () => [],
          "assets.approvedRevisionPreview": ({
            revisionId,
          }: {
            revisionId: string;
          }) => painted(revisionId).toDataURL("image/png"),
          "uiKits.drawNineSlice": drawNineSlice,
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
  return (
    <main className="app-root">
      <ProjectCreation
        projects={core.projects}
        jobs={core.jobs}
        chooseFolder={async () => await pending()}
        codexStatus={{ label: "Connected", tone: "success" }}
        version={{ appVersion: "0.2.0", coreVersion: "0.2.0" }}
        renderConnection={() => null}
        renderWorkspace={(_project, view) => (
          <div hidden={view !== "library"} className="library-surface">
            <GodotUiKitDelivery
              orpc={core}
              project={project}
              place={{
                kitId: kitIds.kitId,
                name: "Brass UI Kit",
                assetId: kitPicture(godot.view().pieces[0]?.piece ?? "ready", 1)
                  .assetId,
                approved: "",
                onLeave: staticAction,
                onBack: staticAction,
                onNineSlice: staticAction,
                candidate: () => null,
                missing: (piece) => ({
                  label: `Review ${piece[0]?.toUpperCase()}${piece.slice(1)}`,
                  handleOpen: staticAction,
                }),
              }}
              chooseGodotRoot={async () => await pending()}
              showDelivery={async () => await pending()}
              openPicture={async () => await Promise.resolve(false)}
            />
          </div>
        )}
      />
    </main>
  );
}

const whole: readonly UiKitPiece[] = ["panel", "frame", ...buttonStates];

/** Everything approved was delivered at 15:10 today. */
function delivered(options: FakeUiKitOptions = {}) {
  let now = new Date(new Date().setHours(15, 10, 0, 0));
  const godot = fakeUiKitGodot({ now: () => now, plan: whole, ...options });
  godot.deliver();
  now = new Date(new Date().setHours(15, 42, 0, 0));
  return godot;
}

const changed = (...pieces: readonly UiKitPiece[]) => {
  const godot = delivered();
  for (const piece of pieces) {
    godot.approve(piece);
  }
  return godot;
};

const resliced = () => {
  const godot = delivered();
  godot.slice("ready", kitMargins(12, 9));
  return godot;
};

const editedTheme = () => {
  const godot = delivered();
  godot.edit("theme");
  return godot;
};

const state = (
  id: string,
  label: string,
  make: () => FakeUiKitGodot,
  play?: StateDef["play"]
): StateDef => {
  let made: FakeUiKitGodot | undefined;
  return {
    id,
    label,
    group: "Asset manifest",
    render: () => {
      made ??= make();
      return <Delivery id={id} godot={made} />;
    },
    play,
  };
};

/** Opens the screen that comes before a redelivery. */
const ask = async (root: HTMLElement) => {
  await click(
    root,
    ".godot-rail-actions button",
    /^(?:Deliver|Replace|Repair) /u
  );
};

const deliver = async (root: HTMLElement) => {
  await ask(root);
  await click(root, ".godot-rail-actions button", /^Redeliver /u);
};

export const godotUiKitScene: Scene = {
  id: "godot-ui-kit",
  title: "Godot UI kit and asset manifest",
  width: 1440,
  height: 900,
  states: [
    state("complete", "13.5 Three states and their files", () =>
      delivered({ plan: buttonStates })
    ),
    state("whole-kit", "13.5 Five pictures", () => delivered()),
    state("missing", "13.5 Missing states", () => {
      const godot = fakeUiKitGodot({ approved: ["ready", "unavailable"] });
      godot.deliver(["ready"]);
      return godot;
    }),
    state("updated", "13.5 Waiting updated", () => changed("waiting"), deliver),
    state(
      "updated-two",
      "Two pictures updated",
      () => changed("waiting", "panel"),
      deliver
    ),
    state("first", "13.5 First delivery", () =>
      fakeUiKitGodot({ plan: whole })
    ),
    state(
      "first-sizes",
      "First delivery, panel sizes",
      () => fakeUiKitGodot({ plan: whole }),
      async (root) => {
        await click(root, '[role="tab"]', "Panel sizes");
      }
    ),
    state("first-buttons", "First delivery of a button", () =>
      fakeUiKitGodot({ nearestFilter: false })
    ),
    state("first-frame", "First delivery of a frame", () =>
      fakeUiKitGodot({ plan: ["frame"] })
    ),
    state("missing-margins", "First delivery, panel without margins", () =>
      fakeUiKitGodot({ plan: whole, unsliced: ["panel"] })
    ),
    state(
      "redeliver",
      "13.5 Before a redelivery",
      () => changed("waiting"),
      ask
    ),
    state(
      "redeliver-two",
      "Before two redeliveries, one with older margins",
      () => changed("waiting", "ready"),
      ask
    ),
    state(
      "redeliver-edited",
      "Before an edited Waiting is replaced",
      () => {
        const godot = delivered();
        godot.edit("waiting");
        return godot;
      },
      ask
    ),
    state("ready-updated", "Ready updated", () => changed("ready"), deliver),
    state("new-margins", "New margins for Ready", resliced),
    state(
      "new-margins-ask",
      "Before the Theme gets new margins",
      resliced,
      ask
    ),
    state("theme-edited", "Theme edited outside", editedTheme),
    state(
      "theme-edited-ask",
      "Before an edited Theme is replaced",
      editedTheme,
      ask
    ),
    state("changed", "A newer Waiting is approved", () => changed("waiting")),
    state("edited", "Waiting edited outside", () => {
      const godot = delivered();
      godot.edit("waiting");
      return godot;
    }),
    state("deleted", "Ready deleted", () => {
      const godot = delivered();
      godot.edit("ready", "missing");
      return godot;
    }),
    state("manifest-edited", "Manifest edited outside", () => {
      const godot = delivered();
      godot.edit("manifest");
      return godot;
    }),
    state(
      "manifest-file",
      "Manifest file",
      () => delivered(),
      async (root) => {
        await click(root, '[role="tab"]', "Manifest file");
      }
    ),
    state(
      "open-failed",
      "A file doesn't open",
      () => delivered(),
      async (root) => {
        await click(root, ".godot-kit-rows button", "Open file");
      }
    ),
    state(
      "writing",
      "Writing",
      () => {
        const godot = changed("waiting", "ready");
        const { advanceGodotUiKit } = godot.handlers;
        godot.handlers.advanceGodotUiKit = (input) =>
          godot.deliveries()[0]?.files[0]?.state === "written"
            ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The second file is never done here.
              (pending() as never)
            : advanceGodotUiKit(input);
        return godot;
      },
      deliver
    ),
    state("failed", "Not finished", () => {
      const godot = changed("ready", "waiting");
      const deliveryId = godot.deliver(["ready", "waiting"], 1);
      godot.failWrite("waiting", "DISK_FULL");
      godot.handlers.advanceGodotUiKit({ projectId: project.id, deliveryId });
      return godot;
    }),
    state(
      "stopped",
      "Stopped",
      () => {
        const godot = changed("waiting");
        godot.deliver(["waiting"], 1);
        return godot;
      },
      async (root) => {
        await click(root, "button", /^Go back/u);
      }
    ),
    state(
      "refused",
      "Delivery refused",
      () => {
        const godot = fakeUiKitGodot({ plan: whole });
        godot.refuse("startGodotUiKit", "FILE_OCCUPIED");
        return godot;
      },
      ask
    ),
    state("unreadable", "Files can't be checked", () => {
      const godot = delivered();
      godot.refuse("godotUiKit", "HISTORY_UNREADABLE");
      return godot;
    }),
  ],
};
