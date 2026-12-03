import { createRequire } from "node:module";
import path from "node:path";

const isCallable = (value: unknown): value is () => unknown =>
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
    !isCallable(addon.coreVersion)
  ) {
    throw new Error("Invalid core addon");
  }
  const { coreVersion } = addon;
  const version = (): string => {
    const result: unknown = coreVersion();
    if (typeof result !== "string") {
      throw new TypeError("Invalid core version");
    }
    return result;
  };
  return { coreVersion: version };
};
