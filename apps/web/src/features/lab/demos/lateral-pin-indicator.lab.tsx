import { useMemo } from "react";

import { LateralPinIndicator } from "@/features/product/ui/components/lateral-pin-indicator/lateral-pin-indicator";

import { testSpriteVariants } from "../gsap-lab-images";

const LABELS = ["Item 1", "Item 2", "Item 3", "Item 4"];

export default function LateralPinIndicatorLab() {
  const items = useMemo(() => {
    const images = testSpriteVariants(LABELS.length, 96, 128, 16);
    return LABELS.map((label, index) => ({
      label,
      src: images[index] ?? "",
      alt: `Test image ${index + 1}`,
    }));
  }, []);
  return (
    <div>
      <section className="flex h-screen items-center justify-center text-neutral-500">
        Scroll down
      </section>
      <LateralPinIndicator items={items} />
      <section className="h-screen" />
    </div>
  );
}
