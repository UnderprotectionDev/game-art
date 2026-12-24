import { contract } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ClientLink } from "@orpc/client";
import { isContractProcedure } from "@orpc/contract";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { submitAction, withActionIds } from "../src/renderer/ipc/action-id";

const options = { context: {} };
type Call = ClientLink<typeof options.context>["call"];

function procedures(
  node: unknown,
  path: readonly string[] = []
): { path: readonly string[]; schema: unknown }[] {
  if (isContractProcedure(node)) {
    const schema: unknown = node["~orpc"].inputSchema;
    return [{ path, schema }];
  }
  if (typeof node === "object" && node !== null) {
    return Object.entries(node).flatMap(([key, child]: [string, unknown]) =>
      procedures(child, [...path, key])
    );
  }
  return [];
}

describe("local action IDs", () => {
  it("wraps every contract procedure that accepts an action ID", async () => {
    const input = { projectId: crypto.randomUUID() };
    const calls = procedures(contract);
    const expected = calls
      .filter(
        ({ schema }) =>
          schema instanceof z.ZodObject && "actionId" in schema.shape
      )
      .map(({ path }) => path);
    const write = vi.fn<Call>().mockResolvedValue(null);
    const link = withActionIds({ call: write });
    await Promise.all(
      calls.map(async ({ path }) => await link.call(path, input, options))
    );
    const actual = write.mock.calls.flatMap(([path, body]) =>
      typeof body === "object" &&
      body !== null &&
      "actionId" in body &&
      z.uuid().safeParse(body.actionId).success
        ? [path]
        : []
    );
    expect(actual).toStrictEqual(expected);
  });

  it("reuses the ID through a replacement link until the write is acknowledged", async () => {
    const path = ["editing", "applyPixelGrid"];
    const projectId = crypto.randomUUID();
    const resultId = crypto.randomUUID();
    const input = { grid: { projectId, resultId }, expectedPalette: null };
    const write = vi.fn<Call>();
    const disconnect = new Error("Message port closed");
    write.mockRejectedValueOnce(disconnect).mockResolvedValue(null);
    await expect(
      withActionIds({ call: write }).call(path, input, options)
    ).rejects.toThrow(disconnect);
    await withActionIds({ call: write }).call(
      path,
      { expectedPalette: null, grid: { resultId, projectId } },
      options
    );
    expect(write.mock.calls[1]).toStrictEqual(write.mock.calls[0]);
    await withActionIds({ call: write }).call(path, input, options);
    expect(write.mock.calls[2]).not.toStrictEqual(write.mock.calls[1]);
  });

  it("clears a conflict so the next submission uses a fresh ID", async () => {
    const path = ["styles", "savePalette"];
    const input = { projectId: crypto.randomUUID(), name: "Forest" };
    const conflict = new ORPCError("ACTION_CONFLICT");
    const write = vi
      .fn<Call>()
      .mockRejectedValueOnce(conflict)
      .mockResolvedValue(null);
    const link = withActionIds({ call: write });
    await expect(link.call(path, input, options)).rejects.toThrow(conflict);
    await link.call(path, input, options);
    expect(write.mock.calls[0]).not.toStrictEqual(write.mock.calls[1]);
  });

  it("uses the inspected PNG digest across different file selections", async () => {
    const path = ["assets", "importPng"];
    const key = { projectId: crypto.randomUUID(), sha256: "ab".repeat(32) };
    const write = vi.fn<Call>();
    write
      .mockRejectedValueOnce(new Error("Message port closed"))
      .mockResolvedValue(null);
    const submit = async (selectionId: string) =>
      await submitAction(
        path,
        key,
        async (actionId) =>
          await withActionIds({ call: write }).call(
            path,
            { projectId: key.projectId, selectionId, actionId },
            options
          )
      );
    const firstSelection = crypto.randomUUID();
    const secondSelection = crypto.randomUUID();
    await expect(submit(firstSelection)).rejects.toThrow("Message port closed");
    await submit(secondSelection);
    const request = z.object({
      projectId: z.uuid(),
      actionId: z.uuid(),
      selectionId: z.uuid(),
    });
    const first = request.parse(write.mock.calls[0]?.[1]);
    expect(write).toHaveBeenLastCalledWith(
      path,
      { ...first, selectionId: secondSelection },
      options
    );
    expect(first.selectionId).toBe(firstSelection);
  });

  it("passes through explicitly identified writes and edits to existing palettes", async () => {
    const call = vi.fn<Call>().mockResolvedValue(null);
    const link = withActionIds({ call });
    const path = ["styles", "savePalette"];
    const projectId = crypto.randomUUID();
    const explicit = { projectId, actionId: crypto.randomUUID() };
    const edit = { projectId, editingId: crypto.randomUUID() };
    await link.call(path, explicit, options);
    await link.call(path, edit, options);
    expect(call.mock.calls).toStrictEqual([
      [path, explicit, options],
      [path, edit, options],
    ]);
  });
});
