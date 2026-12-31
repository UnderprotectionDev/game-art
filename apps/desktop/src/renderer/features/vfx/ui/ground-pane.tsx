import type { CSSProperties, ReactNode } from "react";

import cave from "../assets/cave.png";
import half from "../assets/half.png";
import snow from "../assets/snow.png";

export type Ground = "snow" | "cave" | "checker";
export const groundNames = {
  snow: "Snow",
  cave: "Cave",
  checker: "Checker",
} as const satisfies Record<Ground, string>;

/** Shown behind the effect only. No file ever gets them. */
export const sceneVariables: CSSProperties &
  Record<`--vfx-${"snow" | "cave" | "half"}`, string> = {
  "--vfx-snow": `url("${snow}")`,
  "--vfx-cave": `url("${cave}")`,
  "--vfx-half": `url("${half}")`,
};

const centred = { x: 0, y: 0 };

/** One picture over one ground. The ground moves and grows with it. */
export function GroundPane({
  ground,
  colour,
  picture,
  alt,
  size,
  scale,
  shift = centred,
  label,
  note,
  children,
}: {
  ground: Ground | "none";
  /** A flat colour in place of the ground. */
  colour?: string;
  picture: string | undefined;
  alt: string;
  size: number;
  /** Screen pixels for one picture pixel. */
  scale: number;
  shift?: { x: number; y: number };
  label: string;
  note?: string;
  children?: ReactNode;
}) {
  const style: CSSProperties & Record<`--${string}`, string | number> = {
    "--scale": scale,
    "--size": size,
    "--shift-x": `${shift.x}px`,
    "--shift-y": `${shift.y}px`,
    ...(colour === undefined ? {} : { background: colour }),
  };
  return (
    <figure className="vfx-pane" data-ground={ground} style={style}>
      {ground === "snow" || ground === "cave" ? (
        <span className="vfx-scene" aria-hidden="true" />
      ) : null}
      {picture !== undefined && (
        <img
          className="vfx-sprite"
          src={picture}
          alt={alt}
          decoding="sync"
          draggable={false}
        />
      )}
      {children}
      <figcaption>
        <b>{label}</b>
        {note !== undefined && <span>{note}</span>}
      </figcaption>
    </figure>
  );
}
