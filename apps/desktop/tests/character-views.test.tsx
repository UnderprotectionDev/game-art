// @vitest-environment jsdom
import type { Facing, Project } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ViewApprovalGate } from "../src/renderer/features/characters/ui/views/view-approval-gate";
import type { ViewLaunch } from "../src/renderer/features/characters/ui/views/view-launch";
import { ViewsEntry } from "../src/renderer/features/characters/ui/views/views-entry";
import { ViewsHost } from "../src/renderer/features/characters/ui/views/views-host";
import { ViewsSection } from "../src/renderer/features/characters/ui/views/views-section";
import type { CoreQueryUtils } from "../src/renderer/ipc/client";
import {
  approved,
  character,
  inReview,
  jobIdOf,
  knightId,
  plan,
  projectId,
  rejected,
  resultIdOf,
  viewJob,
  viewsCore,
} from "./character-views-fake";

const straight: readonly Facing[] = ["n", "e", "s", "w"];
const all: readonly Facing[] = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];

function mount(fake: ReturnType<typeof viewsCore>) {
  const onMake = vi.fn<(launch: ViewLaunch) => void>();
  const onOpenReview = vi.fn<(jobId: string) => void>();
  const onSetAside = vi.fn<(resultId: string) => void>();
  const queries = new QueryClient();
  render(
    <QueryClientProvider client={queries}>
      <ViewsSection
        core={fake.core}
        projectId={projectId}
        assetId={knightId}
        onMake={onMake}
        onOpenReview={onOpenReview}
        onSetAside={onSetAside}
      />
    </QueryClientProvider>
  );
  return { onMake, onOpenReview, onSetAside, queries, user: userEvent.setup() };
}

