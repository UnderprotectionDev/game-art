import { createFileRoute } from "@tanstack/react-router";

import { Downloads } from "@/features/downloads/ui/views/downloads";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/downloads")({
  component: Downloads,
  head: () => ({
    meta: pageMeta(
      "Download for macOS · GameArtCraft",
      "The GameArtCraft build for Apple silicon Macs is not available yet. Explore the sample world and check AI generation requirements."
    ),
  }),
});
