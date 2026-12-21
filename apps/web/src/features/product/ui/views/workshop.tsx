import { buttonVariants } from "@gameartcraft/ui/components/button-variants";
import { Download } from "lucide-react";

import { useStaticMotion } from "../motion/motion-control";
import type { catalogue } from "./collections";
import { Emberwood } from "./emberwood";
import type { useEmberwood } from "./emberwood";

type Sample = (typeof catalogue)[number];

export function Library({
  onSelect,
  world,
}: {
  world: ReturnType<typeof useEmberwood>;
  onSelect: (asset: Sample) => void;
}) {
  const still = useStaticMotion();
  function open(asset: Sample) {
    onSelect(asset);
    document
      .querySelector("#zoom")
      ?.scrollIntoView({ behavior: still ? "instant" : "smooth" });
  }
  return (
    <section id="library" className="asset-wall" aria-label="Scene builder">
      <Emberwood world={world} open={open} />
    </section>
  );
}

export function DownloadLink() {
  return (
    <a
      href="/downloads/"
      className={buttonVariants({ className: "download-button" })}
    >
      <Download size={18} />
      Download for macOS
    </a>
  );
}
