import { createRouter, lazyRouteComponent } from "@tanstack/react-router";

import { routeTree } from "./routeTree.gen";

export function getRouter() {
  return createRouter({
    routeTree,
    defaultNotFoundComponent: lazyRouteComponent(
      async () => await import("@/features/product/ui/views/missing"),
      "Missing"
    ),
  });
}
declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
