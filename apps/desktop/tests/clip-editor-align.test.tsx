// @vitest-environment jsdom
import type { ClipAction } from "@gameartcraft/contracts";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { feetView } from "../src/renderer/features/animations/canvas/feet-view";
import { openClip } from "./clip-editor-align-mount";
import { paperClip, paperEdit } from "./clip-editor-fake";

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const press = (name: string | RegExp) => {
  fireEvent.click(button(name));
};
const cell = (id: number) =>
  screen.getByRole("option", { name: new RegExp(`^F${id},`, "u") });
const field = (name: string) =>
  screen.getByRole<HTMLInputElement>("spinbutton", { name });
const type = (name: string, value: string) => {
  fireEvent.change(field(name), { target: { value } });
};

/** The edited Walk in Align mode, with one frame selected. */
async function align(frame: number, ...steps: ClipAction[]) {
  const clip = paperClip();
  clip.prepare(...paperEdit, ...steps);
  await openClip(clip);
  press("Align");
  fireEvent.click(cell(frame));
  return clip;
}

describe("Align mode", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("measures every playing frame against the ground line and says which is hidden", async () => {
    await align(4);

    expect(
      screen.getByText("6 on the line · F4 is 2 px above · F5 hidden")
    ).toBeTruthy();
    expect([cell(1), cell(4)].map((item) => item.textContent)).toStrictEqual([
      expect.stringContaining("0"),
      expect.stringContaining("2 up"),
    ]);
    expect(cell(5).getAttribute("aria-label")).toBe("F5, hidden, not checked");
    expect(screen.getByText(/^Hidden frames keep their pivot/u)).toBeTruthy();
    expect(screen.getByText("none, F4 at edge")).toBeTruthy();
  });

  it("lowers floating feet onto the line", async () => {
    const clip = await align(4);

    press("Lower 2 px");

    await screen.findByText("7 on the line · F5 hidden");
    expect(clip.actions).toStrictEqual([
      { type: "setRootOffset", frame: 4, rootOffset: 0 },
    ]);
    expect(screen.getByText("The feet stand on the ground line.")).toBeTruthy();
    expect(field("F4 pivot y").value).toBe("90");
  });

  it("keeps a frame in the air without moving it, and puts it back", async () => {
    const clip = await align(4);
    const before = clip.document().edit.frames[3]?.position;

    press("Keep in the air");

    await screen.findByText(/F4 is 2 px in the air/u);
    expect(clip.document().edit.frames[3]?.position).toStrictEqual(before);
    expect(cell(4).textContent).toContain("air 2");
    expect(field("F4 root offset").value).toBe("2");
    expect(
      screen.getByText("F4 plays 2 px above the ground on purpose.")
    ).toBeTruthy();

    press("Put on the line");
    await screen.findByText("7 on the line · F5 hidden");
  });

  it("words feet below the line as below and raises them", async () => {
    await align(4, { type: "setPivot", frame: 4, pivot: { x: 48, y: 85 } });

    expect(screen.getByText(/F4 is 3 px below/u)).toBeTruthy();
    expect(cell(4).textContent).toContain("3 down");
    expect(screen.getByText(/feet go below the ground line/u)).toBeTruthy();
    expect(button("Keep below")).toBeTruthy();

    press("Raise 3 px");
    await screen.findByText("7 on the line · F5 hidden");
  });

  it("asks nothing about a hidden frame", async () => {
    await align(5);

    expect(screen.getByText(/^F5 is hidden\./u)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Lower|Keep/u })).toBeNull();
  });

  it("applies a pivot on Enter and on leaving the field", async () => {
    const clip = await align(1);

    type("F1 pivot x", "47");
    fireEvent.keyDown(field("F1 pivot x"), { key: "Enter" });
    await waitFor(() => {
      expect(clip.document().edit.frames[0]?.pivot).toStrictEqual({
        x: 47,
        y: 90,
      });
    });
    type("Ground line", "88");
    fireEvent.blur(field("Ground line"));
    await waitFor(() => {
      expect(clip.document().edit.groundY).toBe(88);
    });
    expect(clip.actions).toHaveLength(2);
  });

  it("steps a value with the arrow keys", async () => {
    const clip = await align(1);

    fireEvent.keyDown(field("F1 root offset"), { key: "ArrowUp" });
    await waitFor(() => {
      expect(clip.document().edit.frames[0]?.feet).toBe(1);
    });
    fireEvent.keyDown(field("F1 root offset"), {
      key: "ArrowUp",
      shiftKey: true,
    });
    await waitFor(() => {
      expect(clip.document().edit.frames[0]?.feet).toBe(11);
    });
  });

  it.each(["", "4.5", "abc", "999"])(
    "never applies %j and names what stays",
    async (text) => {
      const clip = await align(1);

      type("F1 pivot x", text);
      fireEvent.keyDown(field("F1 pivot x"), { key: "Enter" });
      fireEvent.blur(field("F1 pivot x"));

      expect(screen.getByRole("alert").textContent).toContain("Still 48.");
      expect(clip.actions).toStrictEqual([]);

      fireEvent.keyDown(field("F1 pivot x"), { key: "Escape" });
      expect(field("F1 pivot x").value).toBe("48");
      expect(screen.queryByRole("alert")).toBeNull();
    }
  );

  it("copies a pivot to every frame and resets a frame", async () => {
    const clip = await align(4, {
      type: "setPivot",
      frame: 4,
      pivot: { x: 46, y: 90 },
    });

    press("Pivot to all");
    await waitFor(() => {
      expect(
        clip.document().edit.frames.map(({ pivot }) => pivot.x)
      ).toStrictEqual(Array.from({ length: 8 }, () => 46));
    });
    press("Reset F4");
    await waitFor(() => {
      expect(clip.document().edit.frames[3]?.pivot.x).toBe(48);
    });
  });

  it("walks the frames with the arrow keys", async () => {
    await align(4);
    cell(4).focus();

    fireEvent.keyDown(cell(4), { key: "ArrowRight" });

    expect(document.activeElement).toBe(cell(5));
    expect(cell(5).getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(cell(5), { key: "Home" });
    expect(document.activeElement).toBe(cell(1));
  });

  it("starts without neighbours and lays them under on request", async () => {
    await align(4);
    const onion = button("Onion skin");
    expect(onion.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(onion);

    expect(onion.getAttribute("aria-pressed")).toBe("true");
    expect(onion.textContent).toBe("beforeafter");
  });
});

describe("the close-up", () => {
  it.each([-40, -6, -1, 0, 2, 5, 12, 60])(
    "holds the ground line and feet at %i px",
    (feet) => {
      const { above, rows } = feetView({ feet });
      expect(above).toBeGreaterThan(feet);
      expect(rows - above).toBeGreaterThan(-feet);
    }
  );
});
