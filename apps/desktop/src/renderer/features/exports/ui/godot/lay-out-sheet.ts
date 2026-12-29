import type { GodotClipContent, SpriteSheet } from "@gameartcraft/contracts";

/** The sheet as `clip` plays it. A direction can have a larger cell than its
 * own sheet, and Godot can hold its frames in another order. */
export async function layOut(
  sheet: SpriteSheet,
  { cell, pivot, frames }: GodotClipContent
): Promise<SpriteSheet> {
  const { canvas: own, root, frames: all } = sheet.track;
  const columns = all.filter(({ hidden }) => !hidden).map(({ id }) => id);
  if (
    own.width === cell.width &&
    own.height === cell.height &&
    frames.map(({ id }) => id).join(" ") === columns.join(" ")
  ) {
    return sheet;
  }
  const image = new Image();
  image.src = sheet.picture;
  await image.decode();
  const picture = document.createElement("canvas");
  picture.width = cell.width * frames.length;
  picture.height = cell.height;
  const context = picture.getContext("2d");
  if (context === null) {
    throw new Error("The picture can't be drawn");
  }
  for (const [index, { id }] of frames.entries()) {
    context.drawImage(
      image,
      columns.indexOf(id) * own.width,
      0,
      own.width,
      own.height,
      index * cell.width + pivot.x - root.x,
      pivot.y - root.y,
      own.width,
      own.height
    );
  }
  return {
    ...sheet,
    picture: picture.toDataURL("image/png"),
    width: picture.width,
    height: picture.height,
    track: {
      ...sheet.track,
      canvas: cell,
      root: pivot,
      frames: frames.flatMap(({ id }) =>
        all.filter((frame) => frame.id === id)
      ),
    },
  };
}
