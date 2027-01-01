import { skipToken, useQuery } from "@tanstack/react-query";

import { viewPreviewReads } from "./view-review-model";
import type { ViewTile } from "./view-tiles";
import type { ViewsPlace } from "./views-data";

export type PictureSource =
  | { revisionId: string }
  | { jobId: string; resultId: string };

export function tilePicture(tile: ViewTile): PictureSource | undefined {
  if (tile.state === "approved") {
    return { revisionId: tile.revision.revisionId };
  }
  return "resultId" in tile
    ? { jobId: tile.jobId, resultId: tile.resultId }
    : undefined;
}

/** Whole screen pixels for each picture pixel, unless the box is too small. */
function drawnSize(box: number, pixels: number) {
  return pixels > box ? box : Math.floor(box / pixels) * pixels;
}

/** A saved picture at its largest crisp size inside a square of `box` px. */
export function ViewPicture({
  place: { core, projectId },
  source,
  alt,
  box,
  pixels,
}: {
  place: ViewsPlace;
  source: PictureSource;
  alt: string;
  box: number;
  /** The width of the picture itself. */
  pixels: number;
}) {
  const local = { networkMode: "always", retry: false } as const;
  const revision = useQuery(
    core.assets.approvedRevisionPreview.queryOptions({
      ...local,
      input:
        "revisionId" in source
          ? { projectId, revisionId: source.revisionId }
          : skipToken,
    })
  );
  const prepared = useQuery(
    core.characters.viewPreview.queryOptions({
      ...viewPreviewReads,
      input:
        "resultId" in source
          ? { projectId, resultId: source.resultId }
          : skipToken,
    })
  );
  // A picture that can't be prepared still shows as it arrived.
  const arrived = useQuery(
    core.jobs.preview.queryOptions({
      ...local,
      input:
        "resultId" in source && prepared.isError
          ? { projectId, ...source }
          : skipToken,
    })
  );
  const src = revision.data ?? prepared.data?.png ?? arrived.data;
  const size = drawnSize(box, pixels);
  if (src !== undefined) {
    return (
      <img
        className="views-picture"
        src={src}
        alt={alt}
        width={size}
        height={size}
        draggable={false}
      />
    );
  }
  return revision.isError || arrived.isError ? (
    <span className="views-picture-missing">Can’t read the picture</span>
  ) : null;
}
