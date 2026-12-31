// @vitest-environment jsdom
import type { ClipAction } from "@gameartcraft/contracts";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { openClip } from "./clip-editor-align-mount";
import { clipIds, paperClip } from "./clip-editor-fake";

const press = (name: string | RegExp) => {
  fireEvent.click(screen.getByRole("button", { name }));
};

/** An effect whose F4 ends two rows higher than the other frames. */
async function openEffect(...steps: ClipAction[]) {
  const { jobId, resultId } = clipIds;
  const clip = paperClip({ origin: { jobId, resultId } });
  clip.prepare(...steps);
  await openClip(clip);
}

const footWords =
  /\bfeet\b|\bground|on the line|in the air|px (?:above|below|up|down)/iu;

/** Everything a person reads or hears about the clip. */
const words = () =>
  [
    document.body.textContent,
    ...[...document.querySelectorAll("[aria-label], [title]")].flatMap(
      (element) => [
        element.getAttribute("aria-label"),
        element.getAttribute("title"),
      ]
    ),
  ].join(" · ");

describe("an effect in the clip editor", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("plays without a warning about feet", async () => {
    await openEffect();
    expect(words()).not.toMatch(footWords);
    expect(screen.queryByRole("button", { name: /Open in Align/u })).toBeNull();
    expect(document.querySelector(".clip-notice-mark")).toBeNull();
  });

  it("aligns by the pivot and leaves out the line for feet", async () => {
    await openEffect();
    press("Align");
    fireEvent.click(screen.getByRole("option", { name: "F4" }));
    expect(words()).not.toMatch(footWords);
    screen.getByRole("spinbutton", { name: "F4 pivot y" });
    expect(
      screen.queryByRole("spinbutton", { name: "F4 root offset" })
    ).toBeNull();
    screen.getByText("none, F4 and F5 at edge");
  });

  it("is approved by its order, length and pivots", async () => {
    await openEffect({ type: "setDuration", frame: 4, durationMs: 160 });
    press(/^Approve as R/u);
    const review = within(screen.getByRole("region", { name: /^Approve as/u }));
    review.getByText("8 frames · 720 ms");
    review.getByText("48, 90 in all 8");
    expect(words()).not.toMatch(footWords);
  });
});
