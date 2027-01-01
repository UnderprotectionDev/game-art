import { Button } from "@gameartcraft/ui/components/button";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/store";
import type { CSSProperties } from "react";
import { useState } from "react";

import type { ViewSettings, Zoom } from "../../image-viewer/canvas/grid-canvas";
import { sizeLabel } from "../../image-viewer/ui/hd-delivery-summary";
import { ImageViewer } from "../../image-viewer/ui/image-viewer";
import { scaledSize, usePixelRatio } from "../../image-viewer/ui/preview-scale";
import type { ImageFacts, Lens, Size } from "./export-data";

/** Stage chip: bold state word for pixel art, plain label for HD/history. */
export interface FrameTag {
  title: string;
  detail: string;
  plain: boolean;
}

export interface ExportFrame {
  src?: string;
  size: Size;
  label: string;
  identity: string;
  hd: boolean;
  facts?: ImageFacts;
  tag?: FrameTag;
  compare?: { title: string; note: string };
}

export type PreviewNote =
  | { kind: "margin" }
  | { kind: "plain"; text: string }
  | { kind: "hd"; text: string }
  | { kind: "blocks"; uniform: string; detail: string; file: string }
  | { kind: "reopened"; text?: string }
  | { kind: "historical"; title: string; detail: string };

const lenses: Lens[] = ["Image", "Alpha", "Blocks", "Palette"];
const grounds = ["checker", "dark", "light", "green"] as const;
const groundNames = [
  "Checkerboard",
  "Dark background",
  "Light background",
  "Green background",
];

export function ExportArt({
  frame,
  className,
  trueSize = false,
}: {
  frame: ExportFrame;
  className?: string;
  trueSize?: boolean;
}) {
  const dpr = usePixelRatio();
  return frame.src === undefined ? null : (
    <img
      alt=""
      className={className}
      data-pixel={!frame.hd}
      src={frame.src}
      style={trueSize ? scaledSize(frame.size, 1, dpr) : undefined}
    />
  );
}

function setZoom(view: Store<ViewSettings>, zoom: Zoom) {
  view.setState((previous) => ({ ...previous, zoom }));
}

function fitEdge(size: Size) {
  return (
    Math.min(544 / size.width, 320 / size.height) *
    Math.max(size.width, size.height)
  );
}

function zoomValueOf(zoom: Zoom, size: Size) {
  return zoom === "fit"
    ? (fitEdge(size) * devicePixelRatio) / Math.max(size.width, size.height)
    : zoom;
}

function zoomDisplay(value: number) {
  return value >= 1
    ? `${Number(value.toFixed(1))}×`
    : `${Math.round(value * 100)}%`;
}

