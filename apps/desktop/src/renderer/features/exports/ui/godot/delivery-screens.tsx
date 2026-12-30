import type { GodotDeliveryInput, Project } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryKey } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { ReactElement } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { deliveryOf, DeliveryProvider, useDelivery } from "./delivery-env";
import type { DeliveryPlace } from "./delivery-env";
import type { Delivery, DeliveryKind, DeliveryView } from "./delivery-kind";
import { DeliveryScreen, RailActions } from "./delivery-parts";
import { GodotTargetScreen } from "./godot-target-screen";
import { Unfinished, Writing } from "./open-screens";
import { Checked, CheckForm, Receipt } from "./receipt-screens";
import { Stopped, stillStopped } from "./stopped-screen";
import { godotErrorMessage, godotTargetQuery } from "./use-godot-delivery";
import type { GodotDelivery } from "./use-godot-delivery";

import "./delivery-screens.css";

/** What the user's project gives every Godot delivery. */
export interface GodotDeliveryProps {
  project: Project;
  chooseGodotRoot: () => Promise<string | null>;
  showDelivery: (input: GodotDeliveryInput) => Promise<boolean>;
}

/** What the core saw at the paths, and what the kind makes of it. */
export interface DeliveryState {
  view: DeliveryView;
  /** How many files the next delivery writes. */
  nextFiles: string;
  /** The user has to see or choose something before it. */
  undecided: boolean;
  /** Replaces everything a new delivery could start from. */
  blocked?: ReactElement;
  /** The screen before a first or a next delivery. */
  prepare: ReactElement;
  /** Whether a delivery is of what the user asked for. */
  holds: (delivery: Delivery) => boolean;
}

/** The screen for what is at the paths right now. */
function CurrentScreen({
  blocked,
  prepare,
  holds,
}: Pick<DeliveryState, "blocked" | "prepare" | "holds">) {
  const { view, godot } = useDelivery();
  /** The delivery whose check form is open. */
  const checking = useCreateStore<string | null>(null);
  const checkingId = useSelector(checking);
  /** The stopped delivery the user has read about. */
  const reading = useCreateStore<string | null>(null);
  const read = useSelector(reading);
  const { disk, deliveries } = view;
  if (godot.writing) {
    return <Writing delivery={godot.running} />;
  }
  if (disk.kind === "open") {
    return <Unfinished disk={disk} />;
  }
  const newest = deliveries.at(0);
  if (
    newest?.status === "returned" &&
    holds(newest) &&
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
  if (blocked !== undefined) {
    return blocked;
  }
  if (disk.kind !== "delivered") {
    return prepare;
  }
  const delivery = deliveryOf(view, disk.deliveryId);
  if (!holds(delivery)) {
    return prepare;
  }
  const openCheck = (deliveryId: string | null) => () => {
    checking.setState(() => deliveryId);
  };
  if (checkingId === delivery.deliveryId) {
    return <CheckForm delivery={delivery} onDone={openCheck(null)} />;
  }
  const onCheck = openCheck(delivery.deliveryId);
  return delivery.check === null ? (
    <Receipt {...{ delivery, onCheck }} />
  ) : (
    <Checked {...{ delivery, onCheck }} check={delivery.check} />
  );
}

/** Nothing to show yet, or nothing that could be read. */
function DeliveryMessage({
  place,
  title,
  trail,
  errors,
  error,
  retrying,
  written = false,
  onRetry,
}: {
  place: DeliveryPlace;
  title: string;
  trail: readonly [string, ...string[]];
  errors: DeliveryKind["errors"];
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
      title={title}
      summary={failed ? "The files couldn’t be checked" : "Checking the files…"}
      viewer={
        <div className="godot-viewer godot-message">
          {failed ? (
            <div role="alert">
              <h2>We can’t see what is in the Godot project</h2>
              <p>
                {godotErrorMessage(errors, error)}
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

/** Asks for the Godot project first, then shows the delivery's screen. */
export function DeliveryScreens({
  exports,
  project,
  chooseGodotRoot,
  kind,
  place,
  title = "Deliver to Godot",
  name,
  asset,
  source,
  state,
  retrying,
  lookKey,
  godot,
  deliver,
}: Omit<GodotDeliveryProps, "showDelivery"> & {
  exports: CoreQueryUtils["exports"];
  kind: DeliveryKind;
  place: DeliveryPlace;
  /** Names the screen before anything is known about the files. */
  title?: string;
  name: string;
  asset: string;
  /** "A-08/R2" */
  source: string;
  /** Undefined until the core has looked. */
  state: DeliveryState | undefined;
  retrying: boolean;
  lookKey: QueryKey;
  godot: GodotDelivery;
  deliver: () => void;
}) {
  const queries = useQueryClient();
  const trail = [place.from, name, source, title] as const;
  const targetOptions = godotTargetQuery(exports, project.id);
  const target = useQuery(targetOptions);
  const checkTarget = () => {
    void queries.invalidateQueries({ queryKey: targetOptions.queryKey });
    void queries.invalidateQueries({ queryKey: lookKey });
  };
  const { onLeave } = place;
  if (target.data !== undefined && target.data.status !== "ready") {
    return (
      <GodotTargetScreen
        {...{ exports, project, trail, chooseGodotRoot, onLeave }}
        onReady={checkTarget}
        saved={target.data.status === "unavailable"}
      />
    );
  }
  if (target.data === undefined || state === undefined || godot.outdated) {
    return (
      <DeliveryMessage
        {...{ place, title, trail }}
        errors={kind.errors}
        error={target.error ?? godot.look.error}
        retrying={target.isFetching || retrying}
        written={godot.outdated}
        onRetry={checkTarget}
      />
    );
  }
  const { view, nextFiles, undecided, blocked, prepare, holds } = state;
  return (
    <DeliveryProvider
      value={{
        kind,
        place,
        name,
        asset,
        view,
        godot,
        checkTarget,
        deliver,
        nextFiles,
        undecided,
      }}
    >
      <CurrentScreen {...{ blocked, prepare, holds }} />
    </DeliveryProvider>
  );
}
