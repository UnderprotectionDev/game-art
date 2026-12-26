import { createReadStream, statSync } from "node:fs";
import type { Stats } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";

import { describe, expect, it } from "vitest";

// Resolve exactly as each consuming parent does, not from the root hoist.
const desktop = createRequire(
  new URL("../apps/desktop/package.json", import.meta.url)
);
const builder = createRequire(desktop.resolve("app-builder-lib/package.json"));
const universal = createRequire(
  builder.resolve("@electron/universal/package.json")
);
const osxSign = createRequire(builder.resolve("@electron/osx-sign"));
const rebuild = createRequire(builder.resolve("@electron/rebuild"));
const gyp = createRequire(rebuild.resolve("node-gyp/package.json"));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function resolveVersion(load: NodeJS.Require, dependency: string) {
  const metadata: unknown = load(`${dependency}/package.json`);
  if (!isRecord(metadata) || typeof metadata.version !== "string") {
    throw new Error(`Missing version for ${dependency}`);
  }
  return metadata.version;
}

type ExtractOptions = {
  cwd: string;
  strip: number;
  filter?: (name: string) => boolean;
} & ({ file: string } | { input: AsyncIterable<unknown> });

interface TarApi {
  create: (
    options: { cwd: string; file: string; gzip: boolean; portable: boolean },
    files: string[]
  ) => Promise<void>;
  extract: (options: ExtractOptions) => Promise<void>;
}

function isTarApi(value: unknown): value is TarApi {
  return (
    isRecord(value) &&
    typeof value.create === "function" &&
    typeof value.extract === "function"
  );
}

interface PlistFile {
  savePlistFile: (file: string, data: unknown) => Promise<void>;
  parsePlistFile: (file: string) => Promise<unknown>;
}

function isPlistFile(value: unknown): value is PlistFile {
  return (
    isRecord(value) &&
    typeof value.savePlistFile === "function" &&
    typeof value.parsePlistFile === "function"
  );
}

interface MatcherModule {
  FileMatcher: new (
    from: string,
    to: string,
    expand: (value: string) => string,
    patterns: string[]
  ) => {
    createFilter: () => (file: string, stat: Stats) => boolean;
  };
}

function isMatcherModule(value: unknown): value is MatcherModule {
  return isRecord(value) && typeof value.FileMatcher === "function";
}

interface MinimatchModule {
  minimatch: (
    file: string,
    pattern: string,
    options: { matchBase: boolean }
  ) => boolean;
}

function isMinimatchModule(value: unknown): value is MinimatchModule {
  return isRecord(value) && typeof value.minimatch === "function";
}

interface PlistApi {
  build: (value: unknown) => string;
  parse: (xml: string) => unknown;
}

function isPlistApi(value: unknown): value is PlistApi {
  return (
    isRecord(value) &&
    typeof value.build === "function" &&
    typeof value.parse === "function"
  );
}

