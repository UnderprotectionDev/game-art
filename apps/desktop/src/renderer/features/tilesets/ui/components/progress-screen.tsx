import { idleStatus } from "../tileset-models";
import type {
  ActionStatus,
  OpenSlot,
  ProgressModel,
  ProgressPicture,
  ProgressSlot,
} from "../tileset-models";
import { counted, kindLabels, listed } from "../tileset-text";
import { openSlotStatus } from "./candidate-strip";
import { ReviewHeader, TilesetsButton } from "./controls";
import {
  FactList,
  Inspector,
  InspectorFooter,
  InspectorSection,
} from "./inspector-parts";
import { GroundView, PictureView, repeated } from "./tile-art";

/** Width of the ground on a ready card. */
const cardGround = 345.6;

function SlotPicture({ picture }: { picture: ProgressPicture }) {
  if (picture.kind === "texture") {
    return (
      <PictureView
        className="tilesets-progress-texture"
        picture={repeated(picture.picture, 64)}
        repeat
      />
    );
  }
  const columns = Math.max(1, ...picture.layout.map((row) => row.length));
  return (
    <GroundView
      atlas={picture.atlas}
      layout={picture.layout}
      cell={cardGround / columns}
    />
  );
}

function RetryButton({
  slot,
}: {
  slot: Extract<OpenSlot, { state: "failed" | "stopped" }>;
}) {
  return (
    slot.retry && (
      <TilesetsButton
        size="small"
        pending={slot.retry.pending}
        disabledReason={slot.retry.disabledReason}
        onClick={slot.retry.handleRetry}
      >
        Try {slot.slot} again
      </TilesetsButton>
    )
  );
}

function OpenSlotText({ slot }: { slot: OpenSlot }) {
  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- The default is a stopped slot.
  switch (slot.state) {
    case "drawing": {
      return (
        <>
          <strong>Being drawn now</strong>
          {slot.startedAt !== undefined && (
            <span>Started {slot.startedAt}</span>
          )}
        </>
      );
    }
    case "waiting": {
      if (slot.paused === true) {
        return <p>Not sent. It waits until you continue.</p>;
      }
      return (
        <p>
          {slot.after === undefined ? "Next up" : `Starts after ${slot.after}`}
        </p>
      );
    }
    case "setAside": {
      return <p>You set this candidate aside. Its PNG stays in the project.</p>;
    }
    case "failed": {
      return (
        <>
          <strong>Nothing was made</strong>
          <p>{slot.reason}</p>
          <RetryButton slot={slot} />
        </>
      );
    }
    default: {
      return (
        <>
          <p>Stopped before it was drawn</p>
          <RetryButton slot={slot} />
        </>
      );
    }
  }
}

function SlotCard({
  slot,
  selected,
  onSelect,
}: {
  slot: ProgressSlot;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const status = openSlotStatus(slot);
  if ("id" in slot) {
    return (
      <li>
        <button
          type="button"
          className="tilesets-progress-card"
          data-state="ready"
          aria-pressed={selected}
          onClick={() => {
            onSelect(slot.id);
          }}
        >
          <span>
            {slot.state === "ready" ? (
              <SlotPicture picture={slot.picture} />
            ) : (
              <strong>{status.text}</strong>
            )}
          </span>
          <span>
            <span>
              {slot.slot} · {slot.label}
            </span>{" "}
            <b data-tone={status.tone}>{status.text}</b>
          </span>
        </button>
      </li>
    );
  }
  return (
    <li>
      <div className="tilesets-progress-card" data-state={slot.state}>
        <div>
          <OpenSlotText slot={slot} />
        </div>
        <div>
          <span>{slot.slot}</span> <b data-tone={status.tone}>{status.text}</b>
        </div>
      </div>
    </li>
  );
}

export type ProgressAction = "stop";

/** A tileset while its candidates are being drawn. */
export function ProgressScreen({
  model,
  status = idleStatus,
  onSelect,
  onReview,
  onStop,
}: {
  model: ProgressModel;
  status?: ActionStatus<ProgressAction>;
  onSelect: (id: string) => void;
  onReview: (id: string) => void;
  onStop: () => void;
}) {
  const ready = model.slots.filter((slot) => "id" in slot);
  const open = model.slots.filter(
    (slot) => slot.state === "drawing" || slot.state === "waiting"
  );
  const chosen = ready.find(({ id }) => id === model.selectedId) ?? ready.at(0);
  const count = `${ready.length} of ${model.slots.length}`;
  const working = open.length > 0;
  const complete = ready.length === model.slots.length;
  let advice = {
    title: "You don't have to wait",
    text: chosen
      ? `Review ${chosen.slot} now, or work elsewhere. New candidates appear here and in Jobs.`
      : "Work elsewhere while they are drawn. New candidates appear here and in Jobs.",
  };
  if (!working) {
    advice = chosen
      ? {
          title: complete
            ? "All candidates are here"
            : "Nothing more is coming",
          text: complete
            ? "Click one to look closer, then review the one you like."
            : `Review the ${counted(ready.length, "candidate")} you have, or try ${model.slots.length - ready.length === 1 ? "the other one" : "the others"} again.`,
        }
      : {
          title: "Nothing was made",
          text: "Try a candidate again, or start a new tileset with other words.",
        };
  }
  return (
    <div className="tilesets-review-screen">
      <section className="tilesets-review" aria-label={`Making ${model.name}`}>
        <ReviewHeader
          trail={`Tilesets › ${model.name} · ${count} candidates ready`}
          title={working ? `Making ${model.name}` : model.name}
        />
        <ul className="tilesets-progress" aria-label="Candidates">
          {model.slots.map((slot) => (
            <SlotCard
              key={slot.slot}
              slot={slot}
              selected={"id" in slot && slot.id === chosen?.id}
              onSelect={onSelect}
            />
          ))}
        </ul>
      </section>
      <Inspector title={`${count} ready`} note={kindLabels[model.kind]}>
        <div className="tilesets-inspector-body">
          <InspectorSection
            title="What you asked for"
            className="tilesets-asked"
          >
            <FactList facts={model.facts} />
          </InspectorSection>
          <InspectorSection title={advice.title} className="tilesets-advice">
            <p>{advice.text}</p>
          </InspectorSection>
        </div>
        {(chosen !== undefined || working) && (
          <InspectorFooter
            primary={
              chosen && {
                label: `Review ${chosen.label}`,
                handleClick: () => {
                  onReview(chosen.id);
                },
              }
            }
            secondary={
              working
                ? {
                    label:
                      status.pending === "stop"
                        ? "Stopping…"
                        : `Stop ${listed(open.map(({ slot }) => slot))}`,
                    pending: status.pending === "stop",
                    handleClick: onStop,
                  }
                : undefined
            }
            error={status.error}
            note={
              working && ready.length > 0
                ? `Stopping keeps the ${counted(ready.length, "candidate")} you already have.`
                : undefined
            }
          />
        )}
      </Inspector>
    </div>
  );
}
