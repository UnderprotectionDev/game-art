import { createFileRoute } from "@tanstack/react-router";

import { Landing } from "@/features/product/ui/views/landing";
import {
  compactMonitorArt,
  compactMonitorQuery,
  monitorArt,
} from "@/features/product/ui/views/monitor-art";

export const Route = createFileRoute("/")({
  component: () => <Landing />,
  head: () => ({
    links: [
      {
        rel: "preload",
        as: "image",
        href: compactMonitorArt,
        media: compactMonitorQuery,
        fetchPriority: "high",
      },
      {
        rel: "preload",
        as: "image",
        href: monitorArt,
        media: "(width > 700px)",
        fetchPriority: "high",
      },
    ],
    meta: [
      { title: "GameArtCraft — Game art for macOS" },
      {
        name: "description",
        content:
          "Create, refine and export game art on macOS. Compare candidates at 32 × 32 and try transparent PNG samples.",
      },
    ],
  }),
});
