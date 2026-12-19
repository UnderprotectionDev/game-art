import type { ReactNode } from "react";

import type { InspectorVariant } from "./features/_variants/library-inspector/variants";

export function StatesGate({ app }: { app: ReactNode }): ReactNode {
  return app;
}

export function useDockVariant(): string | undefined {
  return undefined;
}

export function useInspectorVariant<Model>(model: Model): {
  model: Model;
  variant?: InspectorVariant;
} {
  return { model };
}
