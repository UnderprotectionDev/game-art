import { useQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { coverOptions, coverPicture } from "../tileset-data";
import type { SetPicture } from "../tileset-models";
import { coverGround } from "../tileset-tiles";
import { GroundView } from "./tile-art";

/** How wide a cover is; `fill` takes the whole box around it. */
export type CoverSize = number | "fill";

/** A platform set in one small square: a corner of its ground under the sky. */
export function SetCover({
  atlas,
  missing,
  size,
}: SetPicture & { size: CoverSize }) {
  const fill = size === "fill";
  return (
    <span
      className="tilesets-cover"
      data-fill={fill || undefined}
      style={fill ? undefined : { width: size, height: size }}
    >
      <GroundView
        atlas={atlas}
        layout={coverGround}
        missing={missing}
        cell={fill ? undefined : size / coverGround.length}
      />
    </span>
  );
}

/** The cover of a result outside the Tilesets tab. The AI answer itself is a
 * sheet on a key colour, so nothing of it shows before it is cut. */
export function ResultCover({
  tilesets,
  projectId,
  resultId,
  size,
  children,
}: {
  tilesets: CoreQueryUtils["tilesets"];
  projectId: string;
  resultId: string;
  size: CoverSize;
  /** Stands in until the tiles are known. */
  children?: ReactElement;
}) {
  const { data } = useQuery(coverOptions(tilesets, projectId, resultId));
  return data && data.tiles !== null ? (
    <SetCover {...coverPicture(data)} size={size} />
  ) : (
    (children ?? null)
  );
}
