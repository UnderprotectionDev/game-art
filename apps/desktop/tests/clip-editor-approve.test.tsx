// @vitest-environment jsdom
import type { ApproveClipInput } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { openClip, projectId } from "./clip-editor-align-mount";
import type { Clips } from "./clip-editor-align-mount";
import { clipIds, paperClip, paperEdit } from "./clip-editor-fake";
import type { FakeClip } from "./clip-editor-fake";
import { direction } from "./direction-review-fake";

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const press = (name: string | RegExp) => {
  fireEvent.click(button(name));
};
const review = () => screen.getByRole("region", { name: /^Approve as/u });
const side = (name: string) => screen.getByRole("img", { name });
const nameField = () =>
  screen.getByRole<HTMLInputElement>("textbox", { name: "Asset name" });

const projectStatus = () =>
  screen.getByRole("status", { name: "Project" }).textContent;

/** Paper's Walk with F4 lowered: four changes since R1. */
function loweredClip() {
  const clip = paperClip();
  clip.prepare(...paperEdit, {
    type: "setRootOffset",
    frame: 4,
    rootOffset: 0,
  });
  return clip;
}

const generatedClip = () =>
  paperClip({
    target: {
      kind: "candidate",
      jobId: clipIds.jobId,
      resultId: clipIds.resultId,
    },
    approved: false,
  });

async function openReview(
  clip: FakeClip = loweredClip(),
  client: Partial<Clips> = {}
) {
  await openClip(clip, client);
  press(/^Approve as R/u);
  return clip;
}

/** An approval that fails with `code` until told otherwise. */
function failing(clip: FakeClip, code: string) {
  const asked: ApproveClipInput[] = [];
  let failure: string | undefined = code;
  return {
    asked,
    recover: () => {
      failure = undefined;
    },
    client: {
      approve: async (input: ApproveClipInput) => {
        asked.push(input);
        await Promise.resolve();
        if (failure !== undefined) {
          throw new ORPCError(failure);
        }
        return clip.approve(input);
      },
    },
  };
}

describe("reviewing an approval", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("takes the focus and lists what changed and what the Revision will hold", async () => {
    await openReview();

    expect(document.activeElement?.textContent).toBe("Approve as R2");
    const panel = within(review());
    expect(panel.getByText("4 CHANGES SINCE R1")).toBeTruthy();
    expect(
      panel.getByRole("button", { name: /F4\s*lowered\s*2 px/u })
    ).toBeTruthy();
    for (const fact of [
      "F1 F2 F3 F4 F6 F7 F8",
      "7 frames · 720 ms",
      "48, 90 in all 7",
      "y 90, all feet on it",
    ]) {
      expect(panel.getByText(fact)).toBeTruthy();
    }
  });

  it("shows a picked change on both sides", async () => {
    await openReview();

    press(/F4\s*lowered/u);
    expect(side("R1, F4 · feet 2 px up")).toBeTruthy();
    expect(side("Working edit, F4 · on the line")).toBeTruthy();
    expect(screen.getByText("Both sides show F4")).toBeTruthy();
  });

  it("shows how long a held frame stays, and one side alone", async () => {
    await openReview();

    press(/F6\s*stays longer/u);
    expect(side("R1, F6 · 80 ms")).toBeTruthy();
    expect(side("Working edit, F6 · 160 ms")).toBeTruthy();

    press("Before");
    expect(screen.queryByRole("img", { name: /^Working edit/u })).toBeNull();
  });

  it("goes back to the open mode when it is pressed", async () => {
    await openReview();

    press("Timeline");
    expect(screen.queryByRole("region", { name: /^Approve as/u })).toBeNull();
    expect(screen.getByRole("region", { name: "Clip stage" })).toBeTruthy();
  });

  it("shows a deleted frame only where it exists", async () => {
    const clip = paperClip();
    clip.prepare({ type: "delete", frame: 3 });
    await openReview(clip);

    press(/F3\s*left the clip/u);

    expect(screen.getByText("Only R1 has F3")).toBeTruthy();
    expect(screen.getByText("Not in this version")).toBeTruthy();
  });

  it.each(["Cancel", "Escape"])(
    "closes with %s and gives the focus back",
    async (way) => {
      const clip = await openReview();

      if (way === "Cancel") {
        press("Cancel");
      } else {
        fireEvent.keyDown(document.body, { key: "Escape" });
      }

      await waitFor(() => {
        expect(document.activeElement).toBe(button("Approve as R2…"));
      });
      expect(clip.approvals).toStrictEqual([]);
    }
  );

  it("ignores Escape while another workspace is open", async () => {
    await openReview();
    const editor = screen.getByRole("region", { name: /^Clip editor,/u });
    const workspace = editor.parentElement;
    workspace?.setAttribute("hidden", "");
    fireEvent.keyDown(document.body, { key: "Escape" });
    workspace?.removeAttribute("hidden");
    expect(screen.getByRole("heading", { name: "Approve as R2" })).toBeTruthy();
  });
});

