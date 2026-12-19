import { ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

import "./landing.css";

const Snake = lazy(
  async () => await import("../components/snake-404/snake-404")
);
export function Missing() {
  return (
    <main className="landing missing">
      <h1>404 · Page not found</h1>
      <a className="action" href="/">
        ← Back home
      </a>
      <ClientOnly>
        <Suspense fallback={null}>
          <div className="game">
            <Snake background="#141414" />
          </div>
        </Suspense>
      </ClientOnly>
    </main>
  );
}
