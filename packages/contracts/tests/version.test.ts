import { describe, expect, it } from "vitest";

import { versionSchema } from "../src";

describe("bootstrap", () => {
  it("version output requires both versions", () => {
    expect(
      versionSchema.safeParse({ appVersion: "0.1.0", coreVersion: "0.1.0" })
        .success
    ).toBeTruthy();
    expect(
      versionSchema.safeParse({ appVersion: "0.1.0" }).success
    ).toBeFalsy();
  });
});
