import { createRequire } from "node:module";
import path from "node:path";

import {
  codexDiagnosisSchema,
  codexLoginStatusSchema,
  projectCreationResultSchema,
  projectSchema,
} from "@gameartcraft/contracts";

const isCallable = (value: unknown): value is (...args: unknown[]) => unknown =>
  typeof value === "function";

function hasProjectMethods(addon: object): addon is {
  createProject: (...args: unknown[]) => unknown;
  currentProject: (...args: unknown[]) => unknown;
  openProject: (...args: unknown[]) => unknown;
  closeProject: (...args: unknown[]) => unknown;
} {
  return (
    "createProject" in addon &&
    isCallable(addon.createProject) &&
    "currentProject" in addon &&
    isCallable(addon.currentProject) &&
    "openProject" in addon &&
    isCallable(addon.openProject) &&
    "closeProject" in addon &&
    isCallable(addon.closeProject)
  );
}

const decode = (value: unknown): unknown => {
  if (typeof value !== "string") {
    throw new TypeError("Invalid core native result");
  }
  try {
    return JSON.parse(value);
  } catch {
    throw new TypeError("Invalid core native result");
  }
};

export const loadCore = (directory: string, logs: string) => {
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
    !("initializeLogging" in addon) ||
    !isCallable(addon.initializeLogging) ||
    !("coreVersion" in addon) ||
    !isCallable(addon.coreVersion) ||
    !("diagnoseCodex" in addon) ||
    !isCallable(addon.diagnoseCodex) ||
    !("startCodexLogin" in addon) ||
    !isCallable(addon.startCodexLogin) ||
    !("codexLoginStatus" in addon) ||
    !isCallable(addon.codexLoginStatus) ||
    !("cancelCodexLogin" in addon) ||
    !isCallable(addon.cancelCodexLogin) ||
    !hasProjectMethods(addon)
  ) {
    throw new Error("Invalid core addon");
  }
  try {
    addon.initializeLogging(logs);
  } catch {
    // Local work remains usable when the diagnostic directory is unavailable.
    console.warn("Core logging unavailable");
  }
  const {
    coreVersion,
    diagnoseCodex,
    startCodexLogin,
    codexLoginStatus,
    cancelCodexLogin,
    createProject,
    currentProject,
    openProject,
    closeProject,
  } = addon;
  const version = (): string => {
    const result: unknown = coreVersion();
    if (typeof result !== "string") {
      throw new TypeError("Invalid core version");
    }
    return result;
  };
  return {
    async createProject(folder: string, name: string) {
      return projectCreationResultSchema.parse(
        decode(await createProject(folder, name))
      );
    },
    async openProject(folder: string) {
      return projectCreationResultSchema.parse(
        decode(await openProject(folder))
      );
    },
    closeProject() {
      closeProject();
      return null;
    },
    currentProject() {
      return projectSchema.nullable().parse(decode(currentProject()));
    },
    async startCodexLogin(executable: string | undefined) {
      const result = decode(await startCodexLogin(executable));
      if (
        typeof result !== "object" ||
        result === null ||
        !("status" in result) ||
        !("authUrl" in result) ||
        (result.authUrl !== null && typeof result.authUrl !== "string")
      ) {
        throw new TypeError("Invalid Codex sign-in result");
      }
      return {
        status: codexLoginStatusSchema.parse(result.status),
        authUrl: result.authUrl,
      };
    },
    codexLoginStatus() {
      return codexLoginStatusSchema.parse(decode(codexLoginStatus()));
    },
    cancelCodexLogin() {
      return codexLoginStatusSchema.parse(decode(cancelCodexLogin()));
    },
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
