import { useMemo } from "react";

import { ScrollMultiply } from "@/features/product/ui/components/scroll-multiply/scroll-multiply";
import type { ScrollMultiplyItem } from "@/features/product/ui/components/scroll-multiply/scroll-multiply";

import type { LabMeta } from "../lab-registry";
import { drawTestSprite } from "../test-image";

export const meta: LabMeta = {
  title: "ScrollMultiply",
  kind: "paid",
  source: "own (GSAP ScrollTrigger), behaviour from Imageworks template",
  refs: [
    "/lab-refs/scroll-multiply/01-start.webp",
    "/lab-refs/scroll-multiply/02-mid.webp",
    "/lab-refs/scroll-multiply/03-end.webp",
    "/lab-refs/scroll-multiply/sequence.webp",
  ],
  note: "Scroll down: one card fades in, multiplies into a 4×3 grid (ease-out), holds, then card 6 grows while the rest fade. Pinned for 3.2 viewports, scrubbed.",
};

/** Per-variant RGB multipliers: tone shifts of one test sprite. */
const TONES: [number, number, number][] = [
  [1, 1, 1],
  [0.85, 0.95, 1.15],
  [1.05, 1, 0.95],
  [0.7, 0.7, 0.75],
  [0.9, 0.9, 0.9],
  [1.15, 1, 0.8],
  [1.2, 1.1, 1.05],
  [1, 0.9, 0.95],
  [-1, -1, -1],
  [1.25, 1.25, 1.25],
  [0.95, 1, 1],
  [0.8, 0.85, 1],
];

function variantUrl([r, g, b]: [number, number, number]) {
  const canvas = drawTestSprite(32);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return canvas.toDataURL("image/png");
  }
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    const red = data[i] ?? 0;
    const green = data[i + 1] ?? 0;
    const blue = data[i + 2] ?? 0;
    if (r < 0) {
      // Negative tone = monochrome.
      const grey = Math.round(red * 0.3 + green * 0.59 + blue * 0.11);
      data[i] = grey;
      data[i + 1] = grey;
      data[i + 2] = grey;
    } else {
      data[i] = Math.min(255, red * r);
      data[i + 1] = Math.min(255, green * g);
      data[i + 2] = Math.min(255, blue * b);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}

export default function ScrollMultiplyLab() {
  const items = useMemo<ScrollMultiplyItem[]>(
    () =>
      TONES.map((tone, index) => ({
        alt: `Variant ${index + 1}`,
        src: variantUrl(tone),
      })),
    []
  );

  return (
    <div>
      <p className="mb-4 text-sm text-neutral-400">Scroll down ↓</p>
      <div className="h-[50vh]" />
      <ScrollMultiply caption="Variant 6" items={items} />
      <div className="h-[60vh]" />
    </div>
  );
}