describe("approving", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("sends the reviewed version and shows the saved Revision", async () => {
    const clip = await openReview();
    const { version } = clip.document();

    press("Approve new Revision");

    await screen.findByText("R2 is saved");
    expect(clip.approvals[0]).toMatchObject({
      projectId,
      version,
      as: { kind: "revision" },
    });
    expect(screen.getByText("A-A08A / R2")).toBeTruthy();
    expect(screen.getByText("kept · 640 ms")).toBeTruthy();
    expect(screen.getByText(/^None\. Your next edit starts/u)).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("heading", { level: 1 })
      );
    });
  });

  it("approves an edit that is still only in memory", async () => {
    const clip = paperClip();
    clip.failWrites("DISK_FULL");
    clip.prepare(...paperEdit);
    clip.failWrites();
    await openReview(clip);

    expect(screen.getByText(/isn’t on the disk yet/u)).toBeTruthy();
    press("Approve new Revision");
    await waitFor(() => {
      expect(clip.approvals).toHaveLength(1);
    });
  });

  it("names the clip for its first approval", async () => {
    const clip = await openReview(generatedClip());
    expect(nameField().value).toBe("Walk");

    fireEvent.change(nameField(), { target: { value: "  " } });
    expect(screen.getByRole("alert").textContent).toBe("Enter an Asset name.");
    press("Approve new Asset");
    expect(clip.approvals).toStrictEqual([]);

    fireEvent.change(nameField(), { target: { value: " Warden walk " } });
    press("Approve new Asset");
    await screen.findByText("R1 is saved");
    expect(clip.approvals[0]?.as).toStrictEqual({
      kind: "asset",
      name: "Warden walk",
    });
  });

  it("sends a clip of one direction to its review instead", async () => {
    const clip = generatedClip();
    const onReview = vi.fn<(jobId: string, resultId: string) => void>();
    await openClip(
      clip,
      {
        open: async () => {
          const { document, pictures } = clip.open();
          return await Promise.resolve({
            document: { ...document, direction: direction("nw") },
            pictures,
          });
        },
      },
      onReview
    );

    expect(screen.queryByRole("button", { name: /^Approve as/u })).toBeNull();
    press("Review to approve");
    await waitFor(() => {
      expect(onReview).toHaveBeenCalledWith(clipIds.jobId, clipIds.resultId);
    });
  });

  it("opens a separate Asset and says where the original stays", async () => {
    const original = loweredClip();
    const target = {
      kind: "asset",
      assetId: "b0900000-6666-4666-8666-666666666666",
    } as const;
    const copy = paperClip({ target, name: "Walk 2" });
    const entry = {
      origin: original.document().origin,
      active: {
        revisionId: clipIds.revisionId,
        number: 1,
        frames: 8,
        lengthMs: 640,
      },
      edited: false,
      editUnreadable: false,
      approvedResultIds: [],
    };
    const asked: ApproveClipInput[] = [];
    await openReview(original, {
      open: async (input) =>
        await Promise.resolve(
          input.target.kind === "asset" &&
            input.target.assetId === target.assetId
            ? copy.open()
            : original.open()
        ),
      list: async () =>
        await Promise.resolve({
          clips: [
            {
              ...entry,
              assetId: clipIds.assetId,
              name: "Walk",
              separate: false,
            },
            { ...entry, ...target, name: "Walk 2", separate: true },
          ].map(({ assetId, name, separate, ...rest }) => ({
            assetId,
            name,
            separate,
            origin: rest.origin,
            active: rest.active,
            edited: rest.edited,
            editUnreadable: false,
            approvedResultIds: [],
          })),
          damaged: 0,
        }),
      approve: async (input) => {
        asked.push(input);
        return await Promise.resolve(copy.document());
      },
    });

    press("Approve separate Asset");
    expect(nameField().value).toBe("Walk 2");
    press("Approve separate Asset");

    await screen.findByText("A separate Asset · Walk stays on R1");
    expect(asked[0]?.as).toStrictEqual({ kind: "asset", name: "Walk 2" });
    expect(screen.getByText("A-B090 / R1")).toBeTruthy();
  });
});

