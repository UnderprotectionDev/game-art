// A small stateful Godot core for the UI kit screens and the state workbench.
// It answers like the Rust core; the core's own tests own the exact rules.
import type {
  GodotDeliveryInput,
  GodotTarget,
  GodotUiKitDelivery,
  GodotUiKitError,
  GodotUiKitInput,
  GodotUiKitListedPicture,
  GodotUiKitPicture,
  GodotUiKitPieceView,
  GodotUiKitView,
  NineSliceSettings,
  StartGodotUiKitInput,
  UiKitPiece,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";

import { deliveryIds } from "./godot-clip-fake";

type OnDisk = "same" | "edited" | "missing";
/** A picture, the Theme or the manifest. */
type FileKey = UiKitPiece | "theme" | "manifest";
type OpenFile = Extract<
  GodotUiKitView["disk"],
  { kind: "open" }
>["files"][number]["now"];

export const kitIds = {
  projectId: "77777777-7777-4777-8777-777777777777",
  kitId: "0b300000-1111-4111-8111-111111111111",
} as const;

const order = [
  "panel",
  "frame",
  "ready",
  "waiting",
  "unavailable",
  "other",
] as const satisfies readonly UiKitPiece[];
const assets = {
  panel: "0a300000",
  ready: "0a310000",
  unavailable: "0a320000",
  waiting: "0a330000",
  frame: "0a340000",
  other: "0a350000",
} as const satisfies Record<UiKitPiece, string>;

const folder = "res://gameartcraft/brass_ui_kit";
const manifestName = "ui_manifest.json";
const themeName = "brass_ui_kit.tres";
const pathOf = (name: string) => `${folder}/${name}`;
const nameOf = (piece: UiKitPiece) => `ui_${piece}.png`;

const block = (piece: UiKitPiece) => piece === "panel" || piece === "frame";

/** The Revision's ID ends in its number. */
export const kitPicture = (
  piece: UiKitPiece,
  number: number
): GodotUiKitPicture => ({
  assetId: `${assets[piece]}-2222-4222-8222-222222222222`,
  revision: {
    revisionId: `${assets[piece]}-3333-4333-8333-33333333333${number}`,
    number,
  },
  width: block(piece) ? 48 : 72,
  height: block(piece) ? 48 : 24,
  sha256: String(number).repeat(64),
});

export const buttonStates: readonly UiKitPiece[] = [
  "ready",
  "waiting",
  "unavailable",
];

/** Equal margins, or others across than down. */
export const kitMargins = (
  across: number,
  down = across
): NineSliceSettings => ({
  left: across,
  top: down,
  right: across,
  bottom: down,
  across: "stretch",
  down: "stretch",
  centre: "draw",
});

/** Godot has a place for these. */
const slotted: ReadonlySet<UiKitPiece> = new Set([
  "panel",
  "ready",
  "unavailable",
]);

const sameMargins = (
  one: NineSliceSettings | null | undefined,
  other: NineSliceSettings | null | undefined
) => JSON.stringify(one ?? null) === JSON.stringify(other ?? null);

const keyOf = ({
  piece,
  name,
}: Pick<GodotUiKitDelivery["files"][number], "piece" | "name">): FileKey =>
  piece ?? (name === themeName ? "theme" : "manifest");

export interface FakeUiKitOptions {
  target?: GodotTarget;
  plan?: readonly UiKitPiece[];
  approved?: readonly UiKitPiece[];
  /** Approved without saved margins. */
  unsliced?: readonly UiKitPiece[];
  nearestFilter?: boolean;
  /** The time of the core's next answer. */
  now?: () => Date;
}

export function fakeUiKitGodot({
  target = {
    status: "ready",
    root: "/games/ormanci/game",
    deliveryFolder: "/games/ormanci/game/gameartcraft",
    resFolder: "res://gameartcraft",
    godotVersion: "4.5",
    tested: true,
  },
  plan = buttonStates,
  approved = plan,
  unsliced = [],
  nearestFilter = true,
  now = () => new Date(),
}: FakeUiKitOptions = {}) {
  const numbers = new Map(approved.map((piece) => [piece, 1]));
  /** Saved margins by Revision. */
  const saved = new Map(
    approved.flatMap((piece) =>
      slotted.has(piece) && !unsliced.includes(piece)
        ? [
            [
              kitPicture(piece, 1).revision.revisionId,
              piece === "panel" ? kitMargins(8) : kitMargins(10, 8),
            ] as const,
          ]
        : []
    )
  );
  /** What the Theme on the disk draws. Null while there is none. */
  let themed: ReadonlyMap<UiKitPiece, NineSliceSettings> | null = null;
  /** Something was added to the Theme in Godot. */
  let extended = false;
  let deliveries: GodotUiKitDelivery[] = [];
  let onDisk: string | null = null;
  let changed = new Map<FileKey, Exclude<OnDisk, "same">>();
  let found: Partial<Record<FileKey, OpenFile>> = {};
  let looks = 0;
  const failures = new Map<FileKey, GodotUiKitError>();
  const refusals = new Map<string, string>();
  const calls: { name: string; input: unknown }[] = [];

  const answer = (call: string, input: unknown) => {
    calls.push({ name: call, input });
    const refusal = refusals.get(call);
    if (refusal !== undefined) {
      throw new ORPCError(refusal);
    }
  };
  const known = (id: string) => {
    const delivery = deliveries.find(({ deliveryId }) => deliveryId === id);
    if (delivery === undefined) {
      throw new ORPCError("DELIVERY_UNAVAILABLE");
    }
    return delivery;
  };
  const put = (delivery: GodotUiKitDelivery) => {
    deliveries = deliveries.map((other) =>
      other.deliveryId === delivery.deliveryId ? delivery : other
    );
    return delivery;
  };
  const listed = (): GodotUiKitListedPicture[] =>
    onDisk === null ? [] : known(onDisk).pictures;
  const approvedOf = (piece: UiKitPiece) => {
    const number = numbers.get(piece);
    return number === undefined ? null : kitPicture(piece, number);
  };

  const marginsOf = (
    piece: UiKitPiece,
    current: GodotUiKitPicture | null,
    delivered: GodotUiKitListedPicture | null
  ): GodotUiKitPieceView["margins"] => {
    if (current === null || !slotted.has(piece)) {
      return null;
    }
    const own = saved.get(current.revision.revisionId);
    if (own !== undefined) {
      return { settings: own, saved: true };
    }
    const kept =
      delivered?.margins ?? (piece === "panel" ? null : kitMargins(0));
    return kept === null ? null : { settings: kept, saved: false };
  };

  const pieceView = (piece: UiKitPiece): GodotUiKitPieceView => {
    const current = approvedOf(piece);
    const delivered = listed().find((each) => each.piece === piece) ?? null;
    const state = changed.get(piece) ?? "same";
    const right =
      state === "same" &&
      delivered !== null &&
      delivered.revision.revisionId === current?.revision.revisionId;
    let before: GodotUiKitPieceView["before"] = right ? "same" : "delivered";
    if (delivered === null || state === "missing") {
      before = "nothing";
    } else if (state === "edited") {
      before = "edited";
    }
    const margins = marginsOf(piece, current, delivered);
    return {
      piece,
      name: nameOf(piece),
      resPath: pathOf(nameOf(piece)),
      approved: current,
      delivered,
      onDisk: delivered === null ? null : state,
      before,
      margins,
      restyles:
        current !== null &&
        slotted.has(piece) &&
        (margins === null
          ? themed?.has(piece) === true
          : changed.has("theme") ||
            !sameMargins(themed?.get(piece), margins.settings)),
      due:
        current !== null &&
        (!right || !sameMargins(margins?.settings, delivered.margins)),
    };
  };

  const manifestText = () =>
    `${JSON.stringify(
      {
        format: "gameartcraft-ui-manifest",
        version: 1,
        name: "Brass UI Kit",
        pictures: Object.fromEntries(
          listed().map(({ piece, resPath, width, height, sha256 }) => [
            piece,
            { path: resPath, width, height, sha256 },
          ])
        ),
      },
      null,
      2
    )}\n`;

  const diskOf = (): GodotUiKitView["disk"] => {
    const open = deliveries.find(({ status }) => status === "open");
    if (open !== undefined) {
      return {
        kind: "open",
        deliveryId: open.deliveryId,
        files: open.files.map(({ name, piece, before, state }) => ({
          name,
          now:
            found[keyOf({ piece, name })] ??
            (before === "same" || state === "written" ? "after" : "before"),
        })),
      };
    }
    if (onDisk === null) {
      return { kind: "new" };
    }
    return {
      kind: changed.size > 0 ? "edited" : "delivered",
      deliveryId: onDisk,
    };
  };

  const themeView = (): GodotUiKitView["theme"] => {
    const state = changed.get("theme") ?? "same";
    let before: GodotUiKitView["theme"]["before"] = "delivered";
    if (themed === null || state === "missing") {
      before = "nothing";
    } else if (state === "edited" || extended) {
      before = "edited";
    }
    return {
      name: themeName,
      resPath: pathOf(themeName),
      onDisk: themed === null ? null : state,
      before,
    };
  };

  const view = (): GodotUiKitView => {
    const state = changed.get("manifest") ?? "same";
    let before: GodotUiKitView["manifest"]["before"] = "delivered";
    if (onDisk === null || state === "missing") {
      before = "nothing";
    } else if (state === "edited") {
      before = "edited";
    }
    let text: string | null = null;
    if (onDisk !== null && state !== "missing") {
      text = state === "edited" ? '{ "mine": true }\n' : manifestText();
    }
    return {
      kitId: kitIds.kitId,
      name: "Brass UI Kit",
      target: { resFolder: "res://gameartcraft", nearestFilter },
      folder: {
        name: "brass_ui_kit",
        resPath: folder,
        exists: onDisk !== null,
      },
      manifest: {
        name: manifestName,
        resPath: pathOf(manifestName),
        onDisk: onDisk === null ? null : state,
        before,
        text,
      },
      theme: themeView(),
      pieces: order.filter((piece) => plan.includes(piece)).map(pieceView),
      seen: `seen-${looks}`,
      disk: diskOf(),
      deliveries,
    };
  };

  const start = ({ pieces, replaces, seen }: StartGodotUiKitInput) => {
    const current = view();
    const { disk, manifest } = current;
    const last = disk.kind === "new" ? null : disk.deliveryId;
    if (disk.kind === "open" || last !== replaces || current.seen !== seen) {
      throw new ORPCError("DELIVERY_CHANGED");
    }
    const deliveryId = deliveryIds[deliveries.length] ?? deliveryIds[0];
    const asked = current.pieces.filter(({ piece }) => pieces.includes(piece));
    const written = asked.map(
      ({
        piece,
        resPath,
        approved: picture,
        delivered,
        before,
        margins,
      }): GodotUiKitListedPicture => {
        if (picture === null) {
          throw new ORPCError("KIT_UNAVAILABLE");
        }
        return {
          ...(delivered !== null && before === "same"
            ? delivered
            : { ...picture, piece, resPath, deliveryId }),
          margins: margins?.settings ?? null,
        };
      }
    );
    const at = now().toISOString();
    const delivery: GodotUiKitDelivery = {
      deliveryId,
      status: "open",
      startedAt: at,
      updatedAt: at,
      kitId: kitIds.kitId,
      name: "Brass UI Kit",
      pieces: asked.map(({ piece }) => piece),
      pictures: order.flatMap(
        (piece) =>
          written.find((each) => each.piece === piece) ??
          listed().find((each) => each.piece === piece) ??
          []
      ),
      replaces,
      resFolder: folder,
      files: [
        ...asked.map(({ piece, name, resPath, before }) => ({
          piece,
          name,
          resPath,
          before,
          state: "waiting" as const,
        })),
        ...[
          ...(asked.some(({ restyles }) => restyles) ? [current.theme] : []),
          manifest,
        ].map(({ name, resPath, before }) => ({
          piece: null,
          name,
          resPath,
          before,
          state: "waiting" as const,
        })),
      ],
      failure: null,
    };
    deliveries = [delivery, ...deliveries];
    found = {};
    return delivery;
  };

  const advance = (deliveryId: string) => {
    const delivery = known(deliveryId);
    const next = delivery.files.find(({ state }) => state === "waiting");
    if (delivery.status !== "open" || next === undefined) {
      throw new ORPCError("DELIVERY_CHANGED");
    }
    const updatedAt = now().toISOString();
    const failure = failures.get(keyOf(next)) ?? null;
    if (failure !== null) {
      return put({ ...delivery, updatedAt, failure });
    }
    looks += 1;
    const last = keyOf(next) === "manifest";
    if (last) {
      onDisk = deliveryId;
      const renewed = new Set(delivery.files.map(keyOf));
      if (renewed.has("theme")) {
        extended = false;
        themed = new Map(
          delivery.pictures.flatMap(({ piece, margins }) =>
            margins === null ? [] : [[piece, margins] as const]
          )
        );
      }
      changed = new Map([...changed].filter(([key]) => !renewed.has(key)));
    }
    return put({
      ...delivery,
      updatedAt,
      failure,
      files: delivery.files.map((file) =>
        file === next ? { ...file, state: "written" } : file
      ),
      status: last ? "delivered" : "open",
    });
  };

  const giveBack = (deliveryId: string) => {
    const delivery = known(deliveryId);
    if (delivery.status !== "open") {
      throw new ORPCError("DELIVERY_CHANGED");
    }
    looks += 1;
    return put({
      ...delivery,
      status: "returned",
      updatedAt: now().toISOString(),
      failure: null,
      files: delivery.files.map((file) => ({
        ...file,
        state:
          file.before !== "same" && file.state === "written"
            ? "restored"
            : "untouched",
      })),
    });
  };

  return {
    calls,
    deliveries: () => deliveries,
    /** The core's look at the files. */
    view,
    /** Approves a piece, or a newer Revision of it. */
    approve: (piece: UiKitPiece) => {
      looks += 1;
      numbers.set(piece, (numbers.get(piece) ?? 0) + 1);
    },
    /** Saves margins for the approved Revision of a piece. */
    slice: (piece: UiKitPiece, settings: NineSliceSettings) => {
      const current = approvedOf(piece);
      if (current !== null) {
        looks += 1;
        saved.set(current.revision.revisionId, settings);
      }
    },
    /** Adds something to the Theme in Godot that we don't look after. */
    extendTheme: () => {
      looks += 1;
      extended = true;
    },
    /** Delivers pieces as an earlier visit would have. `files` stops it after
     * that many. */
    deliver: (
      pieces: readonly UiKitPiece[] = approved,
      files = Number.POSITIVE_INFINITY
    ) => {
      const { deliveryId, files: all } = start({
        ...kitIds,
        pieces: [...pieces],
        replaces: onDisk,
        seen: view().seen,
      });
      for (let step = 0; step < Math.min(files, all.length); step += 1) {
        advance(deliveryId);
      }
      return deliveryId;
    },
    giveBack,
    /** Changes a file the way Godot or a person would. */
    edit: (file: FileKey, state: Exclude<OnDisk, "same"> = "edited") => {
      looks += 1;
      changed.set(file, state);
    },
    /** What the core finds at the paths of the open delivery. */
    find: (files: typeof found) => {
      found = files;
    },
    failWrite: (file: FileKey, failure?: GodotUiKitError) => {
      if (failure === undefined) {
        failures.delete(file);
      } else {
        failures.set(file, failure);
      }
    },
    /** Makes the core turn a call down. */
    refuse: (call: string, error: string) => {
      refusals.set(call, error);
    },
    handlers: {
      godotTarget: () => target,
      godotUiKit: (input: GodotUiKitInput) => {
        answer("godotUiKit", input);
        return view();
      },
      startGodotUiKit: (input: StartGodotUiKitInput) => {
        answer("startGodotUiKit", input);
        return start(input);
      },
      advanceGodotUiKit: (input: GodotDeliveryInput) => {
        answer("advanceGodotUiKit", input);
        return advance(input.deliveryId);
      },
      returnGodotUiKit: (input: GodotDeliveryInput) => {
        answer("returnGodotUiKit", input);
        return giveBack(input.deliveryId);
      },
    },
  };
}
export type FakeUiKitGodot = ReturnType<typeof fakeUiKitGodot>;
