import { createFileRoute } from "@tanstack/react-router";

import { Missing } from "@/features/product/ui/views/missing";

export const Route = createFileRoute("/404")({
  component: Missing,
  head: () => ({
    meta: [
      { title: "404 · GameArtCraft" },
      { name: "robots", content: "noindex" },
    ],
  }),
});
