import { describe, expect, it } from "vitest";

const registry = import.meta.glob([
  "../src/components/*.tsx",
  "!../src/components/*.stories.tsx",
]);

const stories = import.meta.glob("../src/components/*.stories.tsx");

describe("Base Nova registry", () => {
  it("has a Storybook entry for every shared component module", () => {
    const expected = Object.keys(registry).map((file) =>
      file.replace(/\.tsx$/u, ".stories.tsx")
    );
    expect(Object.keys(stories).toSorted()).toStrictEqual(expected.toSorted());
  });
});
