// @vitest-environment jsdom
import type { CodexDiagnosis } from "@gameartcraft/contracts";
import { startJobInputSchema, viewErrors } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ViewLaunch } from "../src/renderer/features/characters/ui/views/view-launch";
import { JobQueue } from "../src/renderer/features/jobs/ui/job-queue";
import {
  approvedView,
  characterAssetId,
  characterRevisionId,
  fail,
  fakeViews,
  inReview,
  plan,
  viewJob,
} from "./character-view-jobs-fake";
import { projectId, slots, uuid } from "./tileset-core";

const diagnosis: CodexDiagnosis = {
  diagnosticId: uuid("d1"),
  canSignIn: false,
  capabilityCheckFailed: false,
  status: "chatgptSession",
  executable: "/fixture/codex",
  version: "0.174.0",
  imageGenerationCapability: true,
  imageToolStatus: "verified",
};
const straight: ViewLaunch = {
  characterAssetId,
  facings: ["n", "e", "s", "w"],
  plan,
};
const redo: ViewLaunch = {
  characterAssetId,
  facings: ["nw"],
  plan,
  note: "The sword goes in the other hand",
};

function open(
  options: Parameters<typeof fakeViews>[0],
  launch: ViewLaunch = straight,
  session: CodexDiagnosis = diagnosis,
  prepare?: (fake: ReturnType<typeof fakeViews>) => void
) {
  const fake = fakeViews(options);
  prepare?.(fake);
  const props = {
    openJob: vi.fn<(jobId: string) => void>(),
    openViews: vi.fn<(assetId: string) => void>(),
    closeViewLaunch: vi.fn<() => void>(),
    openConnection: vi.fn<() => void>(),
  };
  const queries = new QueryClient();
  const surface = (viewLaunch: ViewLaunch | undefined) => (
    <QueryClientProvider client={queries}>
      <JobQueue
        view="generate"
        jobs={fake.orpc.jobs}
        characters={fake.orpc.characters}
        styles={fake.orpc.styles}
        editing={fake.orpc.editing}
        projectId={projectId}
        diagnosis={session}
        viewLaunch={viewLaunch}
        {...props}
      />
    </QueryClientProvider>
  );
  const { rerender } = render(surface(launch));
  return {
    ...fake,
    ...props,
    user: userEvent.setup(),
    show: (viewLaunch: ViewLaunch | undefined) => {
      rerender(surface(viewLaunch));
    },
  };
}

const ready = async (name: string | RegExp) => {
  const button = await screen.findByRole<HTMLButtonElement>("button", { name });
  await waitFor(() => {
    expect(button.disabled).toBeFalsy();
  });
  return button;
};
const alertText = async () => {
  const alert = await screen.findByRole("alert");
  return alert.textContent;
};
const direction = (name: string) => screen.getByRole("button", { name });

