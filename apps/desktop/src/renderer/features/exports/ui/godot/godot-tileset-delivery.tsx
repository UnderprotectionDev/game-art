import { recordGodotTilesetCheckInputSchema } from "@gameartcraft/contracts";
import type { GodotTilesetView } from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import type { TilesetPlace } from "../../../tilesets/ui/sent-tilesets";
import { deliveryOf } from "./delivery-env";
import type { DeliveryView } from "./delivery-kind";
import { DeliveryScreens } from "./delivery-screens";
import type { DeliveryState, GodotDeliveryProps } from "./delivery-screens";
import {
  changedFiles,
  count,
  revisionName,
  sameRevision,
} from "./delivery-words";
import {
  CannotDeliver,
  newerSources,
  OutOfDate,
} from "./tileset-blocked-screens";
import { TilesetProvider } from "./tileset-env";
import {
  tilesetDelivery,
  tilesetDeliveryView,
  tilesetKind,
} from "./tileset-kind";
import {
  FirstTilesetDelivery,
  TilesetEditedOutside,
  TilesetRedelivery,
} from "./tileset-prepare-screens";
import { lookAtFiles, useGodotDelivery } from "./use-godot-delivery";

import "./godot-tileset-delivery.css";

/** The screen that stops every new delivery of this Revision. */
function blockedBy({ origin, problems }: GodotTilesetView) {
  const [changed, ...others] = newerSources(origin);
  if (origin !== null && changed !== undefined) {
    return <OutOfDate origin={origin} newer={[changed, ...others]} />;
  }
  const [problem, ...more] = problems;
  return problems.length === 0 ? undefined : (
    <CannotDeliver problems={[problem, ...more]} />
  );
}

/** Before a delivery of a Revision that isn't on the disk. */
function PrepareTileset({ view }: { view: DeliveryView }) {
  const { disk } = view;
  if (disk.kind === "new" || disk.kind === "open") {
    return <FirstTilesetDelivery />;
  }
  const before = deliveryOf(view, disk.deliveryId);
  return disk.kind === "edited" ? (
    <TilesetEditedOutside {...{ before, disk }} />
  ) : (
    <TilesetRedelivery before={before} />
  );
}

function tilesetState(tileset: GodotTilesetView): DeliveryState {
  const view = tilesetDeliveryView(tileset);
  const blocked = blockedBy(tileset);
  return {
    view,
    nextFiles: count(changedFiles(view).length, "file"),
    undecided: blocked !== undefined,
    blocked,
    prepare: <PrepareTileset view={view} />,
    holds: sameRevision(tileset.tileset),
  };
}

/** Delivers one approved platform set or terrain to the user's Godot project
 * as a TileSet, and shows what is there afterwards. */
export function GodotTilesetDelivery({
  orpc,
  project,
  place,
  chooseGodotRoot,
  showDelivery,
}: GodotDeliveryProps & {
  orpc: Pick<CoreQueryUtils, "exports" | "tilesets">;
  place: TilesetPlace;
}) {
  const { exports } = orpc;
  const { assetId, revision, onLeave, onBack } = place;
  const projectId = project.id;
  const asset = shortId("A", assetId);
  const input = { projectId, assetId, revisionId: revision.revisionId };
  const look = useQuery(
    exports.godotTileset.queryOptions({ input, ...lookAtFiles })
  );
  const lookKey = useMemo(() => exports.godotTileset.key(), [exports]);
  const godot = useGodotDelivery(projectId, look, lookKey, {
    advance: async (step) =>
      tilesetDelivery(await exports.advanceGodotTileset.call(step)),
    giveBack: async (step) =>
      tilesetDelivery(await exports.returnGodotTileset.call(step)),
    recordCheck: async (check) =>
      await exports.recordGodotTilesetCheck.call(
        recordGodotTilesetCheckInputSchema.parse(check)
      ),
    showDelivery,
  });
  const { data: view } = look;
  return (
    <TilesetProvider value={view ? { orpc, projectId, place, view } : null}>
      <DeliveryScreens
        kind={tilesetKind}
        {...{ exports, project, chooseGodotRoot, lookKey, godot }}
        place={{ from: "Tilesets", onLeave, onBack }}
        name={place.name}
        asset={asset}
        source={`${asset}/${revisionName({ revision })}`}
        state={view && tilesetState(view)}
        retrying={look.isFetching}
        deliver={() => {
          if (view !== undefined) {
            const { disk, seen } = view;
            const replaces = disk.kind === "new" ? null : disk.deliveryId;
            godot.start(async () =>
              tilesetDelivery(
                await exports.startGodotTileset.call({
                  ...input,
                  replaces,
                  seen,
                })
              )
            );
          }
        }}
      />
    </TilesetProvider>
  );
}