describe("a failed approval", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it.each([
    ["DISK_FULL", "The disk is full."],
    ["WRITE_FAILED", "The project folder can’t be written."],
  ])(
    "explains %s, keeps the edit and retries the same operation",
    async (code, reason) => {
      const clip = loweredClip();
      const { asked, recover, client } = failing(clip, code);
      await openReview(clip, client);

      press("Approve new Revision");
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toBe(
        `R2 wasn’t saved${reason} R1 is still active and your working edit is kept.`
      );
      expect(projectStatus()).toBe("Can’t write");
      recover();
      press("Try again");

      await screen.findByText("R2 is saved");
      expect(projectStatus()).toBe("Writable");
      expect(asked).toHaveLength(2);
      expect(asked[1]).toStrictEqual(asked[0]);
    }
  );

  it("copies IDs and the error code, without names or folders", async () => {
    const writeText = vi
      .fn<(text: string) => Promise<void>>()
      .mockResolvedValue();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const clip = loweredClip();
    const { asked, client } = failing(clip, "DISK_FULL");
    await openReview(clip, client);
    press("Approve new Revision");
    await screen.findByRole("alert");

    press("Copy details");

    await screen.findByRole("button", { name: "Details copied" });
    const text = writeText.mock.calls[0]?.[0] ?? "";
    expect(text).toContain("DISK_FULL");
    expect(text).toContain(asked[0]?.operationId);
    expect(text).not.toMatch(/Walk|Warden|\//u);
  });

  it("loads the latest version when the reviewed one is outdated", async () => {
    const clip = loweredClip();
    const { asked, recover, client } = failing(clip, "EDIT_STALE");
    await openReview(clip, client);
    press("Approve new Revision");
    await screen.findByText("The clip changed");

    clip.prepare({ type: "setHidden", frame: 8, hidden: true });
    recover();
    press("Load the latest version");
    await screen.findByText("5 CHANGES SINCE R1");
    press("Approve new Revision");

    await screen.findByText("R2 is saved");
    expect(asked[1]?.version).toBe((asked[0]?.version ?? 0) + 1);
    expect(asked[1]?.operationId).not.toBe(asked[0]?.operationId);
  });

  it("puts a refused name at its field", async () => {
    const clip = generatedClip();
    const { client } = failing(clip, "NAME_INVALID");
    await openReview(clip, client);
    press("Approve new Asset");

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Enter a name with 1 to 80 characters.");
    fireEvent.change(nameField(), { target: { value: "Walk again" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says when there is nothing to approve", async () => {
    const clip = loweredClip();
    const { client } = failing(clip, "NOTHING_TO_APPROVE");
    await openReview(clip, client);
    press("Approve new Revision");

    await expect(screen.findByText("Nothing to approve")).resolves.toBeTruthy();
  });
});
