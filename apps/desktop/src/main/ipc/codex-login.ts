import { shell } from "electron";
import type { UtilityProcess } from "electron";

const authOrigin = "https://auth.openai.com";

// Only the trusted utility worker can request this operation. The renderer
// cannot supply a URL via preload or oRPC.
export function installCodexLoginBrowser(worker: UtilityProcess) {
  const openLogin = async (message: unknown) => {
    if (
      typeof message !== "object" ||
      message === null ||
      !("type" in message) ||
      message.type !== "codex:open-login" ||
      !("id" in message) ||
      typeof message.id !== "string" ||
      !("authUrl" in message) ||
      typeof message.authUrl !== "string"
    ) {
      return;
    }
    let opened = false;
    try {
      const url = new URL(message.authUrl);
      if (
        message.authUrl.startsWith(`${authOrigin}/oauth/authorize?`) &&
        message.authUrl.length <= 8192 &&
        url.origin === authOrigin &&
        url.pathname === "/oauth/authorize" &&
        url.username === "" &&
        url.password === "" &&
        url.hash === "" &&
        url.search !== ""
      ) {
        await shell.openExternal(url.href);
        opened = true;
      }
    } catch {
      // Never report a raw URL or OS error containing the login state.
    }
    try {
      if (worker.pid !== undefined) {
        worker.postMessage(
          { type: "codex:login-browser-result", id: message.id, opened },
          []
        );
      }
    } catch {
      // Worker exit is handled by the existing worker recovery flow.
    }
  };
  worker.on("message", (message: unknown) => {
    void openLogin(message);
  });
}
