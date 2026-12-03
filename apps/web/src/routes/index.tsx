import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  component: () => (
    <main className="p-10">
      <h1>GameArtCraft</h1>
      <p>Development skeleton</p>
    </main>
  ),
});
