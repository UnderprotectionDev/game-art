import type { CharacterViews, Facing, ViewPlan } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useFormatForDisplay } from "@tanstack/react-hotkeys";
import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import type { ComponentProps } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { ariaShortcut } from "../../../../shortcuts";
import { sessionMessages } from "../../../generation/ui/components/generation-capabilities";
import type { GenerationGate } from "../../../jobs/ui/generation-gate";
import type { generationBlock } from "../../../tilesets/ui/use-tileset-requests";
import type { Outcome } from "./view-request-send";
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

export function slotNote(outcome: Outcome | undefined) {
  if (outcome === undefined) {
    return null;
  }
  return "jobId" in outcome ? "Sent" : "Not sent";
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
