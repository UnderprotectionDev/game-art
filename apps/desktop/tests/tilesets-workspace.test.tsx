// @vitest-environment jsdom
import type { CodexDiagnosis, SentTileset } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TilesetsWorkspace } from "../src/renderer/features/tilesets/ui/tilesets-workspace";
import type { TilesetsWorkspaceProps } from "../src/renderer/features/tilesets/ui/tilesets-workspace";
import {
  complete,
  fakeCore,
  project,
  projectId,
  result,
  savedCandidate,
  savedRevision,
  savedTexture,
  savedTileset,
  seamless,
  slots,
  tilesetJob,
  uuid,
  withoutTiles,
} from "./tileset-core";

const diagnosis: CodexDiagnosis = {
  diagnosticId: "11111111-1111-4111-8111-111111111111",
  canSignIn: false,
  capabilityCheckFailed: false,
  status: "chatgptSession",
  executable: "/fixture/codex",
  version: "0.174.0",
  imageGenerationCapability: true,
  imageToolStatus: "verified",
};

function open(
  core: ReturnType<typeof fakeCore>,
  props: Partial<TilesetsWorkspaceProps> = {}
) {
  const queries = new QueryClient();
  const changeSetAside = vi.fn<TilesetsWorkspaceProps["changeSetAside"]>();
  const view = (next: Partial<TilesetsWorkspaceProps> = {}) => (
    <QueryClientProvider client={queries}>
      <TilesetsWorkspace
        orpc={core.orpc}
        project={project}
        active
        diagnosis={diagnosis}
        setAside={new Set(core.state.setAside.map(uuid))}
        changeSetAside={changeSetAside}
        openConnection={vi.fn<() => void>()}
        deliverPicture={vi.fn<(revisionId: string) => void>()}
        renderEditor={({ input, origin: { onBack: handleBack } }) => (
          <section aria-label="Image editor">
            {input.imagePath}
            <button
              type="button"
              onClick={() => {
                handleBack();
              }}
            >
              Back
            </button>
          </section>
        )}
        renderGodot={({
          name,
          revision,
          pixelArt,
          onBack: handleBack,
          onLeave: handleLeave,
        }) => (
          <section aria-label="Godot delivery">
            {name} R{revision.number} {pixelArt ? "pixel art" : "HD"}
            <button
              type="button"
              onClick={() => {
                handleBack();
              }}
            >
              Back to the tileset
            </button>
            <button
              type="button"
              onClick={() => {
                handleLeave();
              }}
            >
              All tilesets
            </button>
          </section>
        )}
        {...props}
        {...next}
      />
    </QueryClientProvider>
  );
  const { rerender } = render(view());
  return {
    changeSetAside,
    refresh: async () => {
      await queries.invalidateQueries();
    },
    show: (next: Partial<TilesetsWorkspaceProps>) => {
      rerender(view(next));
    },
  };
}

const button = async (name: string | RegExp) =>
  await screen.findByRole("button", { name });
const expectAlert = async (text: RegExp | string) => {
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toMatch(text);
};
const openMoss = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await button(/^Moss/u));
};
const oneSet = (head = "c401", fields = {}) => ({
  jobs: [tilesetJob("10b1", [slots.done(1, "c401")])],
  tilesets: [
    savedTileset("10b1", { candidates: [savedCandidate(1, head, fields)] }),
  ],
});

/** Moss as an earlier delivery left it in the Godot project. */
const sentMoss = (number: number): SentTileset => ({
  assetId: savedRevision(number, "4e01").revision.assetId,
  deliveryId: uuid("de1"),
  revision: {
    revisionId: savedRevision(number, "4e01").revision.revisionId,
    number,
  },
  resPath: "res://gameartcraft/moss.tres",
  deliveredAt: "2026-12-28T10:00:00Z",
});

