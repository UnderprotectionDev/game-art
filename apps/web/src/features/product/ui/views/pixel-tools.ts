export const defaults = {
  framing: "Pad",
  pitchX: 100,
  pitchY: 100,
  x: 0,
  y: 0,
  key: "",
  tolerance: 24,
  mappings: {} as Record<string, string>,
  area: "All",
  left: 0,
  top: 0,
  width: 16,
  height: 16,
  seed: "",
  distance: 60,
};

export type Settings = typeof defaults;

export function frameImage(image: HTMLImageElement, settings: Settings) {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }
  const { naturalWidth: w, naturalHeight: h } = image;
  const fit =
    32 / (settings.framing === "Pad" ? Math.max(w, h) : Math.min(w, h));
  const width = (w * fit * 100) / settings.pitchX;
  const height = (h * fit * 100) / settings.pitchY;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    image,
    (32 - width) / 2 + settings.x,
    (32 - height) / 2 + settings.y,
    width,
    height
  );
  return ctx.getImageData(0, 0, 32, 32);
}

function hex(data: Uint8ClampedArray, i: number) {
  return `#${[0, 1, 2].map((n) => data[i + n].toString(16).padStart(2, "0")).join("")}`;
}
function rgb(color: string) {
  return [1, 3, 5].map((start) =>
    Number.parseInt(color.slice(start, start + 2), 16)
  );
}
function distance(a: number[], data: Uint8ClampedArray, i: number) {
  return Math.hypot(a[0] - data[i], a[1] - data[i + 1], a[2] - data[i + 2]);
}
export function inspect(frame: ImageData | null) {
  const counts = new Map<string, number>();
  let clear = 0;
  let partial = 0;
  if (frame) {
    const { data } = frame;
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i + 3]) {
        clear += 1;
        continue;
      }
      if (data[i + 3] < 255) {
        partial += 1;
      }
      const color = hex(data, i);
      counts.set(color, (counts.get(color) ?? 0) + 1);
    }
  }
  return {
    clear,
    partial,
    colors: [...counts.keys()].toSorted(
      (a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0)
    ),
  };
}
export function applyTools(frame: ImageData, settings: Settings) {
  const data = new Uint8ClampedArray(frame.data);
  const key = rgb(settings.key);
  const seed = rgb(settings.seed);
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) {
      continue;
    }
    if (settings.key && distance(key, data, i) <= settings.tolerance) {
      data[i + 3] = 0;
      continue;
    }
    const x = (i / 4) % 32;
    const y = Math.floor(i / 128);
    if (
      (settings.area === "Rectangle" &&
        (x < settings.left ||
          x >= settings.left + settings.width ||
          y < settings.top ||
          y >= settings.top + settings.height)) ||
      (settings.area === "Upper half" && i >= 2048) ||
      (settings.area === "Lower half" && i < 2048)
    ) {
      continue;
    }
    const replacement = settings.mappings[hex(data, i)];
    if (replacement) {
      data.set(rgb(replacement), i);
    } else if (settings.seed && distance(seed, data, i) <= settings.distance) {
      const target = rgb(settings.mappings[settings.seed] ?? settings.seed);
      data.set(
        target.map((channel, n) => channel + data[i + n] - seed[n]),
        i
      );
    }
  }
  return new ImageData(data, 32, 32);
}
