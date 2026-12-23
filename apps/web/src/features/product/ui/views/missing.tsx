import { ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

import "./night-page.css";

const Snake = lazy(
  async () => await import("../components/snake-404/snake-404")
);
export function Missing() {
  return (
    <main className="night-page">
      <h1>Page not found</h1>
      <p>This path leads nowhere. Play a round, or walk back.</p>
      <a className="night-action" href="/">
        Back home
      </a>
      <ClientOnly>
        <Suspense fallback={null}>
          <div className="night-game">
            <Snake background="#141414" />
          </div>
        </Suspense>
      </ClientOnly>
    </main>
  );
}
