// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useCheckInTilesets } from "../src/renderer/features/tilesets/ui/back-to-tileset";
import type { TilesetOpenRequest } from "../src/renderer/features/tilesets/ui/tileset-entries";
import {
  fakeCore,
  projectId,
  savedRevision,
  savedTileset,
  uuid,
} from "./tileset-core";

function edit(revisionId: string) {
  const core = fakeCore({
    tilesets: [
      savedTileset("10b1", {
        revisions: [savedRevision(1, "4e1"), savedRevision(2, "4e2")],
      }),
    ],
  });
  const open = vi.fn<(request: TilesetOpenRequest) => void>();
  function Approval() {
    return (
      useCheckInTilesets(core.orpc.tilesets, projectId, revisionId, open) ?? (
        <button type="button">Approve</button>
      )
    );
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Approval />
    </QueryClientProvider>
  );
  return { core, open };
}

describe("a Revision edited from the Library", () => {
  afterEach(cleanup);

  it("goes to the checks of its tileset instead of a plain approval", async () => {
    const { core, open } = edit(uuid("4e1"));
    await userEvent.click(
      await screen.findByRole("button", { name: "Check in Tilesets" })
    );
    expect(open).toHaveBeenCalledWith({
      tilesetId: uuid("10b1"),
      screen: "review",
    });
    // The edit is new work, so the saved list is read again.
    await waitFor(() => {
      expect(core.calls.list).toHaveBeenCalledTimes(2);
    });
  });

  it("keeps the plain approval for any other picture", async () => {
    const { core } = edit(uuid("4e9"));
    await waitFor(() => {
      expect(core.calls.list).toHaveBeenCalledWith(
        { projectId },
        expect.anything()
      );
    });
    expect(screen.getByRole("button", { name: "Approve" })).toBeTruthy();
  });
});