describe("temporary package-tool security overrides", () => {
  it("resolves each affected parent to its reviewed stable versions", () => {
    const updater = createRequire(
      desktop.resolve("electron-updater/package.json")
    );
    expect(resolveVersion(updater, "semver")).toBe("7.8.6");
    expect(resolveVersion(builder, "semver")).toBe("7.8.6");
  });

  it("resolves patched tar and minimatch versions", () => {
    expect(resolveVersion(builder, "tar")).toBe("8.1.0");
    expect(resolveVersion(gyp, "tar")).toBe("8.1.0");
    expect(resolveVersion(builder, "minimatch")).toBe("11.0.10");
    expect(resolveVersion(universal, "minimatch")).toBe("11.0.10");
  });

  it("reads and writes property lists for packaging, signing and universal builds", () => {
    // Plist 5 does not export package.json, so read it next to its entry.
    for (const parent of [builder, universal, osxSign]) {
      const metadata: unknown = parent(
        path.join(path.dirname(parent.resolve("plist")), "../package.json")
      );
      expect(metadata).toMatchObject({ version: "5.0.1" });
      const plist: unknown = parent("plist");
      if (!isPlistApi(plist)) {
        throw new Error("Missing reviewed plist API");
      }
      const info = {
        CFBundleName: "GameArtCraft & co",
        LSUIElement: true,
        ElectronAsarIntegrity: { "Resources/app.asar": { hash: "abc" } },
        CFBundleURLTypes: [{ CFBundleURLSchemes: ["gac"] }],
      };
      expect(plist.parse(plist.build(info))).toStrictEqual(info);
    }
  });

  it("preserves the builder and node-gyp archive operations", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "gac-packager-"));
    try {
      const source = path.join(directory, "source");
      const archive = path.join(directory, "fixture.tar.gz");
      const output = path.join(directory, "output");
      const streamOutput = path.join(directory, "stream-output");
      await mkdir(source);
      await mkdir(output);
      await mkdir(streamOutput);
      await writeFile(path.join(source, "sample.h"), "fixture header");
      await writeFile(path.join(source, "sample.txt"), "fixture text");

      const builderTar: unknown = builder("tar");
      const gypTar: unknown = gyp("tar");
      if (!isTarApi(builderTar) || !isTarApi(gypTar)) {
        throw new Error("Missing reviewed tar API");
      }
      await builderTar.create(
        { cwd: directory, file: archive, gzip: true, portable: true },
        ["source"]
      );
      await builderTar.extract({ file: archive, cwd: output, strip: 1 });
      await expect(
        readFile(path.join(output, "sample.txt"), "utf-8")
      ).resolves.toBe("fixture text");

      // Node-gyp's patched pipeline hands the async iterable to tar's extractor.
      await pipeline(createReadStream(archive), async (input) => {
        await gypTar.extract({
          input,
          cwd: streamOutput,
          strip: 1,
          filter: (name) => name.endsWith(".h"),
        });
      });
      await expect(
        readFile(path.join(streamOutput, "sample.h"), "utf-8")
      ).resolves.toBe("fixture header");
      await expect(
        readFile(path.join(streamOutput, "sample.txt"))
      ).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("writes and reads Info.plist data through the builder", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "gac-plist-"));
    try {
      const plistFile: unknown = builder("./out/util/plist.js");
      if (!isPlistFile(plistFile)) {
        throw new Error("Missing builder plist API");
      }
      const file = path.join(directory, "Info.plist");
      const info = {
        CFBundleName: "Şövalye & Co",
        LSRequiresNativeExecution: true,
        ElectronAsarIntegrity: {
          "Resources/app.asar": { algorithm: "SHA256" },
        },
      };
      await plistFile.savePlistFile(file, info);
      // plist builds null-prototype objects, so compare the data alone.
      const parsed = await plistFile.parsePlistFile(file);
      expect(structuredClone(parsed)).toStrictEqual(info);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("preserves packaging include/exclude and universal file matching", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "gac-matcher-"));
    try {
      const output = path.join(directory, "out");
      const modules = path.join(output, "node_modules");
      const entry = path.join(output, "main.mjs");
      const excluded = path.join(modules, "unused.js");
      await mkdir(modules, { recursive: true });
      await writeFile(entry, "fixture");
      await writeFile(excluded, "fixture");

      const matcherModule: unknown = builder("./out/fileMatcher.js");
      const universalModule: unknown = universal("minimatch");
      if (
        !isMatcherModule(matcherModule) ||
        !isMinimatchModule(universalModule)
      ) {
        throw new Error("Missing reviewed matcher API");
      }
      const matcher = new matcherModule.FileMatcher(
        directory,
        directory,
        (value) => value,
        ["out/**", "!**/node_modules/**"]
      );
      const filter = matcher.createFilter();
      expect(filter(output, statSync(output))).toBeTruthy();
      expect(filter(entry, statSync(entry))).toBeTruthy();
      expect(filter(excluded, statSync(excluded))).toBeFalsy();

      expect(
        universalModule.minimatch("Resources/native/example.node", "*.node", {
          matchBase: true,
        })
      ).toBeTruthy();
      expect(
        universalModule.minimatch("Resources/native/example.txt", "*.node", {
          matchBase: true,
        })
      ).toBeFalsy();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});

interface ArchiveApi {
  createPackage: (source: string, destination: string) => Promise<void>;
  listPackage: (destination: string) => string[];
}

function isArchiveApi(value: unknown): value is ArchiveApi {
  return (
    isRecord(value) &&
    typeof value.createPackage === "function" &&
    typeof value.listPackage === "function"
  );
}

type Cleanup = (
  pattern: string,
  callback: (error: Error | null) => void
) => void;

function isCleanup(value: unknown): value is Cleanup {
  return typeof value === "function" && "sync" in value;
}

describe("package tool glob compatibility", () => {
  it("archives a real source tree and supports both legacy cleanup callers", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "gac-glob-"));
    try {
      const source = path.join(root, "source");
      await mkdir(source);
      await writeFile(path.join(source, "entry.js"), "export {}");
      const archive = path.join(root, "app.asar");
      const asar: unknown = builder("@electron/asar");
      if (!isArchiveApi(asar)) {
        throw new Error("Missing ASAR API");
      }
      expect(
        resolveVersion(createRequire(builder.resolve("@electron/asar")), "glob")
      ).toBe("14.0.7");
      await asar.createPackage(source, archive);
      const entries = [path.join(path.sep, "entry.js")];
      expect(asar.listPackage(archive)).toStrictEqual(entries);
      const temp = createRequire(desktop.resolve("temp"));
      const launcher = createRequire(
        createRequire(import.meta.url).resolve("@lhci/cli/package.json")
      );
      const chrome = createRequire(launcher.resolve("chrome-launcher"));
      await Promise.all(
        [temp, chrome].map(async (parent, index) => {
          const cleanup: unknown = parent("rimraf");
          if (!isCleanup(cleanup)) {
            throw new Error("Missing rimraf API");
          }
          expect(
            resolveVersion(createRequire(parent.resolve("rimraf")), "glob")
          ).toBe("14.0.7");
          const scratch = path.join(root, `scratch.${index}`);
          await writeFile(scratch, "temporary");
          // Glob patterns use forward slashes even on Windows.
          const pattern = path
            .join(root, `*.${index}`)
            .split(path.sep)
            .join("/");
          await promisify(cleanup)(pattern);
          await expect(readFile(scratch)).rejects.toMatchObject({
            code: "ENOENT",
          });
          expect(asar.listPackage(archive)).toStrictEqual(entries);
        })
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
