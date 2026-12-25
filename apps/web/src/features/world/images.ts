export type Picture = ImageBitmap | HTMLCanvasElement;

const images = new Map<string, Promise<ImageBitmap>>();

async function decode(src: string) {
  const response = await fetch(src);
  if (!response.ok) {
    throw new Error(`${src} did not load.`);
  }
  // Opened off the main thread; an <img> would hold up its first frame.
  return await createImageBitmap(await response.blob());
}

/** Loads each world image once, for the map and the panels. */
export async function loadImage(name: string) {
  const src = `/art/world/${name}.webp`;
  const known = images.get(src);
  if (known) {
    return await known;
  }
  const loading = decode(src);
  images.set(src, loading);
  return await loading;
}
