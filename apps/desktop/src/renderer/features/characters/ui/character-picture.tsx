import type { RevisionEntry } from "../../candidates/ui/import-session";
import { useGalleryThumbnail } from "../../library/ui/gallery-preview";
import { itemIsPixelArt } from "../../library/ui/gallery-shelf";
import { useCharacter } from "./character-env";

interface Size {
  width: number;
  height: number;
}

/** Pixel art grows in whole steps; anything larger than the box shrinks. */
function fitted(size: Size, box: Size, pixel: boolean) {
  const raw = Math.min(box.width / size.width, box.height / size.height);
  const scale = pixel && raw >= 1 ? Math.floor(raw) : raw;
  return { width: size.width * scale, height: size.height * scale };
}

function SavedPicture({
  entry,
  box,
  alt,
}: {
  entry: RevisionEntry;
  box: Size;
  alt: string;
}) {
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
  return (
    <img
      src={data}
      alt={alt}
      data-pixel={pixel}
      style={fitted(candidate, box, pixel)}
    />
  );
}

/** The picture of an approved Revision, sized for the box around it. */
export function CharacterPicture({
  entry,
  box,
  alt = "",
}: {
  entry: RevisionEntry | undefined;
  box: Size;
  alt?: string;
}) {
  return entry === undefined ? (
    <span className="character-picture-missing">No image</span>
  ) : (
    <SavedPicture entry={entry} box={box} alt={alt} />
  );
}
