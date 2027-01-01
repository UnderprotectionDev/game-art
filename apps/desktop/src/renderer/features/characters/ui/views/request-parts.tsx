import type { CharacterViews, Facing, ViewPlan } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useFormatForDisplay } from "@tanstack/react-hotkeys";
import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import type { ComponentProps, ReactNode } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { ariaShortcut } from "../../../../shortcuts";
import { sessionMessages } from "../../../generation/ui/components/generation-capabilities";
import type { GenerationGate } from "../../../jobs/ui/generation-gate";
import type { generationBlock } from "../../../tilesets/ui/use-tileset-requests";
import type { Outcome } from "./view-request-send";
import type { OpenJob } from "./view-review-model";
import type { DecisionTile } from "./view-tiles";
import {
  cameraWords,
  carriedLabel,
  facingRing,
  facingWords,
  sideWord,
} from "./view-words";
import { CameraDrawing } from "./views-camera";

/** Why a direction can't be asked for. */
export const taken: Partial<Record<DecisionTile["state"], string>> = {
  approved: "Approved",
  making: "Being made",
  inReview: "Waiting for review",
};

export const submitShortcut = "Mod+Enter";

interface PaletteSource {
  styles: Pick<CoreQueryUtils["styles"], "listPalettes">;
  projectId: string;
}

export function BackAction({
  label = "Back to views",
  onBack,
  close,
  ...button
}: {
  label?: string;
  /** Left out when there is no page to go back to. */
  onBack?: () => void;
  close?: () => void;
} & Pick<ComponentProps<typeof Button>, "variant" | "className">) {
  return (
    <Button
      type="button"
      variant={button.variant}
      className={button.className}
      onClick={() => {
        close?.();
        onBack?.();
      }}
    >
      {onBack ? label : "Close"}
    </Button>
  );
}

function PaletteValue({
  styles,
  projectId,
  palette,
}: PaletteSource & {
  palette: NonNullable<CharacterViews["palette"]>;
}) {
  const saved = useQuery(
    styles.listPalettes.queryOptions({
      input: { projectId },
      networkMode: "always",
      retry: false,
    })
  );
  const colors =
    saved.data?.palettes.find(({ id }) => id === palette.id)?.colors ?? [];
  return (
    <>
      {palette.name}
      <span aria-hidden="true" className="view-request-swatches">
        {colors.map((color) => (
          <i key={color} style={{ backgroundColor: color }} />
        ))}
      </span>
    </>
  );
}

export function Picture({ png, failed }: { png?: string; failed: boolean }) {
  if (png === undefined) {
    return <p>{failed ? "Picture not readable" : "Loading…"}</p>;
  }
  return <img src={png} alt="" />;
}

/** What became of one direction: its own job tells more than that it went. */
export function slotNote(
  outcome: Outcome | undefined,
  state: DecisionTile["state"] | undefined
) {
  if (outcome === undefined) {
    return null;
  }
  if (!("jobId" in outcome)) {
    return { sent: false, text: "Not sent" };
  }
  if (state === "approved" || state === "inReview") {
    return { sent: true, text: state === "approved" ? "Approved" : "Review" };
  }
  if (state === "failed") {
    return { sent: false, text: "Failed" };
  }
  return { sent: true, text: "Sent" };
}

/** One place for a result. Once its picture is there it opens the review. */
export function SentSlot({
  facing,
  note,
  review,
  children,
}: {
  facing: Facing;
  note: ReturnType<typeof slotNote>;
  /** Left out while there is nothing to look at. */
  review?: () => void;
  /** The picture that came back. */
  children?: ReactNode;
}) {
  const { name, short } = facingWords[facing];
  const words = (
    <>
      <b>{short}</b>
      {note !== null && <span data-sent={note.sent}>{note.text}</span>}
    </>
  );
  return (
    <li title={name}>
      {review && note !== null ? (
        <Button
          type="button"
          variant="ghost"
          size={null}
          aria-label={`${name}, ${note.text}`}
          onClick={review}
        >
          {children}
          {words}
        </Button>
      ) : (
        words
      )}
    </li>
  );
}

