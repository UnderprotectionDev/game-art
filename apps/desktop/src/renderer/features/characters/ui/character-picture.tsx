import type { RevisionEntry } from "../../candidates/ui/import-session";
import { usePixelRatio } from "../../image-viewer/ui/preview-scale";
import { useGalleryThumbnail } from "../../library/ui/gallery-preview";
import { itemIsPixelArt } from "../../library/ui/gallery-shelf";
import { useCharacter } from "./character-env";

interface Size {
  width: number;
  height: number;
}

/** Pixel art grows in whole screen pixels; anything larger than the box
 * shrinks. */
function fitted(size: Size, box: Size, pixel: boolean, dpr: number) {
  const raw = Math.min(box.width / size.width, box.height / size.height);
  const scale = pixel && raw >= 1 ? Math.floor(raw * dpr) / dpr : raw;
  return { width: size.width * scale, height: size.height * scale };
}

interface PictureProps {
  box: Size;
  /** Keeps a tiny sprite from filling a large box. */
  maxScale?: number;
  alt?: string;
}

function SavedPicture({
  entry,
  box,
  maxScale = Infinity,
  alt,
}: PictureProps & { entry: RevisionEntry }) {
  const dpr = usePixelRatio();
  const { orpc, projectId } = useCharacter();
  const candidate = entry.revisionResult;
  const { data, isError } = useGalleryThumbnail(
    orpc.library,
    projectId,
    candidate
  );
  if (data === undefined) {
    return (
      <span className="character-picture-missing">
        {isError ? "No image" : ""}
      </span>
    );
  }
  const pixel = itemIsPixelArt({
    kind: "revision",
    entry,
    candidate,
    name: "",
  });
  const { width, height } = candidate;
  const area = {
    width: Math.min(box.width, width * maxScale),
    height: Math.min(box.height, height * maxScale),
  };
  return (
    <img
      src={data}
      alt={alt}
      data-pixel={pixel}
      style={fitted(candidate, area, pixel, dpr)}
    />
  );
}

/** The picture of an approved Revision, sized for the box around it. */
export function CharacterPicture({
  entry,
  alt = "",
  ...picture
}: PictureProps & { entry: RevisionEntry | undefined }) {
  return entry === undefined ? (
    <span className="character-picture-missing">No image</span>
  ) : (
    <SavedPicture entry={entry} alt={alt} {...picture} />
  );
}
