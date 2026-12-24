import type { ElectronApplication } from "@playwright/test";

export function trackWorkerForks(
  { utilityProcess }: typeof import("electron"),
  { flag, log }: { flag: string; log: string }
) {
  const fs = process.getBuiltinModule("node:fs");
  if (fs === undefined) {
    throw new Error("Missing filesystem module");
  }
  const fork = utilityProcess.fork.bind(utilityProcess);
  utilityProcess.fork = (modulePath, args, options) => {
    if (options?.serviceName !== "GameArtCraft Core") {
      return fork(modulePath, args, options);
    }
    fs.appendFileSync(log, `${Date.now()}\n`);
    return fork(
      fs.existsSync(flag) ? `${flag}.missing.cjs` : modulePath,
      args,
      options
    );
  };
}

export async function crashWorker(desktopApp: ElectronApplication) {
  await desktopApp.evaluate(({ app }) => {
    const worker = app
      .getAppMetrics()
      .find(({ name }) => name === "GameArtCraft Core");
    if (worker === undefined) {
      throw new Error("Core utility process not found");
    }
    process.kill(worker.pid, "SIGKILL");
  });
}