/** What follows when everything was sent: the first result, or the jobs. */
export function SentAction({
  tiles,
  firstSent,
  one,
  openJob,
}: {
  tiles: readonly DecisionTile[];
  firstSent: string;
  /** What one request makes. */
  one: string;
  openJob: OpenJob;
}) {
  const arrived = tiles.flatMap((tile) =>
    tile.state === "inReview" && "jobId" in tile ? [tile.jobId] : []
  );
  const [first] = arrived;
  return (
    <Button
      type="button"
      data-next-step=""
      onClick={() => {
        openJob(first ?? firstSent, first === undefined ? "detail" : "review");
      }}
    >
      {first === undefined
        ? "Open Jobs"
        : `Review ${arrived.length} ${one}${arrived.length === 1 ? "" : "s"}`}
    </Button>
  );
}

export function TakenNote({ tiles }: { tiles: readonly DecisionTile[] }) {
  const lines = Object.entries(taken).flatMap(([state, words]) => {
    const names = tiles
      .filter((tile) => tile.state === state)
      .map(({ facing }) => facingWords[facing].short);
    return names.length === 0 ? [] : [`${words}: ${names.join(", ")}.`];
  });
  return lines.length === 0 ? null : <p>{lines.join(" ")}</p>;
}

/** What every direction of one request shares. */
export function SharedFacts({
  title,
  targetSize,
  palette,
  plan,
  styles,
  projectId,
}: PaletteSource &
  Pick<CharacterViews, "targetSize" | "palette"> & {
    title: string;
    plan: ViewPlan;
  }) {
  return (
    <section>
      <h3>{title}</h3>
      <dl>
        <div>
          <dt>Camera</dt>
          <dd>
            <CameraDrawing camera={plan.camera} size={24} />
            {cameraWords[plan.camera]}
          </dd>
        </div>
        {plan.equipment.map((carried, index) => (
          <div key={index}>
            <dt>{carriedLabel(carried)}</dt>
            <dd>{sideWord(carried.side)}</dd>
          </div>
        ))}
        <div>
          <dt>Target Size</dt>
          <dd>
            {targetSize.width} × {targetSize.height}
          </dd>
        </div>
        {palette && (
          <div>
            <dt>Palette</dt>
            <dd>
              <PaletteValue
                styles={styles}
                projectId={projectId}
                palette={palette}
              />
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}

function submitHint(
  availability: GenerationGate["availability"],
  block: ReturnType<typeof generationBlock>,
  count: number,
  one: string
) {
  if (block) {
    return `${block.reason} Your choices stay here.`;
  }
  if (count === 0) {
    return "Choose at least one direction.";
  }
  return availability === "firstGeneration"
    ? sessionMessages.firstGeneration
    : `Runs in the background. You approve each ${one} in Jobs.`;
}

export function SubmitArea({
  count,
  label,
  one,
  block,
  availability,
  pending,
  openConnection,
}: {
  count: number;
  label: string;
  /** What one request makes. */
  one: string;
  block: ReturnType<typeof generationBlock>;
  availability: GenerationGate["availability"];
  pending: boolean;
  openConnection?: () => void;
}) {
  const hintId = useId();
  const display = useFormatForDisplay();
  return (
    <>
      <div className="view-request-cost">
        <span>
          Sends {count} Codex {count === 1 ? "request" : "requests"}
        </span>
        {block?.connection === true && openConnection && (
          <Button
            type="button"
            variant="link"
            size={null}
            onClick={openConnection}
          >
            Open AI Connection
          </Button>
        )}
      </div>
      <Button
        type="submit"
        disabled={block !== undefined || pending || count === 0}
        aria-describedby={hintId}
        aria-keyshortcuts={ariaShortcut(submitShortcut)}
      >
        {pending ? "Sending…" : label}
        {!pending && <kbd aria-hidden="true">{display(submitShortcut)}</kbd>}
      </Button>
      <p id={hintId}>{submitHint(availability, block, count, one)}</p>
    </>
  );
}

/** What was sent and what was not, over all tries on this form. */
export function sendResults(
  outcomes: Partial<Record<Facing, Outcome>>,
  chosen: readonly Pick<DecisionTile, "facing">[]
) {
  const sent = facingRing.flatMap((facing) => {
    const outcome = outcomes[facing];
    return outcome !== undefined && "jobId" in outcome ? [outcome.jobId] : [];
  });
  const errors = new Set(
    chosen.flatMap(({ facing }) => {
      const outcome = outcomes[facing];
      return outcome !== undefined && "error" in outcome ? [outcome.error] : [];
    })
  );
  return { sent, errors: [...errors] };
}
