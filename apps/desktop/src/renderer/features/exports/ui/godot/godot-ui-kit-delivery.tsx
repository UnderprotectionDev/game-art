import type {
  GodotUiKitFileInput,
  GodotUiKitView,
  UiKitPiece,
} from "@gameartcraft/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useMemo } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import type { KitPlace } from "../../../ui-kits/ui/kit-library";
import { replacedBy } from "./delivery-env";
import type { Delivery, DeliveryView } from "./delivery-kind";
import { DeliveryScreens } from "./delivery-screens";
import type { DeliveryState, GodotDeliveryProps } from "./delivery-screens";
import { changedFiles, count } from "./delivery-words";
import { UiKitProvider } from "./ui-kit-env";
import { uiKitDelivery, uiKitKind, uiKitView } from "./ui-kit-kind";
import { FirstKitDelivery, KitRedelivery } from "./ui-kit-prepare-screens";
import { AssetManifest, UpdatedReceipt } from "./ui-kit-screens";
import { kitOf, updatesOf } from "./ui-kit-words";
import { lookAtFiles, useGodotDelivery } from "./use-godot-delivery";

import "./godot-ui-kit-delivery.css";

/** What this visit asked for, and what it looks at. */
interface Visit {
  pieces?: readonly UiKitPiece[];
  /** What a delivery of `pieces` writes is on screen, before it writes. */
  asking?: boolean;
  /** The redelivery on screen. Null for the manifest; without it, the
   * redelivery that this visit just finished. */
  shown?: string | null;
}

function shownDelivery(
  view: DeliveryView,
  { shown }: Visit,
  running: Delivery | undefined
) {
  const id = shown === undefined ? running?.deliveryId : shown;
  const delivery = view.deliveries.find(({ deliveryId }) => deliveryId === id);
  return delivery && updatesOf(delivery, replacedBy(view, delivery)).length > 0
    ? delivery
    : undefined;
}

function kitState(
  kit: GodotUiKitView,
  visit: Visit,
  running: Delivery | undefined
): DeliveryState {
  const due = kit.pieces.flatMap(({ piece, due: is }) => (is ? [piece] : []));
  const first = kit.disk.kind === "new" && due.length > 0;
  const asked = first ? due : (visit.pieces ?? due);
  const pieces = kit.pieces.filter(({ piece }) => asked.includes(piece));
  const view = uiKitView(kit, asked);
  const shown = shownDelivery(view, visit, running);
  let prepare = <AssetManifest />;
  if (first) {
    prepare = <FirstKitDelivery />;
  } else if (visit.asking === true && pieces.length > 0) {
    prepare = <KitRedelivery pieces={pieces} />;
  } else if (shown) {
    prepare = <UpdatedReceipt delivery={shown} />;
  }
  return {
    view,
    nextFiles: count(changedFiles(view).length, "file"),
    // The screen before a delivery says what happens to edited files.
    undecided: view.pictures.some(({ before }) => before === "edited"),
    prepare,
    // The manifest is the receipt. Only a delivery that this visit put back
    // has a screen of its own.
    holds: ({ deliveryId, status }) =>
      status === "returned" && deliveryId === running?.deliveryId,
  };
}

/** Delivers the approved pictures of a UI kit to the user's Godot project and
 * shows which one is in which file. */
export function GodotUiKitDelivery({
  orpc,
  project,
  place,
  chooseGodotRoot,
  showDelivery,
  openPicture,
}: GodotDeliveryProps & {
  orpc: Pick<CoreQueryUtils, "exports" | "assets" | "uiKits">;
  place: KitPlace;
  openPicture: (input: GodotUiKitFileInput) => Promise<boolean>;
}) {
  const { exports } = orpc;
  const { kitId, name, assetId, approved, onLeave, onBack } = place;
  const projectId = project.id;
  const input = { projectId, kitId };
  const queries = useQueryClient();
  const look = useQuery(
    exports.godotUiKit.queryOptions({
      input,
      ...lookAtFiles,
      // An approval elsewhere in the app changes what is due.
      queryKey: [...exports.godotUiKit.queryKey({ input }), approved],
    })
  );
  const lookKey = useMemo(() => exports.godotUiKit.key(), [exports]);
  const visiting = useCreateStore<Visit>({});
  const visit = useSelector(visiting);
  const godot = useGodotDelivery(projectId, look, lookKey, {
    advance: async (step) => {
      const delivery = uiKitDelivery(
        await exports.advanceGodotUiKit.call(step)
      );
      if (delivery.status === "delivered") {
        // Its receipt comes next.
        visiting.setState(() => ({}));
      }
      return delivery;
    },
    giveBack: async (step) =>
      uiKitDelivery(await exports.returnGodotUiKit.call(step)),
    showDelivery,
  });
  const { data: view } = look;
  const deliver = (pieces: readonly UiKitPiece[]) => {
    if (view === undefined) {
      return;
    }
    const { disk, seen } = view;
    const replaces = disk.kind === "new" ? null : disk.deliveryId;
    visiting.setState(() => ({ pieces, asking: true }));
    godot.start(async () =>
      uiKitDelivery(
        await exports.startGodotUiKit.call({
          ...input,
          pieces: [...pieces],
          replaces,
          seen,
        })
      )
    );
  };
  const env = view && {
    orpc,
    projectId,
    place,
    view,
    openPicture,
    ask: (pieces: readonly UiKitPiece[]) => {
      visiting.setState(() => ({ pieces, asking: true }));
    },
    lookAgain: () => {
      void queries.invalidateQueries({ queryKey: lookKey });
    },
    show: (shown: string | null) => {
      visiting.setState(() => ({ shown }));
    },
  };
  const state = view && kitState(view, visit, godot.running);
  return (
    <UiKitProvider value={env ?? null}>
      <DeliveryScreens
        kind={uiKitKind}
        {...{ exports, project, chooseGodotRoot, lookKey, godot, name }}
        place={{ from: "Library", onLeave, onBack }}
        asset={shortId("A", assetId)}
        source={shortId("A", assetId)}
        state={state}
        retrying={look.isFetching}
        deliver={() => {
          if (state !== undefined) {
            deliver(kitOf(state.view.content).renews);
          }
        }}
      />
    </UiKitProvider>
  );
}
