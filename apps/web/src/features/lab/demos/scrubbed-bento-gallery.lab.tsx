import { useMemo } from "react";

import { ScrubbedBentoGallery } from "@/features/product/ui/components/scrubbed-bento-gallery/scrubbed-bento-gallery";

import { testSpriteVariants } from "../gsap-lab-images";

const PARAGRAPHS = ["p1", "p2", "p3", "p4"];

export default function ScrubbedBentoGalleryLab() {
  const items = useMemo(
    () =>
      testSpriteVariants(8, 96, 96, 16).map((src, index) => ({
        src,
        alt: `Test image ${index + 1}`,
      })),
    []
  );
  return (
    <div>
      <ScrubbedBentoGallery items={items} />
      <div className="space-y-4 px-20 py-8">
        <h2 className="text-xl">Here is some content</h2>
        {PARAGRAPHS.map((id) => (
          <p className="text-neutral-400" key={id}>
            Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do
            eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim
            ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut
            aliquip ex ea commodo consequat.
          </p>
        ))}
      </div>
    </div>
  );
}
