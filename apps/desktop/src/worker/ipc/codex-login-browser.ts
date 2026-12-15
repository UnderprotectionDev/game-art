import { randomUUID } from "node:crypto";

// Main owns OS shell operations. The URL never traverses the renderer port.
export async function openCodexLoginBrowser(authUrl: string): Promise<boolean> {
  const id = randomUUID();
  const { promise, resolve } = Promise.withResolvers<boolean>();
  const listener = (event: Electron.MessageEvent) => {
    const message: unknown = event.data;
    if (
      typeof message === "object" &&
      message !== null &&
      "type" in message &&
      message.type === "codex:login-browser-result" &&
      "id" in message &&
      message.id === id &&
      "opened" in message
    ) {
      resolve(message.opened === true);
    }
  };
  const timer = setTimeout(() => {
    resolve(false);
  }, 10_000);
  process.parentPort.on("message", listener);
  try {
    const sendToMain = process.parentPort.postMessage.bind(process.parentPort);
    sendToMain({ type: "codex:open-login", id, authUrl });
    return await promise;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    process.parentPort.removeListener("message", listener);
  }
}
