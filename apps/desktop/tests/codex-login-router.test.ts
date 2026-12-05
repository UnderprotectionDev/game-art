import { call } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";

import { createRouter } from "../src/worker/ipc/router";

function routerWith(
  started: Awaited<ReturnType<Parameters<typeof createRouter>[3]["start"]>>
) {
  return createRouter(
    "0.0.0",
    () => "0.0.0",
    vi.fn(),
    {
      start: async () => await Promise.resolve(started),
      status: () => "idle",
      cancel: () => "cancelled",
    },
    {
      create: vi.fn<Parameters<typeof createRouter>[4]["create"]>(),
      current: async () => await Promise.resolve(null),
      open: vi.fn<Parameters<typeof createRouter>[4]["open"]>(),
      close: async () => await Promise.resolve(null),
    }
  );
}

describe("Codex sign-in transport", () => {
  it("maps an unopened browser to a typed oRPC error", async () => {
    const router = routerWith({ browserOpened: false });
    await expect(
      call(router.codex.startLogin, undefined)
    ).rejects.toMatchObject({
      code: "BROWSER_UNAVAILABLE",
      defined: true,
    });
  });

  it("returns the core status once the browser opened", async () => {
    const router = routerWith({ browserOpened: true, status: "pending" });
    await expect(call(router.codex.startLogin, undefined)).resolves.toBe(
      "pending"
    );
  });
});
