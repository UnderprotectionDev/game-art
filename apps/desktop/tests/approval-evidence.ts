import { resolve } from "node:path";

import type { Page } from "@playwright/test";

const evidence = process.env.GAC_APPROVAL_EVIDENCE_DIR;

export async function captureApproval(
  page: Page,
  name: string,
  inspector = false
) {
  if (evidence === undefined) {
    return;
  }
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      Array.from(document.images, async (image) => {
        await image.decode().catch(() => null);
      })
    );
  });
  await page.mouse.move(0, 0);
  const options = {
    animations: "disabled",
    caret: "hide",
    scale: "css",
  } as const;
  await page.screenshot({ ...options, path: resolve(evidence, `${name}.png`) });
  if (inspector) {
    await page.locator(".approval-panel:visible").screenshot({
      ...options,
      path: resolve(evidence, `${name}-inspector.png`),
    });
  }
}
