import type { KeyboardEvent, PointerEvent } from "react";

import { clashes, fittingZoom, zoomWords } from "../../store/nine-slice-store";
import type { Clash, MarginSide } from "../../store/nine-slice-store";
import {
  useMargins,
  useNineSlice,
  useProposal,
  useSliceDrag,
} from "./nine-slice-env";

const room = { width: 384, height: 384 };

/** Where each line starts, and which way it moves for a larger margin. */
const guides = {
  left: { name: "Left margin", vertical: true, sign: 1 },
  right: { name: "Right margin", vertical: true, sign: -1 },
  top: { name: "Top margin", vertical: false, sign: 1 },
  bottom: { name: "Bottom margin", vertical: false, sign: -1 },
} as const satisfies Record<
  MarginSide,
  { name: string; vertical: boolean; sign: 1 | -1 }
>;

/** The arrow keys move a line the way they point. */
const arrows: Partial<Record<string, { vertical: boolean; step: number }>> = {
  ArrowLeft: { vertical: true, step: -1 },
  ArrowRight: { vertical: true, step: 1 },
  ArrowUp: { vertical: false, step: -1 },
  ArrowDown: { vertical: false, step: 1 },
};

function Guide({
  side,
  zoom,
  size,
  tone,
}: {
  side: MarginSide;
  zoom: number;
  size: number;
  tone: "proposal" | "set" | "clash";
}) {
  const { settings, limit, setSide, settle } = useMargins();
  const follow = useSliceDrag();
  const { name, vertical, sign } = guides[side];
  const value = settings[side];
  const at = (sign === 1 ? value : size - value) * zoom;
  const start = (event: PointerEvent<HTMLDivElement>) => {
    const from = vertical ? event.clientX : event.clientY;
    follow(event, zoom, {
      onMove: ({ x, y }) => {
        const moved = Math.round(((vertical ? x : y) - from) / zoom);
        setSide(side, value + moved * sign);
      },
      onEnd: settle,
    });
  };
  const press = (event: KeyboardEvent) => {
    const arrow = arrows[event.key];
    if (arrow?.vertical === vertical) {
      event.preventDefault();
      setSide(side, value + arrow.step * sign);
      settle();
    }
  };
  return (
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A range input cannot sit on the picture as a line.
      role="slider"
      tabIndex={0}
      className="nine-slice-guide"
      aria-label={name}
      aria-orientation={vertical ? "horizontal" : "vertical"}
      aria-valuemin={0}
      aria-valuemax={limit(side)}
      aria-valuenow={value}
      aria-valuetext={`${value} px`}
      data-vertical={vertical}
      data-tone={tone}
      style={{ [vertical ? "left" : "top"]: at }}
      onPointerDown={start}
      onKeyDown={press}
    >
      <span>{value}</span>
    </div>
  );
}

function clashHint({ axis, first, second, size }: Clash) {
  const names = axis === "across" ? "Left and right" : "Top and bottom";
  const over = first + second - size;
  return over === 0
    ? `${names} meet, so nothing is left between them`
    : `${names} overlap by ${over} px`;
}

function sourceHint(clashing: readonly Clash[], proposedFrom: boolean) {
  if (clashing.length > 0) {
    return clashing.map((clash) => <p key={clash.axis}>{clashHint(clash)}</p>);
  }
  return (
    <p>
      {proposedFrom
        ? "Is every corner inside its lines?"
        : "Drag a line. Corners keep their pixels."}
    </p>
  );
}

export interface SourcePng {
  data?: string;
  isError: boolean;
}

/** The approved PNG with its four lines. */
export function SliceSource({ png }: { png: SourcePng }) {
  const { pictures, smallest, piece, settings } = useNineSlice();
  const { proposed, from } = useProposal();
  const [picture] = pictures;
  const { width, height } = picture;
  const zoom = fittingZoom(picture, room);
  const clashing = clashes(settings, smallest);
  const { left, top } = settings;
  const right = width - settings.right;
  const bottom = height - settings.bottom;
  const area = (x: number, y: number, x2: number, y2: number) => ({
    left: x * zoom,
    top: y * zoom,
    // Margins can clash on a smaller state while this one has room left.
    width: Math.max(0, x2 - x) * zoom,
    height: Math.max(0, y2 - y) * zoom,
  });
  const edges = {
    top: area(left, 0, right, top),
    bottom: area(left, bottom, right, height),
    left: area(0, top, left, bottom),
    right: area(right, top, width, bottom),
  };
  const bands = {
    across: area(right, 0, left, height),
    down: area(0, bottom, width, top),
  };
  return (
    <section className="nine-slice-source" aria-labelledby="nine-slice-source">
      <header>
        <h2 id="nine-slice-source">
          {piece === "panel" ? "The PNG" : `The ${picture.name} PNG`}
        </h2>
        <code>
          {width} × {height} px, shown {zoomWords(zoom)}×
        </code>
      </header>
      {png.isError && (
        <p className="nine-slice-font-error" role="alert">
          The approved PNG could not be read. Check the project files.
        </p>
      )}
      <div className="nine-slice-source-room" data-piece={piece}>
        <div
          className="nine-slice-source-picture"
          style={{ width: width * zoom, height: height * zoom }}
        >
          {png.data !== undefined && (
            <img
              src={png.data}
              alt={`Approved ${picture.name}`}
              draggable={false}
            />
          )}
          {clashing.length === 0
            ? piece === "panel" &&
              Object.entries(edges).map(([edge, box]) => (
                <span key={edge} className="nine-slice-edge" style={box} />
              ))
            : clashing.map(({ axis }) => (
                <span
                  key={axis}
                  className="nine-slice-overlap"
                  style={bands[axis]}
                />
              ))}
          {(["left", "right", "top", "bottom"] as const).map((side) => {
            const axis = guides[side].vertical ? "across" : "down";
            const free = proposed ? "proposal" : "set";
            return (
              <Guide
                key={side}
                side={side}
                zoom={zoom}
                size={axis === "across" ? width : height}
                tone={
                  clashing.some((clash) => clash.axis === axis) ? "clash" : free
                }
              />
            );
          })}
        </div>
      </div>
      <div className="nine-slice-hint" data-clash={clashing.length > 0}>
        {sourceHint(clashing, proposed && from !== undefined)}
      </div>
    </section>
  );
}
