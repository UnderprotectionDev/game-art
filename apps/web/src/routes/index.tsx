import { createFileRoute } from "@tanstack/react-router";

import { World } from "@/features/world/world";

export const Route = createFileRoute("/")({
  component: World,
  head: () => ({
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
