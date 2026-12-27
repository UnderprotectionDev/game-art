import type { GodotDeliveryInput, Project } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";

import type { CoreQueryUtils } from "../../../../ipc/client";
import type { GodotPlace } from "../../../animations/ui/clip-editor/clip-editor-env";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import { deliveryOf, DeliveryProvider, useDelivery } from "./delivery-env";
import { DeliveryScreen, RailActions } from "./delivery-parts";
import { GodotTargetScreen } from "./godot-target-screen";
import { Unfinished, Writing } from "./open-screens";
import { EditedOutside, FirstDelivery, Redelivery } from "./prepare-screens";
import { Checked, CheckForm, Receipt } from "./receipt-screens";
import { Stopped, stillStopped } from "./stopped-screen";
import {
  godotErrorMessage,
  godotTargetQuery,
  useGodotDelivery,
} from "./use-godot-delivery";

import "./godot-clip-delivery.css";

/** The screen for what is at the clip's Godot path right now. */
function CurrentScreen() {
  const { view, godot } = useDelivery();
  /** The delivery whose check is being written down. */
  const recording = useCreateStore<string | null>(null);
  const recorded = useSelector(recording);
  /** The stopped delivery the user has read about. */
  const reading = useCreateStore<string | null>(null);
  const read = useSelector(reading);
  const { disk, deliveries, clip } = view;
  const { revisionId } = clip.revision;
  if (godot.writing) {
    return <Writing delivery={godot.running} />;
  }
  if (disk.kind === "open") {
    return <Unfinished disk={disk} />;
  }
  const [newest] = deliveries;
  if (
    newest?.status === "returned" &&
    newest.clip.revision.revisionId === revisionId &&
    newest.deliveryId !== read &&
    stillStopped(newest, view)
  ) {
    return (
      <Stopped
        delivery={newest}
        onNext={() => {
          reading.setState(() => newest.deliveryId);
        }}
      />
    );
  }
  if (disk.kind === "edited") {
    return <EditedOutside disk={disk} />;
  }
  if (disk.kind === "new") {
    return <FirstDelivery />;
  }
  const delivery = deliveryOf(view, disk.deliveryId);
  if (delivery.clip.revision.revisionId !== revisionId) {
    return <Redelivery before={delivery} timing={disk.timing} />;
  }
  const record = (deliveryId: string | null) => () => {
    recording.setState(() => deliveryId);
  };
  if (recorded === delivery.deliveryId) {
    return <CheckForm delivery={delivery} onDone={record(null)} />;
  }
  const onCheck = record(delivery.deliveryId);
  return delivery.check === null ? (
    <Receipt {...{ delivery, onCheck }} />
  ) : (
    <Checked {...{ delivery, onCheck }} check={delivery.check} />
  );
}

/** Nothing to show yet, or nothing that could be read. */
function DeliveryMessage({
  place,
  trail,
  error,
  retrying,
  written = false,
  onRetry,
}: {
  place: GodotPlace;
  trail: readonly [string, ...string[]];
  error: unknown;
  retrying: boolean;
  /** A delivery just ran, so files may have changed. */
  written?: boolean;
  onRetry: () => void;
}) {
  const failed = error !== null;
  const { onLeave, onBack } = place;
  return (
    <DeliveryScreen
      label="Godot delivery"
      {...{ trail, onLeave, onBack }}
      title="Deliver to Godot"
      summary={failed ? "The files couldn’t be checked" : "Checking the files…"}
      viewer={
        <div className="godot-viewer godot-message">
          {failed ? (
            <div role="alert">
              <h2>We can’t see what is in the Godot project</h2>
              <p>
                {godotErrorMessage(error)}
                {!written && " Nothing was written."}
              </p>
              <Button
                variant="secondary"
                size="compact"
                disabled={retrying}
                focusableWhenDisabled
                onClick={onRetry}
              >
                Try again
              </Button>
            </div>
          ) : (
            <output>Checking the Godot project…</output>
          )}
        </div>
      }
      evidence={null}
      ledger={null}
      rail={
        <>
          <div className="godot-rail-section" data-grow />
          <RailActions>
            <Button variant="secondary" onClick={onBack}>
              Cancel
            </Button>
          </RailActions>
        </>
      }
    />
  );
}

/** Delivers one approved clip Revision to the user's Godot project, and
 * shows what is there afterwards. */
export function GodotClipDelivery({
  orpc,
  project,
  place,
  chooseGodotRoot,
  showDelivery,
}: {
  orpc: Pick<CoreQueryUtils, "clips" | "exports">;
  project: Project;
  place: GodotPlace;
  chooseGodotRoot: () => Promise<string | null>;
  showDelivery: (input: GodotDeliveryInput) => Promise<boolean>;
}) {
  const { names, revision, assetId, from, onLeave } = place;
  const queries = useQueryClient();
  const clipName = `${names.character} ${names.clip}`;
  const trail = [
    from,
    clipName,
    `${names.asset ?? shortId("A", assetId)}/R${revision.number}`,
    "Deliver to Godot",
  ] as const;
  const targetOptions = godotTargetQuery(orpc.exports, project.id);
  const target = useQuery(targetOptions);
  const checkTarget = () => {
    void queries.invalidateQueries({ queryKey: targetOptions.queryKey });
    void queries.invalidateQueries({ queryKey: orpc.exports.godotClip.key() });
  };
  const godot = useGodotDelivery(
    orpc.exports,
    { projectId: project.id, assetId, revisionId: revision.revisionId },
    showDelivery
  );
  if (target.data !== undefined && target.data.status !== "ready") {
    return (
      <GodotTargetScreen
        exports={orpc.exports}
        {...{ project, trail, chooseGodotRoot, onLeave }}
        onReady={checkTarget}
        saved={target.data.status === "unavailable"}
      />
    );
  }
  const { data: view } = godot.view;
  if (target.data === undefined || view === undefined || godot.outdated) {
    return (
      <DeliveryMessage
        {...{ place, trail }}
        error={target.error ?? godot.view.error}
        retrying={target.isFetching || godot.view.isFetching}
        written={godot.outdated}
        onRetry={checkTarget}
      />
    );
  }
  return (
    <DeliveryProvider
      value={{
        clips: orpc.clips,
        project,
        place,
        clipName,
        view,
        godot,
        checkTarget,
      }}
    >
      <CurrentScreen />
    </DeliveryProvider>
  );
}
