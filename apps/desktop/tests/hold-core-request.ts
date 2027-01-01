import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

// Hold only the request under test. Other queries and worker events keep running.
export async function holdCoreRequest(
  page: Page,
  path: "/assets/approve" | "/editing/previewPixelGrid"
) {
  const release = await page.evaluateHandle((route) => {
    // oxlint-disable-next-line typescript/unbound-method -- Reflect.apply preserves the port receiver.
    const original = MessagePort.prototype.postMessage;
    const queued: (() => void)[] = [];
    MessagePort.prototype.postMessage = new Proxy(original, {
      apply(target, receiver: MessagePort, args: unknown[]) {
        const [message] = args;
        if (typeof message === "string" && message.includes(`"u":"${route}"`)) {
          queued.push(() => {
            Reflect.apply(target, receiver, args);
          });
          return;
        }
        Reflect.apply(target, receiver, args);
      },
    });
    return () => {
      MessagePort.prototype.postMessage = original;
      for (const send of queued) {
        send();
      }
      return queued.length;
    };
  }, path);
  return async () => {
    try {
      expect(await release.evaluate((run) => run())).toBeGreaterThan(0);
    } finally {
      await release.dispose();
    }
  };
}
