import { describe, expect, it } from "vitest";

const registry = import.meta.glob(
  ["../src/components/*.tsx", "!../src/components/*.stories.tsx"],
  {
    eager: true,
  }
);

describe("Base Nova registry", () => {
  it("loads every component module and the TanStack form adapter", () => {
    const components = Object.keys(registry).filter(
      (file) => !file.endsWith(".stories.tsx")
    );
    expect(components).toHaveLength(65);
    expect(registry["../src/components/form.tsx"]).toHaveProperty("useAppForm");
    expect(registry["../src/components/sonner.tsx"]).toHaveProperty("Toaster");
  });
});
