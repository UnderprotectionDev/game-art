import { useQuery } from "@tanstack/react-query";

interface Spot {
  x: number;
  y: number;
  width: number;
  height: number;
}
const callHeight = 6;

/** The upper arc of the rim, where the eye finds it first. */
async function readSpot(rim: string): Promise<Spot | null> {
  const image = new Image();
  image.src = rim;
  await image.decode();
  const { naturalWidth: width, naturalHeight: height } = image;
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null) {
    return null;
  }
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, width, height);
  let spot: { left: number; right: number; top: number } | undefined;
  for (let y = 0; y < height; y += 1) {
    if (spot && y >= spot.top + callHeight) {
      break;
    }
    for (let x = 0; x < width; x += 1) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) > 0) {
        spot ??= { left: x, right: x, top: y };
        spot.left = Math.min(spot.left, x);
        spot.right = Math.max(spot.right, x);
      }
    }
  }
  return spot
    ? {
        x: spot.left,
        y: spot.top,
        width: spot.right - spot.left + 1,
        height: callHeight,
      }
    : null;
}

/** Points at the rim of the frame on screen. */
export function RimCallout({
  rim,
  colour,
  scale,
}: {
  rim: string | undefined;
  colour: string;
  scale: number;
}) {
  const { data } = useQuery({
    queryKey: ["vfx-rim-spot", rim],
    queryFn: async () => await readSpot(rim ?? ""),
    enabled: rim !== undefined && typeof OffscreenCanvas !== "undefined",
    networkMode: "always",
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 30_000,
  });
  if (!data) {
    return null;
  }
  const room = 6;
  return (
    <span className="vfx-callout" aria-hidden="true">
      <i
        style={{
          left: data.x * scale - room,
          top: data.y * scale - room,
          width: data.width * scale + room * 2,
          height: data.height * scale + room * 2,
        }}
      />
      <b style={{ left: (data.x + data.width) * scale + room * 2 }}>
        Background {colour}
      </b>
    </span>
  );
}
