import { recordGodotCheckInputSchema } from "@gameartcraft/contracts";
import type { Facing, GodotClipSetView } from "@gameartcraft/contracts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import { SheetsProvider } from "./clip-env";
import { ClipSetProvider } from "./clip-set-env";
import { clipSetDelivery, clipSetKind, clipSetView } from "./clip-set-kind";
import {
  FirstSetDelivery,
  SetEditedOutside,
  SetRedelivery,
} from "./clip-set-prepare-screens";
import {
  actionWord,
  clipSetName,
  clipSetOf,
  clipSetSource,
  newerRevision,
} from "./clip-set-words";
import { deliveryOf } from "./delivery-env";
import type { DeliveryPlace } from "./delivery-env";
import type { Delivery, DeliveryView } from "./delivery-kind";
import { DeliveryScreens } from "./delivery-screens";
import type { DeliveryState, GodotDeliveryProps } from "./delivery-screens";
import { changedFiles, count } from "./delivery-words";
import { lookAtFiles, useGodotDelivery } from "./use-godot-delivery";

import "./godot-clip-delivery.css";
import "./godot-clip-set-delivery.css";

/** The action that is delivered, and where the user came from. */
export interface GodotSetPlace extends DeliveryPlace {
  characterAssetId: string;
  characterName: string;
  /** The name that its clips share, such as "Walk". */
  action: string;
}

/** Before a delivery of directions that aren't on the disk as approved. */
function PrepareSet({ view }: { view: DeliveryView }) {
  const { disk } = view;
  if (disk.kind === "new" || disk.kind === "open") {
    return <FirstSetDelivery />;
  }
  const before = deliveryOf(view, disk.deliveryId);
  return disk.kind === "edited" ? (
    <SetEditedOutside {...{ before, disk }} />
  ) : (
    <SetRedelivery before={before} />
  );
}

/** Whether only pictures that this delivery left alone were changed. */
function leftOnly({ disk, resource }: DeliveryView, running: Delivery) {
  return (
    disk.kind === "edited" &&
    disk.deliveryId === running.deliveryId &&
    disk.files.get(resource.name) === "same" &&
    running.pictures.every(({ name }) => disk.files.get(name) === "same")
  );
}

function setState(
  set: GodotClipSetView,
  {
    picked,
    running,
  }: {
    picked: boolean;
    /** The delivery that this screen moved on last. */
    running?: Delivery;
  }
): DeliveryState {
  const looked = clipSetView(set);
  // Files that were changed before a delivery must not hide its receipt.
  const view: DeliveryView =
    running !== undefined && leftOnly(looked, running)
      ? {
          ...looked,
          disk: { kind: "delivered", deliveryId: running.deliveryId },
        }
      : looked;
  const { directions, disk } = set;
  const upToDate = directions.every((plan) => newerRevision(plan) === null);
  const approved = (delivery: Delivery) => {
    const { directions: clips, facings } = clipSetOf(delivery.content);
    return clips
      .filter(({ facing }) => facings.includes(facing))
      .every(({ facing, revision }) => {
        const plan = directions.find((each) => each.facing === facing);
        if (plan === undefined || plan.change.kind === "missing") {
          return false;
        }
        const { change } = plan;
        const now = change.kind === "same" ? change.revision : change.to;
        return now.revisionId === revision.revisionId;
      });
  };
  return {
    view,
    nextFiles: count(changedFiles(view).length, "file"),
    undecided:
      picked ||
      directions.some(
        ({ selected, timingEdited, losesEdit }) =>
          losesEdit || (selected && timingEdited)
      ),
    prepare: <PrepareSet view={view} />,
    holds: (delivery) =>
      delivery.status === "returned"
        ? approved(delivery)
        : !picked &&
          (upToDate ||
            (disk.kind !== "new" &&
              delivery.deliveryId === running?.deliveryId)),
  };
}

/** Delivers the approved directions of one action to the user's Godot
 * project, and later only the ones that changed. */
export function GodotClipSetDelivery({
  orpc: { clips, exports },
  project,
  place,
  chooseGodotRoot,
  showDelivery,
}: GodotDeliveryProps & {
  orpc: Pick<CoreQueryUtils, "clips" | "exports">;
  place: GodotSetPlace;
}) {
  const { characterAssetId, characterName, action } = place;
  const projectId = project.id;
  /** Null as long as the user didn't pick: every new or changed one. */
  const [picked, setPicked] = useState<readonly Facing[] | null>(null);
  const input = {
    projectId,
    characterAssetId,
    action,
    facings: picked === null ? null : [...picked],
  };
  const look = useQuery(
    exports.godotClipSet.queryOptions({
      input: { ...input, timing: "clip" },
      ...lookAtFiles,
      placeholderData: keepPreviousData,
    })
  );
  const { data: set, isPlaceholderData: waiting } = look;
  const retimed =
    set?.directions.some(
      ({ selected, timingEdited }) => selected && timingEdited
    ) ?? false;
  const kept = useQuery(
    exports.godotClipSet.queryOptions({
      input: { ...input, timing: "godot" },
      ...lookAtFiles,
      enabled: retimed && !waiting,
    })
  );
  const lookKey = useMemo(() => exports.godotClipSet.key(), [exports]);
  /** The next look starts from what is approved again. */
  const settle = (delivery: Delivery) => {
    if (delivery.status !== "open") {
      setPicked(null);
    }
    return delivery;
  };
  const godot = useGodotDelivery(projectId, look, lookKey, {
    advance: async (step) =>
      settle(
        clipSetDelivery(
          await exports.advanceGodotClipSet.call(step),
          characterName
        )
      ),
    giveBack: async (step) =>
      clipSetDelivery(
        await exports.returnGodotClipSet.call(step),
        characterName
      ),
    recordCheck: async (check) =>
      await exports.recordGodotClipSetCheck.call(
        recordGodotCheckInputSchema.parse(check)
      ),
    showDelivery,
  });
  /** Delivers over what the user sees in this view. */
  const deliver = (timing: "clip" | "godot") => {
    const seen = timing === "godot" ? kept.data : set;
    if (seen === undefined || waiting) {
      return;
    }
    const { disk, directions } = seen;
    godot.start(async () =>
      clipSetDelivery(
        await exports.startGodotClipSet.call({
          projectId,
          characterAssetId,
          action,
          timing,
          facings: directions
            .filter(({ selected }) => selected)
            .map(({ facing }) => facing),
          replaces: disk.kind === "new" ? null : disk.deliveryId,
          seen: seen.seen,
        }),
        characterName
      )
    );
  };
  const state =
    set && setState(set, { picked: picked !== null, running: godot.running });
  const content = state && clipSetOf(state.view.content);
  const word = actionWord(action, 2);
  return (
    <ClipSetProvider
      value={
        set === undefined
          ? null
          : {
              view: set,
              kept: retimed ? kept.data : undefined,
              waiting,
              pick: setPicked,
              deliver,
            }
      }
    >
      <SheetsProvider value={{ clips, projectId }}>
        <DeliveryScreens
          kind={clipSetKind}
          {...{
            exports,
            project,
            chooseGodotRoot,
            place,
            lookKey,
            godot,
            state,
          }}
          name={
            content
              ? clipSetName(content)
              : `${characterName} ${word.charAt(0).toUpperCase()}${word.slice(1)}`
          }
          asset={shortId("A", characterAssetId)}
          source={content ? clipSetSource(content) : "Approved clips"}
          retrying={look.isFetching}
          deliver={() => {
            deliver("clip");
          }}
        />
      </SheetsProvider>
    </ClipSetProvider>
  );
}
