import type { TitleFont } from "../store/nine-slice-store";

/** The width of a title in the game's pixels, at the game's font size. */
export function titleWidth(title: string, font: TitleFont, size: number) {
  const context = document.createElement("canvas").getContext("2d");
  if (context === null) {
    throw new Error("The title could not be measured.");
  }
  context.font = `${font.weight} ${size}px "${font.family}"`;
  return Math.ceil(context.measureText(title).width);
}

/** Text measured before its font arrives gets the width of another font. */
export async function loadTitleFont({ family, weight }: TitleFont) {
  const faces = await document.fonts.load(`${weight} 16px "${family}"`);
  if (faces.length === 0) {
    throw new Error(`${family} is not available.`);
  }
  return family;
}

/** Reads the game's own font for this session. The file goes nowhere else. */
export async function readFontFile(file: File) {
  const family = `nine-slice-${crypto.randomUUID()}`;
  const face = new FontFace(family, await file.arrayBuffer());
  await face.load();
  document.fonts.add(face);
  return { face, font: { label: file.name, family, weight: 400 } };
}