describe("tilesets tab", () => {
  afterEach(cleanup);

  it("sends the draft and opens its progress", async () => {
    const user = userEvent.setup();
    const core = fakeCore({});
    const started = tilesetJob("10b1", [slots.running(1)]);
    core.calls.start.mockImplementation(async () => {
      core.state.jobs = [started];
      return await Promise.resolve(started);
    });
    open(core);
    await user.type(
      await screen.findByRole("textbox", { name: "Surface" }),
      "moss, roots"
    );
    await user.type(screen.getByRole("textbox", { name: "Inside" }), "Soil");
    await expect(button(/^Moss.*Draft$/u)).resolves.toBeTruthy();
    await user.click(screen.getByRole("button", { name: "1" }));
    await user.click(await button("Generate 1 tileset"));
    await expect(
      screen.findByRole("heading", { name: "Making Moss" })
    ).resolves.toBeTruthy();
    expect(core.calls.start.mock.calls[0]?.[0]).toMatchObject({
      projectId,
      prompt: "Surface: moss, roots\nInside: Soil",
      tileset: { name: "Moss" },
    });
    await user.click(await button("New tileset"));
    expect(screen.getByRole("textbox", { name: "Surface" })).toHaveProperty(
      "value",
      ""
    );
  });

  it("keeps the request ID when an unconfirmed send is tried again", async () => {
    const user = userEvent.setup();
    const core = fakeCore({});
    core.calls.start.mockRejectedValue(new Error("lost"));
    open(core);
    await user.type(
      await screen.findByRole("textbox", { name: "Surface" }),
      "Moss"
    );
    await user.type(screen.getByRole("textbox", { name: "Inside" }), "Soil");
    await user.click(await button("Generate 4 tilesets"));
    await expectAlert(/could not be confirmed/u);
    await user.click(await button("Generate 4 tilesets"));
    await waitFor(() => {
      expect(core.calls.start).toHaveBeenCalledTimes(2);
    });
    const [first, second] = core.calls.start.mock.calls;
    expect(second?.[0].requestId).toBe(first?.[0].requestId);
  });

  it("keeps the draft while another tileset is open", async () => {
    const user = userEvent.setup();
    open(fakeCore(oneSet()));
    await user.type(
      await screen.findByRole("textbox", { name: "Surface" }),
      "Snow"
    );
    await openMoss(user);
    await expect(
      screen.findByRole("heading", { name: "Review C-C401" })
    ).resolves.toBeTruthy();
    await user.click(await button(/^Snow/u));
    expect(screen.getByRole("textbox", { name: "Surface" })).toHaveProperty(
      "value",
      "Snow"
    );
  });

  it("turns Generate off with the reason and reads nothing while hidden", async () => {
    const core = fakeCore(oneSet());
    core.calls.usage.mockResolvedValue({ state: "blocked", resetsAt: null });
    const { show } = open(core, { active: false });
    await Promise.resolve();
    expect(core.calls.list).not.toHaveBeenCalled();
    show({ active: true });
    await expect(
      screen.findByText(/Requests are paused by the usage limit/u)
    ).resolves.toBeTruthy();
    expect(
      screen.getByRole("region", { name: "Generation usage limit" })
    ).toBeTruthy();
    show({ active: false });
    expect(
      screen.queryByRole("region", { name: "Generation usage limit" })
    ).toBeNull();
  });

  it("fills every tile this device can and shows the new result", async () => {
    const user = userEvent.setup();
    const core = fakeCore({
      ...oneSet(),
      looks: {
        c401: withoutTiles(
          { tile: 14, sources: [16, 16, 1, 1] },
          { tile: 15, sources: [12, 12, 2, 2] }
        ),
        c405: {
          ...complete,
          filled: [
            { tile: 14, sources: [16, 16, 1, 1] },
            { tile: 15, sources: [12, 12, 2, 2] },
          ],
        },
      },
    });
    core.calls.derive.mockImplementation(async () => {
      core.state.tilesets = oneSet("c405", {
        madeBy: "fill",
        inputResultId: uuid("c401"),
      }).tilesets;
      return await Promise.resolve(result("c405"));
    });
    const { changeSetAside } = open(core);
    await openMoss(user);
    await expect(
      screen.findByRole("heading", { name: "Tile 14 is missing" })
    ).resolves.toBeTruthy();
    await user.click(await button("Fill 2 tiles"));
    await expect(
      screen.findByRole("heading", { name: "Review C-C405" })
    ).resolves.toBeTruthy();
    expect(core.calls.derive.mock.calls[0]?.[0]).toMatchObject({
      input: {
        resultId: uuid("c401"),
        expectedSha256: "b".repeat(64),
        step: { type: "fill", tiles: [14, 15] },
      },
    });
    await user.click(await button("Undo fill"));
    expect(changeSetAside).toHaveBeenCalledWith([uuid("c405")], true);
  });

  it("draws a candidate again when no tile can fill it", async () => {
    const user = userEvent.setup();
    const core = fakeCore({
      ...oneSet(),
      looks: { c401: withoutTiles({ tile: 10, sources: null }) },
    });
    const again = tilesetJob("10b2", [slots.running(1)], {
      replaces: { tilesetId: uuid("10b1"), slotId: uuid("511") },
    });
    core.calls.start.mockImplementation(async () => {
      core.state.jobs = [again, ...core.state.jobs];
      return await Promise.resolve(again);
    });
    open(core);
    await openMoss(user);
    await user.click(await button("Make this candidate again"));
    await expect(screen.findByText("Being drawn now")).resolves.toBeTruthy();
    expect(core.calls.start.mock.calls[0]?.[0]).toMatchObject({
      candidateCount: 1,
      tileset: {
        replaces: { tilesetId: uuid("10b1"), slotId: uuid("511") },
      },
    });
    // It is the same tileset, not a new one in the list.
    expect(screen.getAllByRole("button", { name: /^Moss/u })).toHaveLength(1);
  });

  it("offers a new request for a sheet that can't be cut", async () => {
    const user = userEvent.setup();
    const core = fakeCore({
      ...oneSet(),
      looks: { c401: "SHEET_UNREADABLE" },
    });
    open(core);
    await openMoss(user);
    await expect(button("Make this candidate again")).resolves.toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain(
      "Can't be cut into tiles"
    );
  });

  it("reads a candidate again after a failure", async () => {
    const user = userEvent.setup();
    const core = fakeCore({
      ...oneSet(),
      looks: { c401: "ARTIFACT_UNAVAILABLE" },
    });
    open(core);
    await openMoss(user);
    await expectAlert("This tileset can't be read. Check the project files.");
    core.state.looks = {};
    await user.click(await button("Try again"));
    await expect(button("Approve C-C401")).resolves.toBeTruthy();
  });

  it("asks for a name on the first approval and shows the approved set", async () => {
    const user = userEvent.setup();
    const core = fakeCore(oneSet());
    core.calls.approve.mockImplementation(async () => {
      core.state.tilesets = [
        savedTileset("10b1", {
          name: "Deep moss",
          revisions: [{ ...savedRevision(1, "4e01"), name: "Deep moss" }],
        }),
      ];
      return await Promise.resolve({
        assetId: uuid("a55e"),
        revisionId: uuid("4e1"),
        candidateResultId: uuid("c401"),
        revision: result("4e01"),
      });
    });
    open(core);
    await openMoss(user);
    await user.click(await button("Approve C-C401"));
    const name = await screen.findByRole("textbox", { name: "Asset name" });
    expect(name).toHaveProperty("value", "Moss");
    await user.clear(name);
    await user.type(name, "Deep moss");
    await user.click(await button("Approve new Asset"));
    await expect(
      screen.findByRole("heading", { name: "Approved set" })
    ).resolves.toBeTruthy();
    expect(screen.getByText("R1 · from C-C401")).toBeTruthy();
    expect(screen.getByText(/assets\/4e01\.png/u)).toBeTruthy();
    expect(core.calls.approve.mock.calls[0]?.[0].input).toStrictEqual({
      projectId,
      resultId: uuid("c401"),
      expectedSha256: "b".repeat(64),
      name: "Deep moss",
      acceptFaults: false,
    });
  });

  it("sends an approved set and comes back to it", async () => {
    const user = userEvent.setup();
    const saved = savedTileset("10b1", {
      revisions: [savedRevision(1, "4e01")],
    });
    const core = fakeCore({ tilesets: [saved] });
    open(core);
    await openMoss(user);
    await expect(screen.findByText("Not sent yet")).resolves.toBeTruthy();
    await user.click(await button("Deliver to Godot…"));
    expect(
      screen.getByRole("region", { name: "Godot delivery" }).textContent
    ).toContain("Moss R1 pixel art");
    core.calls.sentTilesets.mockResolvedValue([sentMoss(1)]);
    await user.click(await button("Back to the tileset"));
    await expect(
      screen.findByText("res://gameartcraft/moss.tres · R1")
    ).resolves.toBeTruthy();
    await user.click(await button("Deliver to Godot…"));
    await user.click(await button("All tilesets"));
    await expect(
      screen.findByRole("heading", { name: "What will you build?" })
    ).resolves.toBeTruthy();
  });

  it.each([
    [
      "an older set",
      [sentMoss(1)],
      "res://gameartcraft/moss.tres · older set, R1",
    ],
    ["nothing when the core can't tell", undefined, "Can’t be read now"],
  ])("says that Godot has %s", async (_what, sent, line) => {
    const user = userEvent.setup();
    const core = fakeCore({
      tilesets: [
        savedTileset("10b1", { revisions: [savedRevision(2, "4e01")] }),
      ],
    });
    if (sent === undefined) {
      core.calls.sentTilesets.mockRejectedValue(
        new ORPCError("GODOT_TARGET_UNREADABLE")
      );
    } else {
      core.calls.sentTilesets.mockResolvedValue(sent);
    }
    open(core);
    await openMoss(user);
    await expect(screen.findByText(line)).resolves.toBeTruthy();
  });

  it("starts a terrain from a single approved texture", async () => {
    const user = userEvent.setup();
    open(
      fakeCore({
        tilesets: [savedTexture("10b1", "4e01", "Moss")],
        looks: { "4e01": seamless },
      })
    );
    await openMoss(user);
    expect(
      screen.getByText("As a picture that repeats, or as part of a terrain")
    ).toBeTruthy();
    await user.click(await button("Build a terrain…"));
    await expect(
      screen.findByRole("heading", {
        name: "A terrain joins two approved textures",
      })
    ).resolves.toBeTruthy();
  });

  it.each(["everySide", "sideways"] as const)(
    "delivers an approved %s texture to Godot as one picture",
    async (repeats) => {
      const user = userEvent.setup();
      const deliverPicture = vi.fn<TilesetsWorkspaceProps["deliverPicture"]>();
      const saved = savedTexture("10b1", "4e01", "Moss", { repeats });
      open(fakeCore({ tilesets: [saved], looks: { "4e01": seamless } }), {
        deliverPicture,
      });
      await openMoss(user);
      await user.click(await button("Deliver to Godot…"));
      expect(deliverPicture).toHaveBeenCalledExactlyOnceWith(
        saved.activeRevisionId
      );
      expect(
        screen.queryByRole("button", { name: "Build a terrain…" }) === null
      ).toBe(repeats === "sideways");
    }
  );

  it("keeps the other candidates within reach of the approved set", async () => {
    const user = userEvent.setup();
    const approved = savedTileset("10b1", {
      revisions: [savedRevision(1, "4e01")],
      otherCandidates: [savedCandidate(2, "c402")],
    });
    const core = fakeCore({
      jobs: [
        tilesetJob("10b1", [slots.done(1, "c401"), slots.done(2, "c402")]),
      ],
      tilesets: [approved],
    });
    const { refresh } = open(core);
    // An approved set asks for nothing more.
    await expect(button(/^Moss.*Approved$/u)).resolves.toBeTruthy();
    await openMoss(user);
    await user.click(await button("Review S2"));
    await user.click(await button("Approve C-C402"));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("textbox")).toHaveProperty(
      "value",
      "Moss 2"
    );
    expect(dialog.textContent).not.toContain("swapped");
    // Approved, it is a tileset of its own, and that one is shown.
    core.state.tilesets = [
      { ...approved, otherCandidates: undefined },
      savedTileset("512", {
        name: "Moss 2",
        revisions: [{ ...savedRevision(1, "4e02"), name: "Moss 2" }],
      }),
    ];
    await user.click(within(dialog).getByRole("button", { name: /^Approve/u }));
    await refresh();
    await expect(
      screen.findByRole("heading", { name: "Moss 2" })
    ).resolves.toBeTruthy();
  });

  it("keeps the name dialog open and says why approving failed", async () => {
    const user = userEvent.setup();
    const core = fakeCore(oneSet());
    core.calls.approve.mockRejectedValue(new ORPCError("STALE_PREVIEW"));
    open(core);
    await openMoss(user);
    await user.click(await button("Approve C-C401"));
    await user.click(await button("Approve new Asset"));
    await expectAlert("The preview changed. Review it again.");
    expect(core.calls.approve).toHaveBeenCalledOnce();
  });

  it("accepts faults and keeps the name when a Revision is replaced", async () => {
    const user = userEvent.setup();
    const revision = savedRevision(1, "4e01");
    const core = fakeCore({
      ...oneSet(),
      tilesets: [
        savedTileset("10b1", {
          revisions: [revision],
          candidates: [
            savedCandidate(1, "c406", {
              madeBy: "thinPieces",
              inputResultId: uuid("4e01"),
              correctionParent: revision.revision,
            }),
          ],
        }),
      ],
      looks: {
        c406: {
          ...complete,
          set: 47,
          check: {
            missing: [],
            blockedSides: [],
            joins: {
              total: 300,
              breaks: [
                {
                  join: { direction: "stacked", first: 9, second: 14 },
                  pixels: 3,
                },
              ],
            },
          },
        },
      },
    });
    const { changeSetAside } = open(core);
    await openMoss(user);
    await expect(
      screen.findByText(
        "Replaces R1 as R2. Saves all 47 tiles as one set, with the 1 join that breaks."
      )
    ).resolves.toBeTruthy();
    await user.click(await button("Remove thin pieces"));
    expect(changeSetAside).toHaveBeenCalledWith([uuid("c406")], true);
    await user.click(await button("Approve C-C406 as it is"));
    await waitFor(() => {
      expect(core.calls.approve.mock.calls[0]?.[0].input).toStrictEqual({
        projectId,
        resultId: uuid("c406"),
        expectedSha256: "b".repeat(64),
        acceptFaults: true,
      });
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("makes thin pieces from the approved set", async () => {
    const user = userEvent.setup();
    const core = fakeCore({
      tilesets: [
        savedTileset("10b1", { revisions: [savedRevision(1, "4e01")] }),
      ],
    });
    core.calls.derive.mockRejectedValue(new ORPCError("WRITE_FAILED"));
    open(core);
    await openMoss(user);
    await user.click(await button("Add thin pieces"));
    await expectAlert("Could not save the tileset.");
    expect(core.calls.derive.mock.calls[0]?.[0]).toMatchObject({
      input: { resultId: uuid("4e01"), step: { type: "thinPieces" } },
    });
  });

  it("prepares an AI answer before the Editor opens on it", async () => {
    const user = userEvent.setup();
    const core = fakeCore(oneSet());
    core.calls.derive.mockImplementation(async () => {
      core.state.tilesets = oneSet("c4aa", {
        madeBy: "editor",
        inputResultId: uuid("9999"),
      }).tilesets;
      return await Promise.resolve(result("9999"));
    });
    open(core);
    await openMoss(user);
    await user.click(await button("Open in Editor"));
    const editor = await screen.findByRole("region", { name: "Image editor" });
    expect(editor.textContent).toContain("assets/9999.png");
    await user.click(await button("Back"));
    await expect(
      screen.findByRole("heading", { name: "Review C-C4AA" })
    ).resolves.toBeTruthy();
    expect(core.calls.derive.mock.calls[0]?.[0].input.step).toStrictEqual({
      type: "prepare",
    });
  });

  it("retries a failed slot and stops what is still open", async () => {
    const user = userEvent.setup();
    const job = tilesetJob("10b1", [slots.failed(1), slots.running(2)]);
    const core = fakeCore({ jobs: [job] });
    core.calls.retry.mockResolvedValue(job);
    core.calls.cancel.mockResolvedValue(job);
    open(core);
    await openMoss(user);
    await expect(
      screen.findByText("Codex took too long to answer.")
    ).resolves.toBeTruthy();
    await user.click(await button("Try S1 again"));
    expect(core.calls.retry.mock.calls[0]?.[0]).toMatchObject({
      jobId: uuid("10b1"),
      slotId: uuid("511"),
    });
    await user.click(await button("Stop S2"));
    expect(core.calls.cancel.mock.calls[0]?.[0]).toStrictEqual({
      projectId,
      jobId: uuid("10b1"),
    });
  });

  it("asks again for a slot that stopped before anything was sent", async () => {
    const user = userEvent.setup();
    const core = fakeCore({
      jobs: [tilesetJob("10b1", [slots.done(1, "c401"), slots.stopped(2)])],
      tilesets: [
        savedTileset("10b1", { candidates: [savedCandidate(1, "c401")] }),
      ],
    });
    core.calls.start.mockRejectedValue(new Error("lost"));
    open(core, {
      request: { tilesetId: uuid("10b1"), screen: "progress" },
    });
    await user.click(await button("Try S2 again"));
    expect(core.calls.start.mock.calls[0]?.[0]).toMatchObject({
      candidateCount: 1,
      settings: { artType: "pixelArt", targetSize: { width: 64, height: 64 } },
      tileset: {
        replaces: { tilesetId: uuid("10b1"), slotId: uuid("512") },
      },
    });
    expect(core.calls.retry).not.toHaveBeenCalled();
  });

  it("shows the Revision the core calls active", async () => {
    const user = userEvent.setup();
    const first = savedRevision(1, "4e01");
    const saved = savedTileset("10b1", {
      revisions: [first, savedRevision(2, "4e02")],
      activeRevisionId: first.revision.revisionId,
    });
    // A late answer to the first request is not a change to the approved set.
    open(
      fakeCore({
        jobs: [
          tilesetJob("10b1", [slots.done(1, "c401"), slots.done(2, "c402")]),
        ],
        tilesets: [saved],
      })
    );
    await openMoss(user);
    await expect(screen.findByText("R1 · from C-C401")).resolves.toBeTruthy();
  });

  it("names an approved set after the candidate the user saw", async () => {
    const user = userEvent.setup();
    const revision = {
      ...savedRevision(1, "4e01"),
      candidateResultId: uuid("c4aa"),
      candidatePreparedFrom: uuid("c401"),
    };
    open(
      fakeCore({
        jobs: [tilesetJob("10b1", [slots.done(1, "c401")])],
        tilesets: [
          savedTileset("10b1", {
            revisions: [revision],
            activeRevisionId: revision.revision.revisionId,
          }),
        ],
      })
    );
    await openMoss(user);
    await expect(screen.findByText("R1 · from C-C401")).resolves.toBeTruthy();
  });

  it("says in the list that an approved set still breaks", async () => {
    open(
      fakeCore({
        tilesets: [
          savedTileset("10b1", { revisions: [savedRevision(1, "4e01")] }),
        ],
        coverFaults: { "4e01": 1 },
      })
    );
    await expect(button(/^Moss.*1 tile breaks$/u)).resolves.toBeTruthy();
  });

  it("opens the candidate another surface asks for", async () => {
    const core = fakeCore({
      jobs: [
        tilesetJob("10b1", [slots.done(1, "c401"), slots.done(2, "c402")]),
      ],
      tilesets: [
        savedTileset("10b1", {
          candidates: [savedCandidate(1, "c401"), savedCandidate(2, "c402")],
        }),
      ],
    });
    open(core, {
      request: {
        tilesetId: uuid("10b1"),
        slotId: uuid("512"),
        screen: "review",
      },
    });
    await expect(
      screen.findByRole("heading", { name: "Review C-C402" })
    ).resolves.toBeTruthy();
  });

  it("falls back to the form when the open tileset is gone", async () => {
    const user = userEvent.setup();
    const core = fakeCore(oneSet());
    const { refresh, show } = open(core);
    await openMoss(user);
    await button("Approve C-C401");
    core.state.tilesets = [];
    show({ setAside: new Set([uuid("c401")]) });
    await refresh();
    await expect(
      screen.findByRole("textbox", { name: "Surface" })
    ).resolves.toBeTruthy();
    expect(
      within(screen.getByRole("navigation", { name: "Tilesets" })).getByText(
        /No tilesets yet/u
      )
    ).toBeTruthy();
  });

  it("offers a retry when the list can't be read", async () => {
    const user = userEvent.setup();
    const core = fakeCore(oneSet());
    core.calls.list.mockRejectedValue(new Error("closed"));
    open(core);
    await expect(
      screen.findByText(/Your tilesets could not be read/u)
    ).resolves.toBeTruthy();
    core.calls.list.mockResolvedValue(core.state.tilesets);
    await user.click(await button("Try again"));
    await expect(button(/^Moss/u)).resolves.toBeTruthy();
  });
});
