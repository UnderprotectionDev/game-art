import { describe, expect, it } from "vitest";

const registry = import.meta.glob(
  ["../src/components/*.tsx", "!../src/components/*.stories.tsx"],
  {
    eager: true,
  }
);

const stories = import.meta.glob("../src/components/*.stories.tsx");

describe("Base Nova registry", () => {
  it("has a Storybook entry for every shared component module", () => {
    const expected = Object.keys(registry).map((file) =>
      file.replace(/\.tsx$/u, ".stories.tsx")
    );
    expect(Object.keys(stories).toSorted()).toStrictEqual(expected.toSorted());
  });

  it("loads every component module and the TanStack form adapter", () => {
    const components = Object.keys(registry).filter(
      (file) => !file.endsWith(".stories.tsx")
    );
    expect(components).toHaveLength(66);
    expect(registry["../src/components/form.tsx"]).toHaveProperty("useAppForm");
    expect(registry["../src/components/sonner.tsx"]).toHaveProperty("Toaster");
  });
});
