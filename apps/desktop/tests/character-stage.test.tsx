// @vitest-environment jsdom
import type { ClipAsset, contract } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CharacterStage } from "../src/renderer/features/characters/ui/stage/character-stage";
import type { StageSubject } from "../src/renderer/features/characters/ui/stage/character-stage";
import { approvePaperEdit, clipIds, paperClip } from "./clip-editor-fake";
import type { FakeClip } from "./clip-editor-fake";

type Clips = ContractRouterClient<typeof contract>["clips"];
const projectId = "77777777-7777-4777-8777-777777777777";

const walk: StageSubject & { kind: "clip" } = {
  kind: "clip",
  asset: {
    assetId: clipIds.assetId,
    name: "Walk",
    origin: {
      jobId: clipIds.jobId,
      resultId: clipIds.resultId,
      referenceRevisionId: clipIds.referenceRevisionId,
    },
    separate: false,
    active: {
      revisionId: clipIds.revisionId,
      number: 1,
      frames: 8,
      lengthMs: 640,
    },
    edited: false,
    editUnreadable: false,
  } satisfies ClipAsset,
};
const goblin = {
  kind: "image",
  png: "data:image/png;base64,goblin",
  width: 64,
  height: 64,
} as const satisfies StageSubject;

function mount({
  clip = paperClip(),
  open = async () => await Promise.resolve(clip.open()),
  subject = walk,
  label = "Walk",
}: {
  clip?: FakeClip;
  open?: Clips["open"];
  subject?: StageSubject;
  label?: string;
} = {}) {
  const unexpected = vi.fn<() => never>(() => {
    throw new Error("The stage only reads the clip");
  });
  const server: { clips: Clips } = {
    clips: {
      open,
      list: unexpected,
      edit: unexpected,
      approve: unexpected,
      spriteSheet: unexpected,
    },
  };
  const { clips } = createTanstackQueryUtils(server);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CharacterStage
        clips={clips}
        projectId={projectId}
        label={label}
        subject={subject}
        aside={<p>Compass</p>}
      />
    </QueryClientProvider>
  );
  return { unexpected };
}

let frames: FrameRequestCallback[] = [];
let now = 0;
/** Lets the playback clock run for `ms`. */
function run(ms: number) {
  act(() => {
    for (const elapsed of [0, ms]) {
      now += elapsed;
      for (const step of frames.splice(0)) {
        step(now);
      }
    }
  });
}

const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => {
  fireEvent.click(button(name));
};
const speeds = () => screen.getByRole("group", { name: "Frames per second" });
const pickSpeed = (name: string) => {
  fireEvent.click(within(speeds()).getByRole("button", { name }));
};
const pickedSpeed = () =>
  within(speeds())
    .queryAllByRole("button", { pressed: true })
    .map(({ textContent }) => textContent);
const loop = () => screen.getByRole("switch", { name: "Loop" });

/** Waits for the clip and stops it on its first frame. */
async function openPaused(clip?: FakeClip) {
  const mounted = mount({ clip });
  fireEvent.click(await screen.findByRole("button", { name: "Pause" }));
  return mounted;
}

