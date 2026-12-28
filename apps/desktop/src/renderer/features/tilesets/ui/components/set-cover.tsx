import { useQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { inspectOptions, setPicture } from "../tileset-data";
import type { SetPicture } from "../tileset-models";
import { coverGround } from "../tileset-tiles";
import { GroundView } from "./tile-art";

/** A platform set in one small square: a corner of its ground under the sky. */
export function SetCover({
  atlas,
  missing,
  size,
}: SetPicture & { size: number }) {
  return (
    <span className="tilesets-cover" style={{ width: size, height: size }}>
      <GroundView
        atlas={atlas}
        layout={coverGround}
        missing={missing}
        cell={size / coverGround.length}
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
  size: number;
  /** Stands in until the tiles are known. */
  children?: ReactElement;
}) {
  const { data } = useQuery(inspectOptions(tilesets, projectId, resultId));
  return data?.kind === "platform" ? (
    <SetCover {...setPicture(data)} size={size} />
  ) : (
    (children ?? null)
  );
}
