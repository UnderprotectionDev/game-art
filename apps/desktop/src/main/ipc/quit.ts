import type { QuitImpact, WorkerShutdownResult } from "@gameartcraft/contracts";
import { app, dialog, MessageChannelMain } from "electron";
import type { BrowserWindow } from "electron";

interface Worker {
  quitImpact: () => Promise<QuitImpact>;
  stop: () => Promise<WorkerShutdownResult>;
}

async function rendererDecision(
  window: BrowserWindow,
  url: string,
  impact: QuitImpact
): Promise<boolean | null> {
  if (
    window.isDestroyed() ||
    window.webContents.isCrashed() ||
    window.webContents.getURL() !== url
  ) {
    return null;
  }
  const { port1, port2 } = new MessageChannelMain();
  const { promise, resolve } = Promise.withResolvers<boolean | null>();
  const unavailable = () => {
    resolve(null);
  };
  const timer = setTimeout(unavailable, 2000);
  window.webContents.once("render-process-gone", unavailable);
  window.once("closed", unavailable);
  port1.on("message", ({ data }: { data: unknown }) => {
    if (data === "shown") {
      clearTimeout(timer);
    } else if (typeof data === "boolean") {
      resolve(data);
    }
  });
  port1.once("close", unavailable);
  port1.start();
  try {
    window.webContents.postMessage("app:confirm-quit", impact, [port2]);
    return await promise;
  } catch {
    port2.close();
    return null;
  } finally {
    clearTimeout(timer);
    if (!window.isDestroyed()) {
      window.webContents.removeListener("render-process-gone", unavailable);
    }
    window.removeListener("closed", unavailable);
    port1.close();
  }
}

function fallbackTarget({ projectName, activeJobIds }: QuitImpact) {
  if (activeJobIds === null) {
    return "The current job status could not be verified.";
  }
  const jobs = `${activeJobIds.length} active ${activeJobIds.length === 1 ? "job" : "jobs"}`;
  return projectName === null ? `${jobs}.` : `${jobs} in ${projectName}.`;
}

async function confirmQuit(
  window: BrowserWindow,
  url: string,
  impact: QuitImpact
) {
  const decision = await rendererDecision(window, url, impact);
  if (decision !== null) {
    return decision;
  }
  const options = {
    type: "warning" as const,
    message: "Quit GameArtCraft?",
    detail: `${fallbackTarget(impact)} Quitting discards unsaved editor changes and stops the request that is running. Checked PNGs stay. Candidates that were not sent yet wait until you reopen the project.`,
    buttons: ["Keep working", "Stop jobs and quit"],
    defaultId: 0,
    cancelId: 0,
  };
  const answer = window.isDestroyed()
    ? await dialog.showMessageBox(options)
    : await dialog.showMessageBox(window, options);
  return answer.response === 1;
}

export function installQuitConfirmation(
  window: BrowserWindow,
  url: string,
  worker: Worker
) {
  let phase: "idle" | "checking" | "stopping" | "stopped" = "idle";
  const keepWorking = () => {
    phase = "idle";
    if (!window.isDestroyed() && window.webContents.isCrashed()) {
      window.webContents.reload();
    }
  };
  const request = async () => {
    if (phase !== "idle") {
      return;
    }
    phase = "checking";
    try {
      const impact = await worker.quitImpact();
      if (
        (impact.projectName !== null || impact.activeJobIds?.length !== 0) &&
        !(await confirmQuit(window, url, impact))
      ) {
        keepWorking();
        return;
      }
    } catch (error) {
      keepWorking();
      console.warn("Application quit confirmation unavailable", {
        name: error instanceof Error ? error.name : "Unknown",
      });
      return;
    }

    phase = "stopping";
    try {
      const result = await worker.stop();
      if ("Err" in result) {
        console.error(
          "Core worker shutdown not confirmed; generation jobs will require recovery",
          {
            code: result.Err,
          }
        );
      }
    } finally {
      phase = "stopped";
      app.quit();
    }
  };
  const onQuit = (event: Electron.Event) => {
    if (phase !== "stopped") {
      event.preventDefault();
      void request();
    }
  };
  app.on("before-quit", onQuit);
  window.on("close", onQuit);
  app.on("window-all-closed", () => {
    app.quit();
  });
}
