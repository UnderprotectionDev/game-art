import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  component: () => (
    <main>
      <h1>GameArtCraft</h1>
      <p>Development skeleton</p>
    </main>
  ),
});