describe("Character stage", () => {
  beforeEach(() => {
    frames = [];
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    vi.stubGlobal("requestAnimationFrame", (step: FrameRequestCallback) =>
      frames.push(step)
    );
    vi.stubGlobal("cancelAnimationFrame", () => {
      frames = [];
    });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("plays the approved Revision with its own durations and without hidden frames", async () => {
    mount({ clip: approvePaperEdit(paperClip()) });
    await screen.findByText("1 / 7");
    // F1 stays for 160 ms, and F5 is hidden.
    run(150);
    expect(screen.getByText("1 / 7")).toBeTruthy();
    run(20);
    expect(screen.getByText("2 / 7")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Walk, frame 2" })).toBeTruthy();
  });

  it("leaves an edit that waits for approval out", async () => {
    const clip = paperClip();
    clip.prepare({ type: "setHidden", frame: 5, hidden: true });
    mount({ clip });
    await expect(screen.findByText("1 / 8")).resolves.toBeTruthy();
  });

  it("steps around both ends and stops there", async () => {
    mount();
    await screen.findByText("1 / 8");
    press("Previous frame");
    expect(screen.getByText("8 / 8")).toBeTruthy();
    expect(button("Play")).toBeTruthy();
    press("Next frame");
    expect(screen.getByText("1 / 8")).toBeTruthy();
  });

  it("starts again at the end only while Loop is on", async () => {
    await openPaused();
    expect(loop().getAttribute("aria-checked")).toBe("true");
    press("Play");
    run(650);
    expect(screen.getByText("1 / 8")).toBeTruthy();
    fireEvent.click(loop());
    run(700);
    expect(screen.getByText("8 / 8")).toBeTruthy();
    press("Play");
    expect(screen.getByText("1 / 8")).toBeTruthy();
  });

  it("starts with Loop off for a clip that plays once", async () => {
    const clip = paperClip();
    clip.prepare({ type: "setPlays", plays: "once" });
    await openPaused(approvePaperEdit(clip));
    expect(loop().getAttribute("aria-checked")).toBe("false");
  });

  it("never changes the clip", async () => {
    const { unexpected } = await openPaused();
    fireEvent.click(loop());
    pickSpeed("12");
    press("Next frame");
    press("Play");
    expect(unexpected).not.toHaveBeenCalled();
  });

  it("previews another speed on the same frame", async () => {
    await openPaused();
    press("Next frame");
    pickSpeed("10");
    expect(pickedSpeed()).toStrictEqual(["10"]);
    expect(screen.getByText("2 / 8")).toBeTruthy();
    press("Play");
    run(90);
    expect(screen.getByText("2 / 8")).toBeTruthy();
    run(20);
    expect(screen.getByText("3 / 8")).toBeTruthy();
  });

  it("returns to the clip's own timing when the speed is picked again", async () => {
    await openPaused();
    pickSpeed("10");
    pickSpeed("10");
    expect(pickedSpeed()).toStrictEqual([]);
    press("Play");
    run(85);
    expect(screen.getByText("2 / 8")).toBeTruthy();
  });

  it("shows the speed a clip was approved with", async () => {
    const clip = paperClip();
    clip.prepare(
      ...[1, 2, 3, 4, 5, 6, 7, 8].map(
        (frame) => ({ type: "setDuration", frame, durationMs: 100 }) as const
      )
    );
    clip.approve({
      projectId,
      target: clip.document().target,
      version: clip.document().version,
      operationId: clipIds.secondRevisionId,
      as: { kind: "revision" },
    });
    await openPaused(clip);
    expect(pickedSpeed()).toStrictEqual(["10"]);
  });

  it("plays and pauses with Space, except on a control", async () => {
    const user = userEvent.setup();
    await openPaused();
    await user.click(document.body);
    await user.keyboard(" ");
    expect(button("Pause")).toBeTruthy();
    await user.keyboard(" ");
    expect(button("Play")).toBeTruthy();
    act(() => {
      loop().focus();
    });
    await user.keyboard(" ");
    expect(loop().getAttribute("aria-checked")).toBe("false");
    expect(button("Play")).toBeTruthy();
  });

  it("waits for Play when motion is reduced", async () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: vi.fn<() => void>(),
      removeEventListener: vi.fn<() => void>(),
    }));
    mount();
    await expect(
      screen.findByRole("button", { name: "Play" })
    ).resolves.toBeTruthy();
  });

  it("offers three backgrounds for a clip and always keeps one", async () => {
    await openPaused();
    const group = screen.getByRole("group", { name: "Background" });
    const pressed = () =>
      within(group).getByRole("button", { pressed: true }).textContent;
    expect(pressed()).toBe("Scene");
    press("Checker");
    expect(pressed()).toBe("Checker");
    press("Checker");
    expect(pressed()).toBe("Checker");
  });

  it("reads an unreadable clip again on Retry", async () => {
    const clip = paperClip();
    const open = vi
      .fn<Clips["open"]>()
      .mockRejectedValueOnce(new ORPCError("CLIP_UNAVAILABLE"))
      .mockResolvedValue(clip.open());
    mount({ open });
    expect(screen.getByRole("status").textContent).toBe("Opening the clip…");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("This clip can't be read.");
    press("Retry");
    await expect(screen.findByText("1 / 8")).resolves.toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows an approved image without a player or a background choice", () => {
    mount({ subject: goblin, label: "Goblin, one approved image" });
    const stage = screen.getByRole("region", { name: "Character stage" });
    fireEvent.load(within(stage).getByAltText("Goblin, one approved image"));
    expect(
      within(stage).getByRole("img", { name: "Goblin, one approved image" })
    ).toBeTruthy();
    expect(within(stage).getByText("1:1")).toBeTruthy();
    expect(within(stage).getByText("Compass")).toBeTruthy();
    expect(within(stage).queryAllByRole("button")).toStrictEqual([]);
  });

  it("says when an image is on its way", () => {
    mount({ subject: { ...goblin, png: undefined } });
    expect(screen.getByRole("status").textContent).toBe("Opening the picture…");
  });

  it("says when an image can't be read", () => {
    mount({ subject: { ...goblin, png: undefined, failed: true } });
    expect(screen.getByRole("alert").textContent).toBe(
      "This picture can’t be read."
    );
  });

  it("says when an image can't be decoded", () => {
    mount({ subject: goblin });
    fireEvent.error(screen.getByAltText("Walk"));
    expect(screen.getByRole("alert").textContent).toBe(
      "This picture can’t be read."
    );
  });
});
