import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { build } from "cn/build";
import { createCn } from "cn/config";
import { describe, expect, it } from "vitest";

import extension from "../src/lib/cn-config";
import { cn } from "../src/lib/utils";

const lib = path.join(import.meta.dirname, "../src/lib");

describe("class merger", () => {
  it("the shipped tables belong to the present configuration", async () => {
    const folder = await mkdtemp(path.join(tmpdir(), "cn-tables-"));
    try {
      const { source } = await build({
        cwd: lib,
        config: "cn-config.ts",
        css: false,
        full: true,
        out: path.join(folder, "cn-tables.gen.ts"),
      });
      expect(source).toBe(
        await readFile(path.join(lib, "cn-tables.gen.ts"), "utf-8")
      );
    } finally {
      await rm(folder, { recursive: true });
    }
  });

  it("the shipped merger answers like the configuration it comes from", () => {
    const compiled = createCn(extension);
    for (const classes of [
      "text-label text-workbench-text text-body",
      "shadow-raised shadow-well hover:shadow-floating hover:shadow-menu",
      "rounded-control rounded-t-card rounded-overlay",
      "p-2 px-4 p-[3px] md:p-1 md:px-[calc(1rem+2px)]",
      "leading-doc-body text-sm/6 tracking-label tracking-tight",
      "bg-red-500/50 bg-[url(x.png)] !mt-1 mt-2! -mt-4 size-4 h-2 w-3",
      "group-data-[state=open]:flex group-data-[state=open]:hidden custom",
    ]) {
      expect(cn(classes)).toBe(compiled(classes));
    }
    expect(cn("text-label", "text-workbench-text")).toBe(
      "text-label text-workbench-text"
    );
    expect(cn("shadow-raised", { "shadow-well": true })).toBe("shadow-well");
  });
});
