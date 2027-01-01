import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import type { GuidePose, MotionPreset } from "./motion-presets";

const MAX_SIDE = 128;
const MARGIN = 10;

interface Figure {
  pixels: readonly { x: number; y: number }[];
  left: number;
  bottom: number;
  width: number;
  height: number;
}

/** The drawn pixels of the reference, on a grid small enough to redraw. */
async function readFigure(src: string): Promise<Figure> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const scale = Math.min(
    1,
    MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight)
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (context === null) {
    throw new Error("The motion guide needs a canvas.");
  }
  context.imageSmoothingEnabled = false;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const pixels: { x: number; y: number }[] = [];
  let [left, right, top, bottom] = [canvas.width, 0, canvas.height, 0];
  for (let index = 3; index < data.length; index += 4) {
    if ((data[index] ?? 0) >= 128) {
      const x = ((index - 3) / 4) % canvas.width;
      const y = Math.floor((index - 3) / 4 / canvas.width);
      pixels.push({ x, y });
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (pixels.length === 0) {
    throw new Error("The reference has no drawn pixels.");
  }
  return {
    pixels,
    left,
    bottom,
    width: right - left + 1,
    height: bottom - top + 1,
  };
}

/** The column between the feet. */
function hipColumn({ pixels, bottom, height }: Figure) {
  const feet = pixels
    .filter(({ y }) => bottom - y < height * 0.12)
    .map(({ x }) => x);
  return (Math.min(...feet) + Math.max(...feet)) / 2;
}

function drawPose(figure: Figure, pose: GuidePose) {
  const { pixels, left, bottom, width, height } = figure;
  const unit = height / 28;
  const margin = Math.ceil(MARGIN * unit);
  const side = Math.max(width, height) + margin;
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext("2d");
  if (context === null) {
    throw new Error("The motion guide needs a canvas.");
  }
  const legs = height * 0.25;
  const hip = hipColumn(figure);
  const offset = Math.round((side - width) / 2) - left;
  const { lift = 0, dip = 0, lean = 0, stride = 0, raise } = pose;
  for (const { x, y } of pixels) {
    const above = bottom - y;
    const leg = above < legs;
    const foot = x < hip ? "rear" : "front";
    let across = lean * (above / height);
    let up = lift - (leg ? 0 : dip);
    if (leg) {
      // The swing grows from the hip to the foot, so the leg stays attached.
      across += (foot === "rear" ? -1 : 1) * stride * (1 - above / legs);
      up += raise?.foot === foot ? raise.by : 0;
    }
    context.fillRect(
      x + offset + Math.round(across * unit),
      side - 1 - Math.round(above * (pose.height ?? 1) + up * unit),
      1,
      1
    );
  }
  return canvas.toDataURL();
}

async function drawGuide(src: string, preset: MotionPreset) {
  const figure = await readFigure(src);
  return preset.guide.map((pose) => drawPose(figure, pose));
}

/** The four guide poses of a preset, standing on their bottom edge. */
export function useMotionGuide(
  src: string | undefined,
  preset: MotionPreset | undefined
) {
  const { data } = useQuery({
    queryKey: ["motionGuide", preset?.label, src],
    queryFn: async () =>
      src === undefined || preset === undefined
        ? null
        : await drawGuide(src, preset),
    enabled: src !== undefined && preset !== undefined,
    networkMode: "always",
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  });
  return data ?? undefined;
}

/** Steps through the planned frames at the preview speed. */
export function useGuideCell(count: number, active: boolean) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (
      !active ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return () => {
        /* The guide stands still. */
      };
    }
    const timer = setInterval(() => {
      setStep((current) => current + 1);
    }, 100);
    return () => {
      clearInterval(timer);
    };
  }, [active]);
  return step % count;
}

/** A small guide that plays the preset's timing. */
export function MotionGuide({
  poses,
  cells,
}: {
  poses: readonly string[];
  cells: readonly number[];
}) {
  const cell = useGuideCell(cells.length, true);
  return <img src={poses[cells[cell] ?? 0]} alt="" />;
}
