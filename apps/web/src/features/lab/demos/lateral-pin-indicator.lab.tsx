import { useMemo } from "react";

import { LateralPinIndicator } from "@/features/product/ui/components/lateral-pin-indicator/lateral-pin-indicator";

import { testSpriteVariants } from "../gsap-lab-images";
import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "Lateral pin indicator",
  kind: "gsap",
  source: "https://demos.gsap.com/demo/lateral-pin-indicator",
  note: "Pinned section: the side line fills with scroll, each step lights its label and swaps the slide.",
};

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
