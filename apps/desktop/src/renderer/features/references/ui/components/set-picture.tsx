import type { ReferenceSetItem } from "@gameartcraft/contracts";
import { ImageIcon } from "lucide-react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import { assetDisplayName } from "../../../library/ui/asset-name";
import { galleryMediaIssue } from "../../../library/ui/gallery-media";
import { useGalleryThumbnail } from "../../../library/ui/gallery-preview";
import type { LibraryItem } from "../../../library/ui/library-state";

/** A set item with what the Library calls it. */
export interface SetPicture {
  item: ReferenceSetItem;
  kind: "asset" | "candidate" | "import" | "unknown";
  name: string;
  /** The Asset and Revision, e.g. "A-01/R2", or "Not an Asset". */
  code: string;
}

export function setPicture(
  item: ReferenceSetItem,
  library: readonly LibraryItem[]
): SetPicture {
  const { revision, resultId } = item;
  const saved = library.find(
    ({ candidate }) => candidate.resultId === resultId
  );
  if (revision !== null) {
    const ordinal = saved?.kind === "revision" ? saved.ordinal : undefined;
    const asset = shortId("A", revision.assetId);
    return {
      item,
      kind: "asset",
      name: saved?.name ?? assetDisplayName({ approvedRevision: revision }),
      code: ordinal === undefined ? asset : `${asset}/R${ordinal}`,
    };
  }
  // An approved Candidate leaves the review list; its Asset has the name.
  const approved = library.find(
    (entry) =>
      entry.kind === "revision" &&
      entry.entry.approvedCandidateResultId === resultId
  );
  const kinds = {
    import: "import",
    saved: "candidate",
    revision: "candidate",
  } as const;
  return {
    item,
    kind: saved === undefined ? "unknown" : kinds[saved.kind],
    name: saved?.name ?? approved?.name ?? `Image ${shortId("C", resultId)}`,
    code: "Not an Asset",
  };
}

/** Pixel art grows by whole steps; larger images shrink to fit. */
function shownSize(width: number, height: number, edge: number) {
  const fit = edge / Math.max(width, height);
  const scale = fit >= 1 ? Math.floor(fit) : fit;
  return { width: width * scale, height: height * scale };
}

export function PictureView({
  picture: {
    item: { resultId, sha256, width, height, available },
  },
  catalog,
  projectId,
  edge,
}: {
  picture: Pick<SetPicture, "item">;
  catalog: CoreQueryUtils["library"];
  projectId: string;
  edge: number;
}) {
  const preview = useGalleryThumbnail(catalog, projectId, {
    resultId,
    sha256,
  });
  if (!available || preview.isError) {
    const issue = preview.isError
      ? galleryMediaIssue(preview.error).title
      : "Image missing or changed";
    return (
      <span className="text-label text-workbench-danger-soft flex flex-col items-center gap-1 px-4 text-center leading-[18px]">
        <strong className="text-data font-semibold">{issue}</strong>
        <span className="text-workbench-muted-text">
          Put the original file back to use it.
        </span>
      </span>
    );
  }
  if (preview.data === undefined) {
    return (
      <ImageIcon
        aria-hidden="true"
        className="text-workbench-label-text size-6"
      />
    );
  }
  return (
    <img
      src={preview.data}
      alt=""
      className="shrink-0"
      style={{
        ...shownSize(width, height, edge),
        imageRendering: Math.max(width, height) <= 128 ? "pixelated" : "auto",
      }}
    />
  );
}
