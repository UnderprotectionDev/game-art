import { createFileRoute } from "@tanstack/react-router";

import { Landing } from "@/features/product/ui/views/landing";

export const Route = createFileRoute("/")({
  component: () => <Landing />,
  head: () => ({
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
