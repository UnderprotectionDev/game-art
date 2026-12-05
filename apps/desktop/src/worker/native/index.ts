import { createRequire } from "node:module";
import path from "node:path";

import { codexDiagnosisSchema } from "@gameartcraft/contracts";

const isCallable = (value: unknown): value is (...args: unknown[]) => unknown =>
  typeof value === "function";

export const loadCore = (directory: string) => {
  let abi = "";
  if (process.platform === "win32") {
    abi = "-msvc";
  } else if (process.platform === "linux") {
    abi = "-gnu";
  }
  const target = `${process.platform}-${process.arch}${abi}`;
  const addon: unknown = createRequire(import.meta.url)(
    path.join(directory, `gameartcraft-native.${target}.node`)
  );
  if (
    typeof addon !== "object" ||
    addon === null ||
    !("coreVersion" in addon) ||
    !isCallable(addon.coreVersion) ||
    !("diagnoseCodex" in addon) ||
    !isCallable(addon.diagnoseCodex)
  ) {
    throw new Error("Invalid core addon");
  }
  const { coreVersion, diagnoseCodex } = addon;
  const version = (): string => {
    const result: unknown = coreVersion();
    if (typeof result !== "string") {
      throw new TypeError("Invalid core version");
    }
    return result;
  };
  return {
    coreVersion: version,
    async diagnoseCodex(executable: string | undefined) {
      const result: unknown = await diagnoseCodex(executable);
      if (typeof result !== "string") {
        throw new TypeError("Invalid Codex diagnostic result");
      }
      return codexDiagnosisSchema.parse(JSON.parse(result));
    },
  };
};
