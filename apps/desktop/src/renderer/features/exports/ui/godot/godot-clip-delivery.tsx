import { recordGodotCheckInputSchema } from "@gameartcraft/contracts";
import type { GodotClipView } from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import type { GodotPlace } from "../../../animations/ui/clip-editor/clip-editor-env";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import { ClipProvider, SheetsProvider } from "./clip-env";
import {
  clipDelivery,
  clipDeliveryView,
  clipKind,
  effectKind,
} from "./clip-kind";
import {
  EditedOutside,
  FirstDelivery,
  Redelivery,
} from "./clip-prepare-screens";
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
import { lookAtFiles, useGodotDelivery } from "./use-godot-delivery";

import "./godot-clip-delivery.css";

/** Keeping timing from Godot can leave the SpriteFrames as it is. */
function nextFiles({ disk, picture }: GodotClipView, view: DeliveryView) {
  const ours = changedFiles(view).length;
  const timing = "timing" in disk ? disk.timing : null;
  const kept =
    timing === null
      ? ours
      : Number(picture.before !== "same") + Number(timing.keptChanges);
  return kept === ours ? count(ours, "file") : `${kept} or ${ours} files`;
}

/** Before a delivery of a Revision that isn't on the disk. */
function PrepareClip({
  disk,
  view,
}: {
  disk: GodotClipView["disk"];
  view: DeliveryView;
}) {
  if (disk.kind === "new" || disk.kind === "open") {
    return <FirstDelivery />;
  }
  const before = deliveryOf(view, disk.deliveryId);
  return disk.kind === "edited" ? (
    <EditedOutside {...{ before, disk }} />
  ) : (
    <Redelivery before={before} timing={disk.timing} />
  );
}

function clipState(clip: GodotClipView): DeliveryState {
  const { disk } = clip;
  const view = clipDeliveryView(clip);
  return {
    view,
    nextFiles: nextFiles(clip, view),
    undecided: disk.kind === "delivered" && disk.timing !== null,
    prepare: <PrepareClip {...{ disk, view }} />,
    holds: sameRevision(clip.clip),
  };
}

/** Delivers one approved clip Revision to the user's Godot project, and
 * shows what is there afterwards. */
export function GodotClipDelivery({
  orpc: { clips, exports },
  project,
  place,
  chooseGodotRoot,
  showDelivery,
}: GodotDeliveryProps & {
  orpc: Pick<CoreQueryUtils, "clips" | "exports">;
  place: GodotPlace;
}) {
  const { names, revision, assetId } = place;
  const projectId = project.id;
  const input = { projectId, assetId, revisionId: revision.revisionId };
  const look = useQuery(
    exports.godotClip.queryOptions({ input, ...lookAtFiles })
  );
  const lookKey = useMemo(() => exports.godotClip.key(), [exports]);
  const godot = useGodotDelivery(projectId, look, lookKey, {
    advance: async (step) =>
      clipDelivery(await exports.advanceGodotClip.call(step)),
    giveBack: async (step) =>
      clipDelivery(await exports.returnGodotClip.call(step)),
    recordCheck: async (check) =>
      await exports.recordGodotCheck.call(
        recordGodotCheckInputSchema.parse(check)
      ),
    showDelivery,
  });
  const { data: clip } = look;
  /** Delivers over what the user sees in this view. */
  const deliver = (timing: "clip" | "godot") => {
    if (clip !== undefined) {
      const { disk, seen } = clip;
      const replaces = disk.kind === "new" ? null : disk.deliveryId;
      godot.start(async () =>
        clipDelivery(
          await exports.startGodotClip.call({
            ...input,
            replaces,
            seen,
            timing,
          })
        )
      );
    }
  };
  const { character, effect } = names;
  const asset = names.asset ?? shortId("A", assetId);
  return (
    <ClipProvider
      value={
        clip === undefined ? null : { view: clip, character, effect, deliver }
      }
    >
      <SheetsProvider value={{ clips, projectId, assetId }}>
        <DeliveryScreens
          kind={effect ? effectKind : clipKind}
          {...{ exports, project, chooseGodotRoot, place, lookKey, godot }}
          name={`${character} ${names.clip}`}
          asset={asset}
          source={`${asset}/${revisionName({ revision })}`}
          state={clip && clipState(clip)}
          retrying={look.isFetching}
          deliver={() => {
            deliver("clip");
          }}
        />
      </SheetsProvider>
    </ClipProvider>
  );
}
