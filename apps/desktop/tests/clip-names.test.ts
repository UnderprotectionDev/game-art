import { describe, expect, it } from "vitest";

import { clipNames } from "../src/renderer/features/animations/ui/clip-editor/clip-names";

type Document = Parameters<typeof clipNames>[0];

const names = (name: string, characterName: string) =>
  clipNames(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the fields a name is made from.
    {
      name,
      origin: {
        resultId: "88888888-8888-4888-8888-888888888888",
        referenceRevisionId: "99999999-9999-4999-8999-999999999999",
      },
      base: { revision: null },
      target: { kind: "candidate" },
      direction: { view: { characterName } },
    } as unknown as Document,
    []
  );

describe("clip names", () => {
  it("says the character once", () => {
    expect(names("Goblin walk", "Goblin").title).toBe("Goblin · Walk");
    expect(names("Goblin, east walk", "Goblin").title).toBe(
      "Goblin · East walk"
    );
  });

  it("keeps a name of its own as it was written", () => {
    expect(names("Goblins march", "Goblin").clip).toBe("Goblins march");
    expect(names("march", "Goblin").clip).toBe("march");
    expect(names("Goblin", "Goblin").clip).toBe("Goblin");
  });
});
