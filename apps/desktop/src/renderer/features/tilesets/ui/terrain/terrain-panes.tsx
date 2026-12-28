import type { ReactNode, UIEvent } from "react";

import { PictureView } from "../components/tile-art";
import type { Picture, TileAtlas } from "../tileset-models";
import { StageLabel, TerrainDock, TerrainGround } from "./terrain-ground";
import type { StageLabelText } from "./terrain-ground";
import { groundMarks } from "./use-terrain-review";
import type { TerrainReview } from "./use-terrain-review";

/** In half the stage the ground starts further right, where the path turns. */
const splitStart = 7.5;
const wholeStart = 50 / 64;
const startOf = (split: boolean) => (split ? splitStart : wholeStart);

/** Moves the other ground to the same place. */
function followScroll({ currentTarget, target }: UIEvent<HTMLElement>) {
  if (!(target instanceof HTMLElement)) {
    return;
  }
  for (const other of currentTarget.querySelectorAll(".terrain-scroll")) {
    if (other !== target) {
      other.scrollLeft = target.scrollLeft;
      other.scrollTop = target.scrollTop;
    }
  }
}

/** One or two pictures side by side. `linked` ones show the same place. */
export function TerrainPanes({
  linked = false,
  children,
}: {
  linked?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className="terrain-panes"
      onScrollCapture={linked ? followScroll : undefined}
    >
      {children}
    </div>
  );
}

/** An atlas on the sample ground. */
export function AtlasPane({
  atlas,
  review,
  cell,
  split,
  label,
}: {
  atlas: TileAtlas;
  review: TerrainReview;
  cell: number;
  split: boolean;
  label: StageLabelText;
}) {
  return (
    <div className="terrain-pane">
      <TerrainGround
        name={`${label.title}, sample ground`}
        atlas={atlas}
        layout={review.layout}
        cell={cell}
        start={startOf(split)}
        marks={groundMarks(review)}
        spot={review.ground.spot}
        label={label}
        onSelect={(tile, spot) => {
          review.pick(tile, spot);
        }}
      />
    </div>
  );
}

/** A texture on its own, next to itself in every direction. */
export function TexturePane({
  picture,
  missing,
  cell,
  split,
  label,
}: {
  picture: Picture | undefined;
  /** Shown while there is no picture. */
  missing: string;
  cell: number;
  split: boolean;
  label: StageLabelText;
}) {
  return (
    <div className="terrain-pane">
      {picture === undefined ? (
        <p className="terrain-pane-note">{missing}</p>
      ) : (
        <PictureView
          repeat
          className="terrain-texture"
          picture={{
            ...picture,
            scale: cell / picture.width,
            x: -(startOf(split) % 1) * cell,
          }}
        />
      )}
      <StageLabel {...label} />
    </div>
  );
}

/** Every tile of an atlas, below its ground. */
export function AtlasDock({
  atlas,
  review,
  note,
}: {
  atlas: TileAtlas;
  review: TerrainReview;
  note: string;
}) {
  return (
    <div className="terrain-dock">
      <TerrainDock
        atlas={atlas}
        edges={review.edges}
        tile={review.ground.pinned}
        note={note}
        onlyBroken={false}
        onSelect={(tile) => {
          review.pickInDock(tile);
        }}
      />
    </div>
  );
}
