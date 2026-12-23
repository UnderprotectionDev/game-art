import { Button } from "@gameartcraft/ui/components/button";
import {
  Check,
  CircleDashed,
  LoaderCircle,
  RotateCcw,
  TriangleAlert,
} from "lucide-react";
import { useMemo } from "react";

import { pick, shown, useLook } from "../choices";
import type { SlotState } from "../choices";
import { tintColours } from "../colour";
import { HATCHLINGS } from "../scene";
import { Sprite } from "../sprite";
import { useShared } from "../state";

const icons = {
  Waiting: CircleDashed,
  Running: LoaderCircle,
  Verified: Check,
  Failed: TriangleAlert,
};

function Slot({ index, state }: { index: number; state: SlotState }) {
  const hue = HATCHLINGS[index] ?? null;
  const recolour = useMemo(
    () => (hue === null ? undefined : tintColours(hue)),
    [hue]
  );
  const Icon = icons[state];
  return (
    <li data-state={state}>
      <span className="checker">
        <Sprite
          cell={64}
          recolour={recolour}
          row={5}
          scale={2}
          sheet="familiars"
        />
      </span>
      <p>
        <code>S{index + 1}</code>
        <b>
          <Icon aria-hidden="true" size={14} strokeWidth={2.6} />
          {state}
        </b>
      </p>
    </li>
  );
}

const lines: Record<SlotState, string> = {
  Waiting: "4 slots queued",
  Running: "S1 to S4 running in the background",
  Failed: "S4 failed. The other three are kept",
  Verified: "All four verified, ready to compare",
};

/** The queue beside the four slots of the open job. */
export function Jobs() {
  const slots = useShared(shown, (state) => state.slots);
  const isRetried = useLook("retried");
  const count = slots.filter((state) => state === "Verified").length;
  const last = slots[3] ?? "Waiting";
  const hasFailed = last === "Failed";
  const queue = [
    { id: "J-103", name: "Courier owl", note: "4 of 4", isOpen: false },
    { id: "J-104", name: "Dragonet", note: `${count} of 4`, isOpen: true },
    { id: "J-105", name: "Moon moth", note: "Waiting", isOpen: false },
  ];
  return (
    <div className="surface jobs">
      <ol className="queue" data-arrive="roll">
        {queue.map(({ id, name, note, isOpen }) => (
          <li data-open={isOpen} key={id}>
            <code>{id}</code>
            {name}
            <span>{note}</span>
          </li>
        ))}
      </ol>
      <ul className="job-slots">
        {slots.map((state, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- A slot is its number.
          <Slot index={index} key={index} state={state} />
        ))}
      </ul>
      <div className="job-log">
        <h3>Dragonet, curled on its tail</h3>
        <p aria-live="polite" data-state={last}>
          {isRetried && last === "Running" ? "Only S4 runs again" : lines[last]}
        </p>
        <Button
          disabled={!hasFailed && !isRetried}
          onClick={() => {
            pick({ retried: !isRetried });
          }}
          variant="secondary"
        >
          <RotateCcw />
          {hasFailed || !isRetried ? "Retry S4" : "Let S4 fail again"}
        </Button>
      </div>
    </div>
  );
}