function PreviewControls({
  view,
  lens,
  onLens,
  blockFactor,
  palette,
  comparing,
  size,
  ground,
  onGround,
  tag,
}: {
  view: Store<ViewSettings>;
  lens: Lens;
  onLens: (lens: Lens) => void;
  blockFactor: number | null;
  palette: boolean;
  comparing: boolean;
  size: Size;
  ground: string;
  onGround: (ground: string) => void;
  /** What the frame shows, e.g. "Prepared R1". */
  tag?: FrameTag;
}) {
  const zoom = useSelector(view, (value) => value.zoom);
  const zoomValue = zoomValueOf(zoom, size);
  const adjust = (direction: number) => {
    const levels = [0.0625, 0.125, 0.25, 0.5, 1, 2, 3, 4, 5, 6, 8, 12, 16];
    const next =
      direction > 0
        ? levels.find((level) => level > zoomValue + 0.005)
        : levels.findLast((level) => level < zoomValue - 0.005);
    if (next !== undefined) {
      setZoom(view, next);
    }
  };
  return (
    <div className="export-preview-toolbar">
      {comparing ? (
        <div className="export-compare-toolbar">
          <strong>Compare</strong>
          <span>Same zoom · bottom-center</span>
        </div>
      ) : (
        <ToggleGroup
          value={[lens]}
          onValueChange={(values) => {
            const selected = lenses.find((value) => value === values[0]);
            if (selected !== undefined) {
              onLens(selected);
            }
          }}
          aria-label="Preview lens"
          className="export-lenses"
        >
          {lenses.map((value) => (
            <ToggleGroupItem
              key={value}
              value={value}
              disabled={
                (value === "Blocks" && blockFactor === null) ||
                (value === "Palette" && !palette)
              }
            >
              {value}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}
      {!comparing && tag && (
        <p
          className="export-frame-tag"
          data-plain={tag.plain}
          title={`${tag.title} ${tag.detail}`}
        >
          <strong>{tag.title}</strong> <span>{tag.detail}</span>
        </p>
      )}
      <div className="export-view-controls">
        <ToggleGroup
          className="export-grounds"
          value={[ground]}
          onValueChange={([value]) => {
            if (value !== undefined) {
              onGround(value);
            }
          }}
          aria-label="Preview background"
        >
          {grounds.map((value, index) => (
            <ToggleGroupItem
              key={value}
              value={value}
              data-ground={value}
              aria-label={groundNames[index]}
              title={groundNames[index]}
            />
          ))}
        </ToggleGroup>
        <div className="export-zoom">
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={zoom === 1}
            onClick={() => {
              setZoom(view, 1);
            }}
          >
            1:1
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={zoom === "fit"}
            onClick={() => {
              setZoom(view, "fit");
            }}
          >
            Fit
          </Button>
          <span className="export-zoom-divider" aria-hidden="true" />
          <Button
            variant="ghost"
            size="sm"
            aria-label="Zoom out"
            disabled={zoomValue <= 0.0625}
            onClick={() => {
              adjust(-1);
            }}
          >
            −
          </Button>
          <output aria-label="Zoom">{zoomDisplay(zoomValue)}</output>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Zoom in"
            disabled={zoomValue >= 16}
            onClick={() => {
              adjust(1);
            }}
          >
            +
          </Button>
        </div>
      </div>
    </div>
  );
}

function Frame({
  frame,
  view,
  ground,
  lens,
  blockFactor,
  showMargins,
  label,
}: {
  frame: ExportFrame;
  view: Store<ViewSettings>;
  ground: string;
  lens: Lens;
  blockFactor: number | null;
  showMargins: boolean;
  label: string;
}) {
  const zoom = useSelector(view, (state) => state.zoom);
  const margins = frame.facts?.margins;
  const options: CSSProperties & Record<`--export-${string}`, string> = {
    "--export-pitch": `${(blockFactor ?? 1) * (zoom === "fit" ? fitEdge(frame.size) / Math.max(frame.size.width, frame.size.height) : zoom / devicePixelRatio)}px`,
    "--export-top": `${((margins?.top ?? 0) / frame.size.height) * 100}%`,
    "--export-right": `${((margins?.right ?? 0) / frame.size.width) * 100}%`,
    "--export-bottom": `${((margins?.bottom ?? 0) / frame.size.height) * 100}%`,
    "--export-left": `${((margins?.left ?? 0) / frame.size.width) * 100}%`,
  };
  if (frame.src === undefined) {
    return null;
  }
  return (
    <div
      className="export-frame"
      data-ground={ground}
      data-lens={lens}
      style={options}
    >
      <ImageViewer
        canvasOnly
        showTransparency={false}
        label={label}
        canvasLabel={`${label} preview`}
        identity={frame.identity}
        width={frame.size.width}
        height={frame.size.height}
        src={frame.src}
        viewStore={view}
        smooth={frame.hd}
        fitMaxWidth={fitEdge(frame.size)}
        fitViewport=".export-stage"
      />
      {lens === "Blocks" && blockFactor !== null && zoom !== 1 && (
        <div className="export-block-overlay" aria-hidden="true" />
      )}
      {showMargins && margins && (
        <>
          <div className="export-empty-margin" aria-hidden="true" />
          <div className="export-content-bounds" aria-hidden="true" />
          <span className="export-frame-content">
            <i aria-hidden="true" /> <span>Content</span>{" "}
            <b>
              {frame.size.width - margins.left - margins.right} ×{" "}
              {frame.size.height - margins.top - margins.bottom} px
            </b>
          </span>
          <span className="export-frame-margin">
            <b>{margins.bottom} px</b>{" "}
            <span>
              {margins.bottom === 0
                ? "bottom margin · art reaches the bottom edge"
                : "bottom margin"}
            </span>
          </span>
        </>
      )}
      {showMargins && (
        <span className="export-canvas-label">
          <span>Canvas</span> <b>{sizeLabel(frame.size)}</b>
        </span>
      )}
    </div>
  );
}

function percentLabel(percent: number) {
  const two = Number(percent.toFixed(2));
  return Math.abs(percent - two) < 1e-6 ? two : Number(percent.toFixed(1));
}

function CompareFrame({
  frame,
  zoom,
  ground,
}: {
  frame: ExportFrame;
  zoom: number;
  ground: string;
}) {
  const view = useCreateStore<ViewSettings>({ zoom, status: "loading" });
  return (
    <Frame
      frame={frame}
      view={view}
      ground={ground}
      lens="Image"
      blockFactor={null}
      showMargins={false}
      label={frame.label}
    />
  );
}

function CompareFrames({
  frame,
  previous,
  view,
  ground,
}: {
  frame: ExportFrame;
  previous: ExportFrame;
  view: Store<ViewSettings>;
  ground: string;
}) {
  const zoom = useSelector(view, (state) => state.zoom);
  // Both frames share magnification; Fit is based on the largest canvas.
  const fitZoom =
    Math.min(
      236 / frame.size.width,
      256 / frame.size.height,
      236 / previous.size.width,
      256 / previous.size.height
    ) * devicePixelRatio;
  const ratio = frame.size.height / previous.size.height;
  const sides = [
    { side: previous, role: "previous" },
    { side: frame, role: "current" },
  ] as const;
  return (
    <div className="export-compare">
      {sides.map(({ side, role }) => (
        <figure key={side.identity} data-side={role}>
          <figcaption>
            <span>
              <strong>{side.compare?.title ?? side.label}</strong>{" "}
              <span>{sizeLabel(side.size)}</span>
            </span>
            {side.compare && <small>{side.compare.note}</small>}
          </figcaption>
          <div className="export-compare-art">
            <CompareFrame
              key={zoom}
              frame={side}
              zoom={zoom === "fit" ? fitZoom : zoom}
              ground={ground}
            />
            <span className="export-compare-origin" aria-hidden="true" />
            {role === "previous" && (
              <span className="export-compare-reference">
                bottom-center of canvas · same reference on both
              </span>
            )}
            {role === "current" && ratio !== 1 && (
              <>
                <span className="export-compare-height" aria-hidden="true" />
                <span className="export-compare-ratio">
                  ×{Number(ratio.toFixed(2))}
                </span>
              </>
            )}
          </div>
        </figure>
      ))}
    </div>
  );
}

function startingZoom(
  frame: ExportFrame,
  reopened: boolean,
  smallView: boolean
): Zoom {
  if (reopened) {
    return 1;
  }
  const edge = Math.max(frame.size.width, frame.size.height);
  if (frame.hd || edge > 128) {
    return "fit";
  }
  return smallView
    ? 4
    : Math.max(1, Math.floor((320 * devicePixelRatio) / edge));
}

function zoomLabel(zoom: Zoom) {
  if (zoom === 1) {
    return "1:1";
  }
  return zoom === "fit" ? "Fit" : `${zoom}×`;
}

function needsScroll(
  zoom: Zoom,
  size: Size,
  previous: Size | undefined,
  dpr: number
) {
  return (
    zoom !== "fit" &&
    (Math.max(
      size.width,
      size.height,
      previous?.width ?? 0,
      previous?.height ?? 0
    ) *
      zoom) /
      dpr >
      320
  );
}

function canvasChange(from: Size, to: Size) {
  if (from.width === to.width && from.height === to.height) {
    return `same ${sizeLabel(to)} canvas`;
  }
  let verb = "changes";
  if (to.width === from.width * 2 && to.height === from.height * 2) {
    verb = "doubles";
  } else if (from.width === to.width * 2 && from.height === to.height * 2) {
    verb = "halves";
  }
  return `canvas ${verb} from ${from.width} × ${from.height} to ${sizeLabel(to)}`;
}

function PreviewFooter({
  note,
  zoom,
  size,
  previous,
  margins,
}: {
  note: PreviewNote;
  zoom: Zoom;
  size: Size;
  previous?: Size;
  margins: boolean;
}) {
  const value = zoomValueOf(zoom, size);
  const display = zoomDisplay(value);
  if (previous !== undefined) {
    return (
      <footer data-kind="compare">
        <span>
          Both at {zoomLabel(zoom)} · {canvasChange(previous, size)}
        </span>
      </footer>
    );
  }
  if (note.kind === "historical") {
    return (
      <footer data-kind="historical">
        <strong>{note.title}</strong>
        <span>{note.detail}</span>
      </footer>
    );
  }
  if (note.kind === "hd") {
    return (
      <footer data-kind="hd">
        <span>{note.text}</span>
        <span>
          {percentLabel(value * 100)}% · {zoomLabel(zoom)}
        </span>
      </footer>
    );
  }
  if (note.kind === "blocks") {
    return (
      <footer data-kind="blocks">
        <span>
          <b>{note.uniform}</b>
          <br />
          {note.detail}
        </span>
        <span>
          Decoded {note.file} · {display}
          <br />
          Background is not in the file
        </span>
      </footer>
    );
  }
  if (note.kind === "reopened") {
    return (
      <footer data-kind="reopened">
        <span>{note.text}</span>
        <span>
          {zoom === 1
            ? "1 screen px = 1 file px"
            : `${display} · not file size`}
          <br />
          Background is not in the file
        </span>
      </footer>
    );
  }
  return (
    <footer data-kind={note.kind}>
      {note.kind === "margin" && margins ? (
        <span>
          <i className="export-preview-swatch" aria-hidden="true" />
          Empty margin · rows and columns with α 0 around the art
        </span>
      ) : (
        <span>
          {note.kind === "plain"
            ? note.text
            : "Preview background is for inspection"}
        </span>
      )}
      <span>{display} · background not in file</span>
    </footer>
  );
}

export function ExportPreview({
  frame,
  previous,
  reopened,
  historical,
  lens,
  onLens,
  blockFactor,
  palette,
  footer,
}: {
  frame: ExportFrame;
  previous?: ExportFrame;
  reopened: boolean;
  historical: boolean;
  lens: Lens;
  onLens: (lens: Lens) => void;
  blockFactor: number | null;
  palette: boolean;
  footer: PreviewNote;
}) {
  const view = useCreateStore<ViewSettings>({
    zoom: startingZoom(frame, reopened, historical || previous !== undefined),
    status: "loading",
  });
  const [ground, setGround] = useState(frame.hd ? "checker" : "dark");
  const zoom = useSelector(view, (value) => value.zoom);
  const dpr = usePixelRatio();
  const large = needsScroll(zoom, frame.size, previous?.size, dpr);
  const margins =
    lens === "Image" &&
    !frame.hd &&
    !reopened &&
    !historical &&
    !large &&
    zoom !== 1;
  const label = reopened ? "Export file" : "Revision image";
  const comparing = previous !== undefined;
  return (
    <section
      className="export-preview"
      data-fit-hd={frame.hd && zoom === "fit"}
      data-reopened-at-size={reopened && zoom === 1 && !large}
      aria-label={label}
    >
      <PreviewControls
        view={view}
        lens={lens}
        onLens={onLens}
        blockFactor={blockFactor}
        palette={palette}
        comparing={comparing}
        size={frame.size}
        ground={ground}
        onGround={setGround}
        tag={frame.tag}
      />
      <div className="export-stage-frame">
        <section
          className="export-stage"
          data-comparing={comparing}
          data-large={large}
          aria-label={`${label} viewport`}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- The oversized preview needs a keyboard-scrollable viewport.
          tabIndex={0}
        >
          {previous ? (
            <CompareFrames
              frame={frame}
              previous={previous}
              view={view}
              ground={ground}
            />
          ) : (
            <div className="export-frame-position">
              <Frame
                frame={frame}
                view={view}
                ground={ground}
                lens={lens}
                blockFactor={blockFactor}
                showMargins={margins}
                label={label}
              />
              {reopened && (
                <small>
                  {sizeLabel(frame.size)} · {zoomLabel(zoom)}
                </small>
              )}
            </div>
          )}
        </section>
      </div>
      <PreviewFooter
        note={footer}
        zoom={zoom}
        size={frame.size}
        previous={previous?.size}
        margins={margins}
      />
    </section>
  );
}
