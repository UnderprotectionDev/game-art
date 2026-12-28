import { createFileRoute } from "@tanstack/react-router";

import { World } from "@/features/world/world";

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
    meta: [
      { title: "GameArtCraft — Game art for macOS" },
      {
        name: "description",
        content:
          "GameArtCraft draws the characters, items, tiles and animation for your 2D game on macOS.",
      },
    ],
  }),
});
