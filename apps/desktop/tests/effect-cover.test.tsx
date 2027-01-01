// @vitest-environment jsdom
import type { contract } from "@gameartcraft/contracts";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { EffectCover } from "../src/renderer/features/vfx/ui/effect-cover";
import { fakeVfx, kitPicture, vfxIds } from "./vfx-fake";
import type { FakeVfxOptions } from "./vfx-fake";

function renderCover(options?: FakeVfxOptions) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only effects are asked for
  const utils = createTanstackQueryUtils({
    vfx: fakeVfx(options).handlers,
  } as unknown as ContractRouterClient<typeof contract>);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <EffectCover
        vfx={utils.vfx}
        projectId={vfxIds.projectId}
        jobId={vfxIds.jobId}
        resultId={vfxIds.c1}
      >
        <i>sheet</i>
      </EffectCover>
    </QueryClientProvider>
  ).container;
}

describe("a small picture of an effect", () => {
  afterEach(cleanup);

  it("shows one cleaned frame, not the sheet", async () => {
    const cover = renderCover();
    await waitFor(() => {
      expect(cover.querySelector("img")?.getAttribute("src")).toBe(
        kitPicture("raw_5")
      );
    });
    expect(cover.textContent).toBe("");
  });

  it("falls back to the sheet when no frame can be cut", async () => {
    const cover = renderCover({ fails: { open: "SHEET_INVALID" } });
    await waitFor(() => {
      expect(cover.textContent).toBe("sheet");
    });
  });
});
