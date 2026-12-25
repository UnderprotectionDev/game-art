import { createFileRoute } from "@tanstack/react-router";

import { World } from "@/features/world/world";

export const Route = createFileRoute("/")({
  component: World,
  head: () => ({
    // The first screen draws with these before the world is here.
    links: ["loader", "loader-sky", "vfx"].map((name) => ({
      rel: "preload",
      href: `/art/world/${name}.webp`,
      as: "fetch",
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
