// @vitest-environment jsdom
import type { ClipTarget, contract } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CompareLoops } from "../src/renderer/features/animations/ui/clip-editor/compare-loops";
import {
  candidateClips,
  candidateTarget,
  clipsById,
  compareIds,
  compareTargets,
} from "./clip-editor-loop-fake";

type Clips = ContractRouterClient<typeof contract>["clips"];

function mount(
  targets: readonly ClipTarget[] = compareTargets,
  client: Partial<Clips> = {}
) {
  const clips = candidateClips();
  const answers = clipsById(clips);
  const onEdit = vi.fn<(target: ClipTarget) => void>();
  const onBack = vi.fn<() => void>();
  const server: { clips: Clips } = {
    clips: {
      previewPalette: vi.fn<Clips["previewPalette"]>(),
      applyPalette: vi.fn<Clips["applyPalette"]>(),
      open: async (input) => await Promise.resolve(answers.open(input)),
      list: async () => await Promise.resolve({ clips: [], damaged: 0 }),
      edit: async (input) => await Promise.resolve(answers.edit(input)),
      approve: async () => await Promise.reject(new Error("not used")),
      spriteSheet: async () => await Promise.reject(new Error("not used")),
      ...client,
    },
  };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CompareLoops
        clips={createTanstackQueryUtils(server).clips}
        projectId="77777777-7777-4777-8777-777777777777"
        targets={targets}
        from="Jobs"
        onBack={onBack}
        onEdit={onEdit}
      />
    </QueryClientProvider>
  );
  return { clips, answers, onEdit, onBack };
}

/** Fails when one of the texts is missing. */
function see(...texts: readonly string[]) {
  for (const text of texts) {
    screen.getByText(text);
  }
}
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const press = (name: string | RegExp) => {
  fireEvent.click(button(name));
};
const radio = (name: string) =>
  screen.getByRole("radio", { name: new RegExp(name, "u") });
const outline = (name: string) => button(`Compare loop point, ${name}`);
const locked = (element: HTMLElement) =>
  element.hasAttribute("disabled") ||
  element.getAttribute("aria-disabled") === "true";

async function openCompare(...input: Parameters<typeof mount>) {
  const mounted = mount(...input);
  await screen.findByText("Body moves 6 px");
  return mounted;
}

describe("compare loops", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: vi.fn<() => void>(),
      removeEventListener: vi.fn<() => void>(),
    }));
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("shows every candidate and chooses none of them", async () => {
    await openCompare();
    for (const name of ["C-C210", "C-C211", "C-C212"]) {
      screen.getByRole("group", { name });
      expect(radio(name).getAttribute("aria-checked")).toBe("false");
    }
    see(
      "F8 stays 240 ms",
      "0 px, even timing",
      "No candidate chosen yet",
      "Timeline and Align open once a candidate is your clip."
    );
    expect(locked(button("Edit as clip"))).toBeTruthy();
    expect(locked(button("Timeline"))).toBeTruthy();
    expect(locked(button("Align"))).toBeTruthy();
  });

  it("opens the candidate the user chose, and takes a choice back", async () => {
    const { onEdit } = await openCompare();
    fireEvent.click(radio("C-C211"));
    see("You chose C-C211");
    expect(radio("C-C211").getAttribute("aria-checked")).toBe("true");

    press("Clear choice");
    see("No candidate chosen yet");
    press("Undo choice");
    see("You chose C-C211");
    press("Redo choice");
    see("No candidate chosen yet");
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    see("You chose C-C211");

    press("Edit C-C211 as clip");
    expect(onEdit).toHaveBeenCalledWith(candidateTarget(compareIds.hold));
  });

  it("compares another loop point with the chosen one", async () => {
    await openCompare();
    fireEvent.click(radio("C-C211"));
    fireEvent.click(outline("C-C210"));

    see(
      "Loop point · 2 compared",
      "of 3",
      "The body changes place",
      "The pose waits",
      "Both are marked, for different reasons"
    );
    const table = within(screen.getByRole("table"));
    expect(
      table.getByRole("row", { name: "F8 on screen 80 ms 240 ms" })
    ).toBeTruthy();

    // The chosen one stays; the other one changes.
    fireEvent.click(outline("C-C212"));
    expect(screen.queryByText("The body changes place")).toBeNull();
    see("Only C-C211 is marked");

    fireEvent.click(outline("C-C212"));
    see("Loop point · C-C211");
  });

  it("compares two loop points before anything is chosen", async () => {
    await openCompare();
    fireEvent.click(outline("C-C210"));
    expect(outline("C-C210").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(outline("C-C212"));
    see("Only C-C210 is marked");
    see("No candidate chosen yet");
  });

  it("keeps a note with the clip it is about", async () => {
    const { clips } = await openCompare();
    fireEvent.click(radio("C-C211"));
    fireEvent.click(outline("C-C210"));
    const note = within(
      screen.getByRole("group", { name: "Your note on C-C210" })
    );
    fireEvent.click(note.getByRole("button", { name: "Stutter" }));
    await waitFor(() => {
      expect(clips.jump.actions).toStrictEqual([
        { type: "setLoopNote", note: "stutter" },
      ]);
    });
    expect(clips.hold.actions).toStrictEqual([]);
  });

  it("says when a note wasn't kept", async () => {
    await openCompare(undefined, {
      edit: async () => await Promise.reject(new ORPCError("DISK_FULL")),
    });
    press("Intended");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      "The disk is full. Your note wasn’t changed."
    );
  });

  it("keeps the others when one candidate can't be opened", async () => {
    let broken = true;
    const answers = clipsById(candidateClips());
    await openCompare(undefined, {
      open: async (input) => {
        const { target } = input;
        if (
          broken &&
          target.kind === "candidate" &&
          target.resultId === compareIds.even
        ) {
          throw new ORPCError("CLIP_UNAVAILABLE");
        }
        return await Promise.resolve(answers.open(input));
      },
    });
    await screen.findByText("C-C212 didn’t open");
    expect(locked(radio("C-C212"))).toBeTruthy();
    fireEvent.click(radio("C-C210"));
    see("You chose C-C210");

    broken = false;
    press("Try again");
    await screen.findByText("0 px, even timing");
    see("You chose C-C210");
  });

  it("names the Job only when all candidates share it", async () => {
    await openCompare();
    expect(
      screen.getByRole("navigation", { name: "Clip location" }).textContent
    ).toBe("‹ Jobs › J-A210 › Compare loops");
    cleanup();

    await openCompare([
      candidateTarget(compareIds.jump),
      candidateTarget(compareIds.even, "a3000000-2222-4222-8222-222222222222"),
    ]);
    expect(
      screen.getByRole("navigation", { name: "Clip location" }).textContent
    ).toBe("‹ Jobs › Compare loops");
    see("2 Jobs");
    see("2 candidates");
  });
});