async function open(...answer: Parameters<typeof viewsCore>) {
  const fake = viewsCore(...answer);
  const mounted = mount(fake);
  await screen.findByRole("heading", { name: "Views" });
  return { ...fake, ...mounted };
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const tile = (name: string | RegExp) =>
  within(screen.getByRole("group", { name: "Directions" })).getByRole(
    "button",
    { name }
  );
const tileNames = () =>
  within(screen.getByRole("group", { name: "Directions" }))
    .getAllByRole("button")
    .map((element) => element.getAttribute("aria-label"));
const inspector = () =>
  within(screen.getByRole("complementary", { name: "View details" }));

const recordOf = (generation: unknown, local: unknown) => ({
  generation,
  steps: [{ local }],
});

describe("character views", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  describe("before the first view", () => {
    it("asks for the camera and equipment, then opens Generate with four", async () => {
      const { user, onMake } = await open(character([]));
      expect(tileNames()).toStrictEqual([
        "North, not made yet",
        "West, not made yet",
        "East, not made yet",
        "South, not made yet",
      ]);
      expect(screen.getByText("0 of 4 approved")).toBeTruthy();
      await user.click(button("Side"));
      await user.click(button("Add item"));
      expect(button("Make 4 views in Generate")).toHaveProperty(
        "disabled",
        true
      );
      expect(screen.getByText("Name every item or remove it.")).toBeTruthy();
      await user.type(
        screen.getByRole("textbox", { name: "Item 1 name" }),
        "shield "
      );
      await user.click(
        within(
          screen.getByRole("group", { name: "Where shield is held" })
        ).getByRole("button", { name: "Arm" })
      );
      await user.click(
        within(screen.getByRole("group", { name: "Side of shield" })).getByRole(
          "button",
          { name: "Left" }
        )
      );
      await user.click(button("Make 4 views in Generate"));
      expect(onMake).toHaveBeenCalledExactlyOnceWith({
        characterAssetId: knightId,
        facings: ["n", "e", "s", "w"],
        plan: {
          camera: "side",
          equipment: [{ item: "shield", held: "arm", side: "left" }],
        },
      });
    });

    it("takes at most four items and removes one", async () => {
      const { user } = await open(character([]));
      for (const _ of [1, 2, 3, 4]) {
        // oxlint-disable-next-line no-await-in-loop -- Each press adds one row.
        await user.click(button("Add item"));
      }
      expect(screen.queryByRole("button", { name: "Add item" })).toBeNull();
      await user.click(button("Remove item 2"));
      expect(screen.getAllByRole("textbox")).toHaveLength(3);
      expect(button("Add item")).toBeTruthy();
    });

    it("makes eight when eight are asked for", async () => {
      const { user, onMake } = await open(character([]));
      await user.click(button("8 directions"));
      expect(tileNames()).toHaveLength(8);
      await user.click(button("Make 8 views in Generate"));
      expect(onMake.mock.lastCall?.[0].facings).toHaveLength(8);
    });
  });

  describe("four directions", () => {
    const three = [approved("n"), approved("e"), approved("s")];

    it("shows the approved south view and what all views share", async () => {
      await open(character([...three, inReview("w")]));
      expect(
        screen.getByText("Low top-down camera, 64 × 64, Ember 16")
      ).toBeTruthy();
      expect(screen.getByText("3 of 4 approved")).toBeTruthy();
      expect(tile("South, approved").getAttribute("aria-pressed")).toBe("true");
      expect(
        inspector().getByRole("heading", { name: "South view" })
      ).toBeTruthy();
      expect(inspector().getByText("Sword hand")).toBeTruthy();
    });

    it("offers the four diagonals", async () => {
      const { user, onMake } = await open(character([...three, inReview("w")]));
      expect(
        screen.getByText("Your approved views stay as they are.")
      ).toBeTruthy();
      await user.click(button("Make the 4 diagonals in Generate"));
      expect(onMake).toHaveBeenCalledExactlyOnceWith({
        characterAssetId: knightId,
        facings: ["nw", "ne", "sw", "se"],
        plan,
      });
    });

    it("opens the review of the view that waits in Jobs", async () => {
      const { user, onOpenReview } = await open(
        character([...three, inReview("w")]),
        [viewJob("w", "drawn", jobIdOf("w"))]
      );
      expect(screen.getByText("West is waiting in Jobs.")).toBeTruthy();
      await user.click(button("Open Review"));
      await user.click(tile("West, in review"));
      await user.click(button("Review west in Jobs"));
      expect(onOpenReview.mock.calls).toStrictEqual([
        [jobIdOf("w")],
        [jobIdOf("w")],
      ]);
    });

    it("keeps the camera and equipment once a view is approved", async () => {
      await open(character([approved("n")]));
      expect(inspector().getByText("Low top-down")).toBeTruthy();
      expect(screen.queryByRole("group", { name: "Camera angle" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Add item" })).toBeNull();
    });

    it("lets them change again when every view was rejected", async () => {
      const { user, onMake } = await open(character([rejected("s")]));
      await user.click(button("High top-down"));
      await user.click(button("Remove shield"));
      await user.click(button("Redo south in Generate"));
      expect(onMake.mock.lastCall?.[0]).toMatchObject({
        facings: ["s"],
        plan: {
          camera: "highTopDown",
          equipment: [{ item: "sword", held: "hand", side: "right" }],
        },
      });
    });

    it("makes only the missing directions", async () => {
      const { user, onMake } = await open(
        character([approved("n"), approved("s")])
      );
      await user.click(button("Make 2 missing views in Generate"));
      expect(onMake.mock.lastCall?.[0].facings).toStrictEqual(["e", "w"]);
    });
  });

  describe("eight directions", () => {
    const seven = all.filter((facing) => facing !== "nw").map(approved);

    it("says why a view was rejected, beside its neighbour", async () => {
      await open(character([...seven, rejected("nw")]));
      expect(screen.getByText("7 of 8 approved")).toBeTruthy();
      expect(screen.getByText("1 to redo")).toBeTruthy();
      expect(
        inspector().getByRole("heading", { name: "North-west view" })
      ).toBeTruthy();
      const compared = within(
        inspector().getByRole("list", { name: "Compare" })
      );
      expect(
        compared.getAllByRole("listitem").map(({ textContent }) => textContent)
      ).toStrictEqual(["NW viewRejected", "N viewApproved"]);
      expect(inspector().getByText("Sword in wrong hand")).toBeTruthy();
    });

    it("redoes only the rejected view", async () => {
      const { user, onMake } = await open(
        character([...seven, rejected("nw")])
      );
      const opens = within(
        inspector().getByRole("region", { name: "Generate opens with" })
      );
      expect(opens.getByText("Knight, approved")).toBeTruthy();
      expect(opens.getByText("Gives the angle in words")).toBeTruthy();
      expect(
        screen.getByText("Nothing is sent yet. The other seven stay.")
      ).toBeTruthy();
      await user.click(button("Redo north-west in Generate"));
      expect(onMake).toHaveBeenCalledExactlyOnceWith({
        characterAssetId: knightId,
        facings: ["nw"],
        plan,
        note: "Sword in wrong hand. The sword and shield swapped sides.",
      });
    });

    it("compares with the nearest approved direction", async () => {
      await open(character([approved("w"), approved("se"), rejected("n")]));
      expect(inspector().getByText("W view")).toBeTruthy();
    });

    it("says when a view was set aside without a reason", async () => {
      const { user, onMake } = await open(
        character([...seven, rejected("nw", null)])
      );
      expect(inspector().getByText("Set aside")).toBeTruthy();
      await user.click(button("Redo north-west in Generate"));
      expect(onMake.mock.lastCall?.[0]).not.toHaveProperty("note");
    });

    it("has nothing left to do when all are approved", async () => {
      await open(character(all.map(approved)));
      expect(screen.getByText("8 of 8 approved")).toBeTruthy();
      expect(screen.getByText("All 8 views are approved.")).toBeTruthy();
      expect(
        screen.queryByRole("button", { name: /in Generate$/u })
      ).toBeNull();
    });
  });

  describe("jobs", () => {
    it("shows views on their way and a new try over the rejected picture", async () => {
      await open(character([rejected("n")]), [
        viewJob("n", "making"),
        viewJob("w", "making"),
      ]);
      expect(tile("North, making")).toBeTruthy();
      expect(tile("West, making")).toBeTruthy();
      expect(screen.queryByRole("group", { name: "Camera angle" })).toBeNull();
    });

    it("makes a failed view again, alone", async () => {
      const { user, onMake } = await open(
        character([approved("n"), approved("s")]),
        [viewJob("e", "failed")]
      );
      await user.click(tile("East, not made"));
      await user.click(button("Retry east in Generate"));
      expect(onMake.mock.lastCall?.[0].facings).toStrictEqual(["e"]);
    });

    it("reads the views again when a picture arrives", async () => {
      const jobs = [viewJob("n", "making", jobIdOf("n"))];
      const { calls, core, queries } = await open(character([]), jobs);
      expect(tile("North, making")).toBeTruthy();
      calls.views.mockResolvedValue(character([inReview("n")]));
      act(() => {
        queries.setQueryData(
          core.jobs.list.queryKey({ input: { projectId } }),
          [viewJob("n", "drawn", jobIdOf("n"))]
        );
      });
      await waitFor(() => {
        expect(tile("North, in review")).toBeTruthy();
      });
    });

    it.each([
      ["a retry of a rejected view", [rejected("n")], "making", "making"],
      [
        "a failed retry of a waiting view",
        [inReview("n")],
        "failed",
        "not made",
      ],
      [
        "a failed retry of a rejected view",
        [rejected("n")],
        "failed",
        "not made",
      ],
      ["a waiting view", [inReview("n")], "drawn", "in review"],
    ] as const)("shows %s", async (_, views, state, words) => {
      await open(character([...views]), [viewJob("n", state, jobIdOf("n"))]);
      expect(tile(`North, ${words}`)).toBeTruthy();
    });

    it("keeps the waiting picture over an older failed job", async () => {
      await open(character([inReview("n")]), [
        viewJob("n", "drawn", jobIdOf("n")),
        viewJob("n", "failed"),
      ]);
      expect(tile("North, in review")).toBeTruthy();
    });

    it("sets a picture aside whose job is not on this computer", async () => {
      const { user, onSetAside } = await open(character([inReview("n")]));
      await user.click(tile("North, in review"));
      await user.click(button("Set north aside"));
      expect(onSetAside).toHaveBeenCalledExactlyOnceWith(resultIdOf("n"));
    });

    it("stays usable offline", async () => {
      onlineManager.setOnline(false);
      const { user } = await open(character(straight.map(approved)));
      expect(screen.getByText(/You’re offline/u)).toBeTruthy();
      await user.click(tile("North, approved"));
      expect(
        inspector().getByRole("heading", { name: "North view" })
      ).toBeTruthy();
    });
  });

  describe("approval outside the review", () => {
    const drawn = {
      requestedSettings: { view: viewJob("n", "drawn").request.view },
    };

    it.each([
      ["a view", recordOf(drawn, null), "Review in Views"],
      ["a local edit of a view", recordOf(drawn, {}), "Approve image"],
      ["an import", recordOf(null, null), "Approve image"],
    ])("offers for %s: %s", async (_, answer, name) => {
      const client = {
        library: { record: async () => await Promise.resolve(answer) },
      };
      const onOpenViews = vi.fn<(assetId: string) => void>();
      render(
        <QueryClientProvider client={new QueryClient()}>
          <ViewApprovalGate
            catalog={
              // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the fields the gate reads are there.
              createTanstackQueryUtils(client)
                .library as unknown as CoreQueryUtils["library"]
            }
            projectId={projectId}
            resultId={resultIdOf("n")}
            onOpenViews={onOpenViews}
          >
            <button type="button">Approve image</button>
          </ViewApprovalGate>
        </QueryClientProvider>
      );
      await userEvent.click(await screen.findByRole("button", { name }));
      expect(onOpenViews.mock.calls).toStrictEqual(
        name === "Review in Views" ? [[knightId]] : []
      );
    });
  });

  describe("reading", () => {
    it("waits, then says what went wrong and tries again", async () => {
      const fake = viewsCore(character(straight.map(approved)));
      fake.calls.views.mockRejectedValueOnce(
        new ORPCError("ARTIFACT_UNAVAILABLE")
      );
      const { user } = mount(fake);
      expect(screen.getByRole("status").textContent).toBe("Loading views…");
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain(
        "Could not read this view or its record."
      );
      await user.click(button("Try again"));
      await expect(screen.findByText("4 of 4 approved")).resolves.toBeTruthy();
    });

    it("shows the saved views but makes none while the jobs can’t be read", async () => {
      const fake = viewsCore(character([approved("s")]));
      fake.calls.list.mockRejectedValue(new ORPCError("JOURNAL_UNAVAILABLE"));
      mount(fake);
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain("the job journal can't be read");
      expect(tile("South, approved")).toBeTruthy();
      expect(button("Make 3 missing views in Generate")).toHaveProperty(
        "disabled",
        true
      );
    });

    it("trusts no older job list once the jobs can’t be read", async () => {
      const { calls, core, queries, user } = await open(
        character([inReview("n")]),
        [viewJob("n", "drawn", jobIdOf("n"))]
      );
      await user.click(tile("North, in review"));
      calls.list.mockRejectedValue(new ORPCError("JOURNAL_UNAVAILABLE"));
      await act(async () => {
        await queries.invalidateQueries({ queryKey: core.jobs.list.key() });
      });
      await screen.findByText(/can’t be reviewed while the jobs/u);
      expect(screen.queryByRole("button", { name: /aside/u })).toBeNull();
    });

    it("drops the old views once the character can’t have any", async () => {
      const { calls, core, queries } = await open(character([approved("s")]));
      calls.views.mockRejectedValue(new ORPCError("CHARACTER_UNSUPPORTED"));
      await act(async () => {
        await queries.invalidateQueries({
          queryKey: core.characters.views.key(),
        });
      });
      await screen.findByText("This image can’t have direction views");
      expect(screen.queryByText("1 of 4 approved")).toBeNull();
    });

    it("explains an image that can’t have views", async () => {
      const fake = viewsCore(character([]));
      fake.calls.views.mockRejectedValue(
        new ORPCError("CHARACTER_UNSUPPORTED")
      );
      mount(fake);
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain("16 × 16 to 128 × 128");
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    });

    it("shows a picture that can’t be prepared as it arrived", async () => {
      const fake = viewsCore(character([inReview("n")]));
      fake.calls.viewPreview.mockRejectedValue(
        new ORPCError("VIEW_FRAME_INVALID")
      );
      mount(fake);
      await waitFor(() => {
        expect(fake.calls.preview).toHaveBeenCalledOnce();
      });
      await waitFor(() => {
        expect(tile("North, in review").querySelector("img")).toBeTruthy();
      });
    });
  });

  describe("keyboard", () => {
    it("moves over the tiles in four and in eight directions", async () => {
      const { user } = await open(character(straight.map(approved)));
      act(() => {
        tile("South, approved").focus();
      });
      await user.keyboard("{ArrowLeft}");
      expect(document.activeElement).toBe(tile("West, approved"));
      await user.keyboard("{ArrowRight}{ArrowUp}");
      expect(document.activeElement).toBe(tile("North, approved"));
      expect(
        inspector().getByRole("heading", { name: "North view" })
      ).toBeTruthy();
      await user.click(button("8 directions"));
      act(() => {
        tile("North, approved").focus();
      });
      await user.keyboard("{ArrowLeft}");
      expect(document.activeElement).toBe(tile("North-west, not made yet"));
    });

    it("moves over the compass and picks with Enter", async () => {
      const { user } = await open(character(straight.map(approved)));
      const compass = within(
        screen.getByRole("group", { name: "Show a direction" })
      );
      act(() => {
        compass.getByRole("button", { name: "South" }).focus();
      });
      await user.keyboard("{ArrowRight}");
      expect(document.activeElement).toBe(
        compass.getByRole("button", { name: "South-east" })
      );
      expect(tileNames()).toHaveLength(4);
      await user.keyboard("{Enter}");
      expect(tileNames()).toHaveLength(8);
      expect(
        inspector().getByRole("heading", { name: "South-east view" })
      ).toBeTruthy();
    });
  });

  describe("place in the Library", () => {
    const revision = {
      assetId: knightId,
      revisionId: "e0100000-1111-4111-8111-111111111111",
      sourceId: "f0100000-1111-4111-8111-111111111111",
      sha256: "b".repeat(64),
    };
    const record = (width: number, height = width) =>
      ({
        resultId: "c0100000-1111-4111-8111-111111111111",
        sourceId: revision.sourceId,
        imagePath: "a.png",
        recordPath: "a.json",
        approvedRevision: revision,
        activeRevision: true,
        revisionResult: {
          resultId: "c0100000-1111-4111-8111-111111111111",
          sourceId: revision.sourceId,
          imagePath: "a.png",
          recordPath: "a.json",
          sha256: revision.sha256,
          width,
          height,
          hasAlpha: true,
        },
      }) satisfies Project["generationRecords"][number];

    function Library({ core }: Pick<ReturnType<typeof viewsCore>, "core">) {
      const [shown, setShown] = useState(false);
      return (
        <>
          {shown && (
            <ViewsHost
              core={core}
              projectId={projectId}
              character={{
                ...revision,
                name: "Knight",
                revision: "R2",
                width: 64,
              }}
              onMake={vi.fn<(launch: ViewLaunch) => void>()}
              onOpenReview={vi.fn<(jobId: string) => void>()}
              onBack={() => {
                setShown(false);
              }}
            />
          )}
          <div hidden={shown}>
            <ViewsEntry
              records={[record(64)]}
              revisionIds={[revision.revisionId]}
              onOpen={() => {
                setShown(true);
              }}
            />
          </div>
        </>
      );
    }

    it("opens from the Asset, closes on Escape and gives the focus back", async () => {
      const { core } = viewsCore(
        character([approved("n"), approved("e"), approved("s"), inReview("w")])
      );
      const user = userEvent.setup();
      render(
        <QueryClientProvider client={new QueryClient()}>
          <Library core={core} />
        </QueryClientProvider>
      );
      await user.click(button("Open views"));
      const rail = screen.getByRole("navigation", { name: "Character" });
      expect(document.activeElement).toBe(
        within(rail).getByRole("heading", { name: "Knight" })
      );
      await expect(within(rail).findByText("3 of 4")).resolves.toBeTruthy();
      await user.keyboard("{Escape}");
      expect(
        screen.queryByRole("navigation", { name: "Character" })
      ).toBeNull();
      await waitFor(() => {
        expect(document.activeElement).toBe(button("Open views"));
      });
    });

    it.each([
      ["wide", record(64, 32)],
      ["too large", record(512)],
      ["a tileset", { ...record(64), tileset: true as const }],
      ["not active", { ...record(64), activeRevision: false }],
    ])("is not offered for an image that is %s", (_, entry) => {
      render(
        <ViewsEntry
          records={[entry]}
          revisionIds={[revision.revisionId]}
          onOpen={vi.fn<(assetId: string) => void>()}
        />
      );
      expect(screen.queryByRole("button")).toBeNull();
    });
  });
});