describe("making direction views", () => {
  afterEach(cleanup);

  it("sends one valid request per direction with the character's own settings", async () => {
    const palette = { id: uuid("9a1e"), name: "Forest", colors: ["#112233"] };
    const { calls, user } = open({
      character: { palette: { id: palette.id, name: palette.name } },
      palettes: [palette],
    });
    const make = await ready(/^Make 4 views/u);
    screen.getByText("Sends 4 Codex requests");
    await user.type(
      screen.getByRole("textbox", { name: "Note (optional)" }),
      "Keep the plume"
    );
    await user.click(make);
    await screen.findByText("4 views sent");
    const requests = calls.start.mock.calls.map(([request]) =>
      startJobInputSchema.parse(request)
    );
    expect(requests.map(({ view }) => view?.facing)).toStrictEqual([
      "n",
      "e",
      "s",
      "w",
    ]);
    expect(new Set(requests.map(({ requestId }) => requestId)).size).toBe(4);
    expect(requests[0]).toStrictEqual({
      projectId,
      requestId: requests[0]?.requestId,
      prompt: "Knight, north view. Keep the plume",
      candidateCount: 1,
      settings: {
        artType: "pixelArt",
        targetSize: { width: 64, height: 64 },
        grid: "none",
        transparentBackground: true,
      },
      referenceRevisionId: characterRevisionId,
      paletteId: palette.id,
      view: { characterAssetId, characterName: "Knight", facing: "n", plan },
    });
  });

  it("redoes one rejected direction with the reason as its note", async () => {
    const { calls, user, openJob, openViews, closeViewLaunch } = open(
      {
        character: {
          views: [
            approvedView("n"),
            {
              state: "rejected",
              facing: "nw",
              jobId: uuid("10b1"),
              resultId: uuid("c319"),
              plan,
              rejection: null,
            },
          ],
        },
      },
      redo
    );
    await user.click(await ready(/^Redo north-west view/u));
    await user.click(await screen.findByRole("button", { name: "Open Jobs" }));
    expect(calls.start).toHaveBeenCalledOnce();
    expect(calls.start.mock.calls[0]?.[0].prompt).toBe(
      "Knight, north-west view. The sword goes in the other hand"
    );
    expect(openJob).toHaveBeenCalledWith(uuid("f0"), "detail");
    await user.click(
      screen.getAllByRole("button", { name: "Back to views" })[0] ??
        fail("none")
    );
    expect(closeViewLaunch).toHaveBeenCalledOnce();
    expect(openViews).toHaveBeenCalledWith(characterAssetId);
  });

  it("resends only what is missing, with the same request IDs", async () => {
    const { calls, user } = open({});
    const accept = calls.start.getMockImplementation();
    calls.start.mockImplementation(async (request, ...rest) => {
      if (request.view?.facing === "e" || request.view?.facing === "w") {
        throw new Error("connection lost");
      }
      return (await accept?.(request, ...rest)) ?? fail("none");
    });
    await user.click(await ready(/^Make 4 views/u));
    await screen.findByText("2 views sent · 2 not sent");
    expect(
      screen.getAllByRole("alert").map((alert) => alert.textContent)
    ).toStrictEqual([
      "The request could not be confirmed. Send it again to check; it is not sent twice.",
    ]);
    const lost = calls.start.mock.calls
      .map(([request]) => request)
      .filter(({ view }) => view?.facing === "e" || view?.facing === "w");
    calls.start.mockClear();
    if (accept) {
      calls.start.mockImplementation(accept);
    }
    await user.click(await ready(/^Make 2 views/u));
    await screen.findByText("4 views sent");
    expect(calls.start.mock.calls.map(([request]) => request)).toStrictEqual(
      lost
    );
  });

  it("explains a direction the core refuses", async () => {
    const { calls, user } = open({}, redo);
    calls.start.mockRejectedValue(new ORPCError("INVALID_REQUEST"));
    await user.click(await ready(/^Make north-west view/u));
    await expect(alertText()).resolves.toContain(
      "This direction can't be made now."
    );
    expect(screen.getByText("Not sent")).toBeTruthy();
  });

  it("offers no direction that is approved, waiting or being made", async () => {
    const { user } = open({
      jobs: [
        viewJob("10b2", "s", slots.running(1)),
        viewJob("10b1", "e", slots.done(1, "c401")),
      ],
      character: { views: [approvedView("n"), inReview("e", "10b1", "c401")] },
    });
    await ready(/^Make west view/u);
    await screen.findByText(
      "Approved: N. Being made: S. Waiting for review: E."
    );
    for (const name of ["North", "East", "South"]) {
      expect(direction(name).getAttribute("aria-disabled")).toBe("true");
    }
    await user.click(direction("North"));
    await user.click(direction("North-west"));
    await ready(/^Make 2 views/u);
    await user.click(direction("North-west"));
    await user.click(direction("West"));
    expect(screen.getByText("Choose at least one direction.")).toBeTruthy();
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: /^Make views/u })
        .disabled
    ).toBeTruthy();
  });

  it("sends nothing without Codex or while the usage limit is reached", async () => {
    const { openConnection, user, calls } = open({}, straight, {
      ...diagnosis,
      status: "noSession",
    });
    await user.click(
      await screen.findByRole("button", { name: "Open AI Connection" })
    );
    expect(openConnection).toHaveBeenCalledOnce();
    await user.keyboard("{Meta>}{Enter}{/Meta}{Control>}{Enter}{/Control}");
    expect(calls.start).not.toHaveBeenCalled();
    cleanup();
    open({ usage: { state: "awaitingContinuation" } });
    await screen.findByText(
      "Requests are paused by the usage limit. Your choices stay here."
    );
  });

  it("says why a character has no views and reads it again", async () => {
    const { user } = open({}, straight, diagnosis, ({ calls }) => {
      calls.views.mockRejectedValueOnce(new ORPCError("CHARACTER_UNSUPPORTED"));
    });
    await expect(alertText()).resolves.toContain(
      viewErrors.CHARACTER_UNSUPPORTED.message
    );
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    await ready(/^Make 4 views/u);
  });

  it("keeps the ordinary draft and never shows a view as its result", async () => {
    const { show, user } = open({
      jobs: [viewJob("10b1", "e", slots.done(1, "c401"))],
    });
    show(undefined);
    const prompt = await screen.findByRole<HTMLTextAreaElement>("textbox", {
      name: "Prompt",
    });
    await user.type(prompt, "a crate");
    expect(prompt.closest(".composer-surface")?.textContent).not.toContain(
      "Knight"
    );
    show(straight);
    await ready(/^Make/u);
    expect(prompt.closest("[hidden]")).not.toBeNull();
    show(undefined);
    expect(prompt.value).toBe("a crate");
    expect(prompt.closest("[hidden]")).toBeNull();
  });
});
