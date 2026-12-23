import { createFileRoute } from "@tanstack/react-router";

import { Downloads } from "@/features/downloads/ui/views/downloads";

export const Route = createFileRoute("/downloads")({
  component: Downloads,
  head: () => ({
    meta: [
      { title: "Download for macOS · GameArtCraft" },
      {
        name: "description",
        content:
          "Where the GameArtCraft build for Apple silicon Macs will be offered.",
      },
    ],
  }),
});
