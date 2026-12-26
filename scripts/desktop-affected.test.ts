import { describe, expect, it } from "vitest";

import { affectedDesktopTests } from "./desktop-affected";

const composer =
  "apps/desktop/src/renderer/features/generation/ui/generation-composer.css";

describe("Desktop test selection", () => {
  it("covers unsaved drafts and pending saves on editor changes", () => {
    const tests = affectedDesktopTests([
      "apps/desktop/src/renderer/features/editor/ui/workspace/eraser-tool.tsx",
    ]);
    expect(tests).toContain("apps/desktop/tests/draft-navigation.e2e.test.ts");
    expect(tests).toContain("apps/desktop/tests/editor-save-lock.e2e.test.ts");
  });

  it("includes generation and editor regressions for changes spanning both features", () => {
    const tests = affectedDesktopTests([
      composer,
      "apps/desktop/src/renderer/features/editor/ui/workspace/palette-tool.tsx",
      "docs/tech-stack.md",
    ]);
    expect(tests).toContain("apps/desktop/tests/palette-remap.e2e.test.ts");
    expect(tests).toContain("apps/desktop/tests/approval-visual.e2e.test.ts");
    expect(
      affectedDesktopTests([
        "apps/desktop/src/renderer/features/editor/ui/workspace/editor-workspace.tsx",
      ])
    ).toContain("apps/desktop/tests/jobs-visual.e2e.test.ts");
    expect(
      tests.filter((path) => path.endsWith("/generation-jobs.e2e.test.ts"))
    ).toHaveLength(1);
  });

  it("keeps a directly edited Electron scenario in the selection", () => {
    const scenario = "apps/desktop/tests/smoke.e2e.test.ts";
    expect(affectedDesktopTests([scenario])).toStrictEqual([scenario]);
  });

  it("runs the full suite when a changed scenario has been deleted", () => {
    expect(
      affectedDesktopTests(
        ["apps/desktop/tests/removed.e2e.test.ts"],
        () => false
      )
    ).toStrictEqual([]);
  });

  it("selects the full suite for shared or unknown code changes", () => {
    expect(
      affectedDesktopTests([composer, "packages/contracts/src/index.ts"])
    ).toStrictEqual([]);
  });
});
