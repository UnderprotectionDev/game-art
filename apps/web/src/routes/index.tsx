import { createFileRoute } from "@tanstack/react-router";

import { World } from "@/features/world/world";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/")({
  component: World,
  head: () => ({
    // The loader draws with these; the words of the page go first.
    links: ["loader", "loader-sky"].map((name) => ({
      rel: "preload",
      href: `/art/world/${name}.webp`,
      as: "fetch",
      fetchPriority: "low" as const,
      crossOrigin: "anonymous" as const,
    })),
    meta: pageMeta(
      "GameArtCraft — Game art for macOS",
      "Explore a sample 2D game world with GameArtCraft for macOS. Preview character art, tiles and animation. The Mac build is not available yet."
    ),
  }),
});
