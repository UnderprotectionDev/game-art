import { Button } from "@gameartcraft/ui/components/button";
import { useId, useRef } from "react";
import type { ReactNode } from "react";

import { StageSegments, TilesetsButton } from "../components/controls";
import type { Picture } from "../tileset-models";
import { TextureThumb } from "./terrain-parts";
import { fittingScale, scaleSteps, scaleText } from "./terrain-zoom";

import "./terrain.css";

export type TerrainTone = "danger" | "warning" | "success" | "review" | "muted";

export interface TerrainStatus {
  tone: TerrainTone;
  title: string;
  detail: string;
  /** Set for a status that changes too often to be read out. */
  quiet?: boolean;
  /** Arrows to the places it is about. */
  walk?: { onStep: (by: 1 | -1) => void; disabledReason?: string };
}

export interface LineageTexture {
  name: string;
  note: string;
  picture?: Picture;
}

function LineageChip({ name, note, picture }: LineageTexture) {
  return (
    <div>
      <TextureThumb picture={picture} size={26} zoom={0.8} />
      <p>
        <strong>{name}</strong>
        <span>{note}</span>
      </p>
    </div>
  );
}

/** The two textures and what comes out of them. */
export function TerrainLineage({
  upper,
  lower,
  result,
  note,
}: {
  upper: LineageTexture;
  lower: LineageTexture;
  result: string;
  note: string;
}) {
  return (
    <div className="terrain-lineage">
      <LineageChip {...upper} />
      <i aria-hidden="true">+</i>
      <LineageChip {...lower} />
      <i aria-hidden="true" className="terrain-lineage-arrow">
        →
      </i>
      <p className="terrain-lineage-result">
        <strong>{result}</strong>
        <span>{note}</span>
      </p>
    </div>
  );
}

const arrows = [
  { by: -1, label: "Previous place", path: "M9.5 3L4.5 8l5 5" },
  { by: 1, label: "Next place", path: "M6.5 3l5 5-5 5" },
] as const;

function StatusNote({ tone, title, detail, quiet, walk }: TerrainStatus) {
  return (
    <div className="terrain-status" data-tone={tone}>
      <output aria-live={quiet === true ? "off" : "polite"}>
        <strong>{title}</strong>
        <span>{detail}</span>
      </output>
      {walk &&
        arrows.map(({ by, label, path }) => (
          <TilesetsButton
            key={by}
            size="small"
            disabledReason={walk.disabledReason}
            onClick={() => {
              walk.onStep(by);
            }}
          >
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d={path} />
            </svg>
            <span className="sr-only">{label}</span>
          </TilesetsButton>
        ))}
    </div>
  );
}

export interface TerrainZoom {
  tileSize: number;
  scale: number;
  /** Size of the picture when a tile is `cell` wide. */
  sizeAt: (cell: number) => { width: number; height: number };
  onScale: (scale: number) => void;
}

function ZoomControl({
  tileSize,
  scale,
  sizeAt,
  onScale,
  room,
}: TerrainZoom & { room: () => { width: number; height: number } }) {
  const steps = scaleSteps(tileSize);
  const step = (label: string, sign: string, next: number | undefined) => (
    <Button
      type="button"
      variant="ghost"
      aria-label={label}
      disabled={next === undefined}
      focusableWhenDisabled
      onClick={() => {
        if (next !== undefined) {
          onScale(next);
        }
      }}
    >
      {sign}
    </Button>
  );
  return (
    <fieldset className="terrain-zoom" aria-label="Zoom">
      <Button
        type="button"
        variant="ghost"
        aria-label="Zoom to 1:1"
        onClick={() => {
          onScale(1);
        }}
      >
        1:1
      </Button>
      <Button
        type="button"
        variant="ghost"
        aria-label="Zoom to fit"
        onClick={() => {
          onScale(fittingScale(tileSize, room(), sizeAt));
        }}
      >
        Fit
      </Button>
      <i aria-hidden="true" />
      {step(
        "Zoom out",
        "−",
        steps.findLast((item) => item < scale)
      )}
      <output aria-label="Current zoom">{scaleText(scale)}</output>
      {step(
        "Zoom in",
        "+",
        steps.find((item) => item > scale)
      )}
    </fieldset>
  );
}

/** The full-width screen of one terrain: what it is made of, a stage with its
 * views, the tiles below it and the panels beside it. */
export function TerrainFrame<V extends string>({
  title,
  note,
  art,
  lineage,
  action,
  views,
  status,
  zoom,
  dock,
  side,
  onClose,
  stay,
  onEscape,
  children,
}: {
  title: string;
  note: string;
  art: "pixelArt" | "hd";
  lineage: ReactNode;
  action?: ReactNode;
  /** Missing while there is nothing to view. */
  views?: {
    options: readonly (readonly [V, string])[];
    value: V;
    onChange: (view: V) => void;
  };
  status: TerrainStatus;
  zoom?: TerrainZoom;
  dock?: ReactNode;
  side?: ReactNode;
  onClose: () => void;
  /** Why the user can't leave right now. */
  stay?: string;
  onEscape?: () => void;
  /** Fills the stage. */
  children: ReactNode;
}) {
  const canvas = useRef<HTMLDivElement>(null);
  const stayId = useId();
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape works wherever the focus is inside the screen.
    <section
      className="tilesets-area terrain-area"
      aria-label={title}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          onEscape?.();
        }
      }}
    >
      <div className="tilesets-opened terrain-screen" data-art={art}>
        <header className="terrain-identity">
          <div>
            <Button
              type="button"
              variant="ghost"
              className="terrain-back"
              disabled={stay !== undefined}
              focusableWhenDisabled
              aria-describedby={stay === undefined ? undefined : stayId}
              title={stay}
              onClick={stay === undefined ? onClose : undefined}
            >
              <svg viewBox="0 0 8 12" width="8" height="12" aria-hidden="true">
                <path d="M6.5 1L1.5 6l5 5" />
              </svg>
              Tilesets
            </Button>
            {stay !== undefined && (
              <span id={stayId} hidden>
                {stay}
              </span>
            )}
            <div>
              <h2 title={title}>{title}</h2>
              <p>{note}</p>
            </div>
          </div>
          {lineage}
          {action !== undefined && (
            <>
              <i aria-hidden="true" />
              {action}
            </>
          )}
        </header>
        <div className="terrain-views">
          <div>
            {views && <StageSegments label="View" tone="nav" {...views} />}
          </div>
          <StatusNote {...status} />
          <div>
            {zoom && (
              <ZoomControl
                {...zoom}
                room={() => ({
                  width: canvas.current?.clientWidth ?? 0,
                  height: canvas.current?.clientHeight ?? 0,
                })}
              />
            )}
          </div>
        </div>
        <div className="terrain-stage">
          <div>
            <div ref={canvas} className="terrain-canvas">
              {children}
            </div>
            <div className="terrain-below">{dock}</div>
          </div>
          <div className="terrain-side">{side}</div>
        </div>
      </div>
    </section>
  );
}
