import type { AttachCanvasInteraction } from "../../image-viewer/canvas/grid-canvas";

export interface StraightPixels {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

async function pngBlob(src: string): Promise<Blob> {
  const comma = src.indexOf(",");
  if (src.startsWith("data:") && src.slice(0, comma).endsWith(";base64")) {
    const bytes = Uint8Array.fromBase64(src.slice(comma + 1));
    return new Blob([bytes], { type: "image/png" });
  }
  const response = await fetch(src);
  if (!response.ok) {
    throw new Error(`PNG request failed with status ${response.status}`);
  }
  return await response.blob();
}

/** Canvas 2D stores premultiplied pixels, so a half-transparent color reads
 * back rounded. A WebGL texture keeps the PNG's straight RGBA exactly. */
function readStraight(bitmap: ImageBitmap): StraightPixels | undefined {
  const gl = new OffscreenCanvas(1, 1).getContext("webgl");
  if (gl === null) {
    return undefined;
  }
  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  try {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      texture,
      0
    );
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      return undefined;
    }
    const data = new Uint8ClampedArray(bitmap.width * bitmap.height * 4);
    // Texture row 0 is the image's top row, so rows read in image order.
    gl.readPixels(
      0,
      0,
      bitmap.width,
      bitmap.height,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      data
    );
    return { width: bitmap.width, height: bitmap.height, data };
  } finally {
    gl.deleteFramebuffer(framebuffer);
    gl.deleteTexture(texture);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

function readCanvas(bitmap: ImageBitmap): ImageData | undefined {
  const scratch = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = scratch.getContext("2d", { willReadFrequently: true });
  context?.drawImage(bitmap, 0, 0);
  return context?.getImageData(0, 0, bitmap.width, bitmap.height);
}

async function decodePixels<T>(
  src: string,
  read: (bitmap: ImageBitmap) => T | undefined
): Promise<T | undefined> {
  const bitmap = await createImageBitmap(await pngBlob(src), {
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  });
  try {
    return read(bitmap);
  } finally {
    bitmap.close();
  }
}

/** The exact straight-alpha RGBA of a PNG, as saved; Canvas 2D is the
 * fallback when WebGL is unavailable. */
export async function decodeStraightPixels(src: string) {
  return await decodePixels(
    src,
    (bitmap) => readStraight(bitmap) ?? readCanvas(bitmap)
  );
}

export async function decodeCanvasPixels(src: string) {
  return await decodePixels(src, readCanvas);
}

/** Decodes in the background; an undecodable PNG reports nothing, so
 * clicks on it stay inert. */
export function loadStraightPixels(
  src: string,
  onLoad: (pixels: StraightPixels) => void
) {
  void (async () => {
    try {
      const pixels = await decodeStraightPixels(src);
      if (pixels !== undefined) {
        onLoad(pixels);
      }
    } catch {
      /* Not sampleable. */
    }
  })();
}

/** Click reads one exact image pixel from the decoded PNG, not from the
 * scaled drawing surface. */
export function pickColorInteraction(
  src: string,
  size: { width: number; height: number },
  onPick: (rgba: readonly [number, number, number, number]) => void
): AttachCanvasInteraction {
  return (canvas) => {
    let pixels: StraightPixels | undefined;
    let disposed = false;
    loadStraightPixels(src, (decoded) => {
      if (!disposed) {
        pixels = decoded;
      }
    });
    const down = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (pixels === undefined || event.button !== 0 || rect.width === 0) {
        return;
      }
      const x = Math.floor(
        ((event.clientX - rect.left) * size.width) / rect.width
      );
      const y = Math.floor(
        ((event.clientY - rect.top) * size.height) / rect.height
      );
      if (x < 0 || y < 0 || x >= size.width || y >= size.height) {
        return;
      }
      const at = (y * pixels.width + x) * 4;
      const { data } = pixels;
      onPick([
        data[at] ?? 0,
        data[at + 1] ?? 0,
        data[at + 2] ?? 0,
        data[at + 3] ?? 0,
      ]);
    };
    canvas.addEventListener("pointerdown", down);
    return {
      draw: () => {
        /* Picking draws nothing over the image. */
      },
      disconnect: () => {
        disposed = true;
        canvas.removeEventListener("pointerdown", down);
      },
    };
  };
}
