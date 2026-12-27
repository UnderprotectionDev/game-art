// @vitest-environment jsdom
import { godotTargetErrors } from "@gameartcraft/contracts";
import type { contract, GodotTargetInspection } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GodotTargetScreen } from "../src/renderer/features/exports/ui/godot/godot-target-screen";
import { GodotTargetStatus } from "../src/renderer/features/exports/ui/godot/godot-target-status";
import {
  checkedFolder,
  savedTarget,
  targetProject,
  targetRefusals,
} from "./godot-target-fake";

type Exports = ContractRouterClient<typeof contract>["exports"];

function setup(savedInspection?: GodotTargetInspection) {
  onlineManager.setOnline(false);
  const chooseGodotRoot = vi
    .fn<() => Promise<string | null>>()
    .mockResolvedValue(checkedFolder.root);
  const inspect = vi
    .fn<Exports["inspectGodotTarget"]>()
    .mockResolvedValue(savedInspection ?? checkedFolder);
  const save = vi
    .fn<Exports["saveGodotTarget"]>()
    .mockResolvedValue(savedTarget);
  const onLeave = vi.fn<() => void>();
  const onReady = vi.fn<() => void>();
  const exports = createTanstackQueryUtils({
    godotTarget: vi
      .fn<Exports["godotTarget"]>()
      .mockResolvedValue({ status: "unset" }),
    inspectGodotTarget: inspect,
    saveGodotTarget: save,
  });
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <GodotTargetStatus exports={exports} projectId={targetProject.id} />
      <GodotTargetScreen
        exports={exports}
        project={targetProject}
        trail={[targetProject.name, "Godot project"]}
        onLeave={onLeave}
        onReady={onReady}
        chooseGodotRoot={chooseGodotRoot}
        saved={savedInspection !== undefined}
      />
    </QueryClientProvider>
  );
  const user = userEvent.setup();
  return {
    chooseGodotRoot,
    inspect,
    save,
    onLeave,
    onReady,
    exports,
    client,
    user,
    click: async (name: string) => {
      await user.click(screen.getByRole("button", { name }));
    },
  };
}

describe("Godot target", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("focuses the heading and leaves without choosing", async () => {
    const { user, onLeave, inspect } = setup();
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Choose the Godot project" })
    );
    expect(
      screen.getByText(/Candidates and working files stay in/u).textContent
    ).toContain(targetProject.folder);
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Not now" })
    );
    await user.keyboard("{Enter}");
    expect(onLeave).toHaveBeenCalledOnce();
    expect(inspect).not.toHaveBeenCalled();
  });

  it("explains a cancelled picker and lets the user try again", async () => {
    const { chooseGodotRoot, click, inspect } = setup();
    chooseGodotRoot.mockResolvedValueOnce(null);
    await click("Choose folder…");
    await screen.findByText("Still no folder");
    expect(inspect).not.toHaveBeenCalled();
    await click("Choose folder…");
    await screen.findByRole("button", { name: "Use this project" });
  });

  it("shows inspection evidence, then saves and refreshes the shared target", async () => {
    const { click, inspect, save, onReady, client, exports } = setup();
    await screen.findByText("Not connected");
    const reading = Promise.withResolvers<GodotTargetInspection>();
    inspect.mockReturnValueOnce(reading.promise);
    await click("Choose folder…");
    await screen.findByText("Checking the folder…");
    reading.resolve(checkedFolder);
    await screen.findByRole("button", { name: "Use this project" });
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Godot project" })
    );
    expect(
      within(screen.getByRole("region", { name: "Checks" })).getByText(
        "Test file written and removed"
      )
    ).toBeDefined();
    expect(
      screen.getByText("Only searched for our paths, never written")
    ).toBeDefined();
    expect(save).not.toHaveBeenCalled();
    await click("Use this project");
    await waitFor(() => {
      expect(onReady).toHaveBeenCalledOnce();
    });
    await screen.findByText("res:// → ~/Games/Ormanci/game");
    expect(
      client.getQueryData(
        exports.godotTarget.queryKey({ input: { projectId: targetProject.id } })
      )
    ).toStrictEqual(savedTarget);
  });

  it("inspects the child folder before offering to save it", async () => {
    const { click, inspect, save, onReady } = setup();
    inspect.mockResolvedValueOnce(targetRefusals["invalid-root"]);
    await click("Choose folder…");
    await screen.findByText("Found one level down");
    await click("Use game/ instead");
    await screen.findByRole("button", { name: "Use this project" });
    expect(save).not.toHaveBeenCalled();
    await click("Use this project");
    await waitFor(() => {
      expect(onReady).toHaveBeenCalledOnce();
    });
    expect(inspect.mock.calls.at(-1)?.[0]).toStrictEqual({
      projectId: targetProject.id,
      folder: "inside",
    });
    expect(save.mock.calls[0]?.[0]).toStrictEqual({
      projectId: targetProject.id,
      folder: "inside",
    });
  });

  it.each([
    ["Godot 3.6 is not supported", targetRefusals.unsupported],
    ["Folder is read only", targetRefusals["not-writable"]],
    [
      "Not a Godot project",
      { ...targetRefusals["invalid-root"], inside: null },
    ],
    [
      "Folder is unavailable",
      { ...checkedFolder, problem: "GODOT_ROOT_MISSING" },
    ],
    [
      "Choose a folder outside GameArtCraft",
      { ...checkedFolder, problem: "GODOT_ROOT_INSIDE_PROJECT" },
    ],
    [
      "Delivery folder cannot be used",
      { ...checkedFolder, problem: "DELIVERY_FOLDER_CONFLICT" },
    ],
    [
      "Delivery folder is ignored",
      { ...checkedFolder, problem: "DELIVERY_FOLDER_IGNORED" },
    ],
  ] satisfies [
    string,
    GodotTargetInspection & { problem: keyof typeof godotTargetErrors },
  ][])("explains %s and allows cancellation", async (heading, result) => {
    const { click, inspect, onLeave, save } = setup();
    inspect.mockResolvedValueOnce(result);
    await click("Choose folder…");
    await screen.findByRole("heading", { name: heading });
    expect(
      screen.getByText(godotTargetErrors[result.problem].message)
    ).toBeDefined();
    expect(
      screen.queryByRole("button", { name: "Use this project" })
    ).toBeNull();
    await click("Cancel");
    expect(onLeave).toHaveBeenCalledOnce();
    expect(save).not.toHaveBeenCalled();
  });

  it.each([
    ["outside", "GameArtCraft files · outside Godot", "does not import it"],
    [
      "exposed",
      "GameArtCraft files · will be excluded from Godot",
      "will not import it once you use this project",
    ],
    [
      "excluded",
      "GameArtCraft files · excluded from Godot",
      "does not import it",
    ],
  ] as const)(
    "says what Godot sees of working files that are %s",
    async (workingFiles, note, evidence) => {
      setup({ ...checkedFolder, workingFiles });
      await expect(screen.findByText(note)).resolves.toBeTruthy();
      expect(
        screen.getByText(new RegExp(`Godot ${evidence}\\.$`, "u"))
      ).toBeTruthy();
    }
  );

  it("inspects a saved target and can check it again", async () => {
    const { click, inspect } = setup({
      ...checkedFolder,
      problem: "GODOT_ROOT_MISSING",
    });
    await screen.findByRole("heading", { name: "Folder is unavailable" });
    expect(inspect.mock.calls[0]?.[0]).toStrictEqual({
      projectId: targetProject.id,
      folder: "saved",
    });
    inspect.mockResolvedValueOnce(checkedFolder);
    await click("Check again");
    await screen.findByRole("heading", { name: "Use this Godot project?" });
  });

  it("allows an untested version and offers a retry after a failed save", async () => {
    const { click, inspect, save, onReady } = setup();
    inspect.mockResolvedValueOnce({
      ...checkedFolder,
      tested: false,
      godotVersion: "4.9",
    });
    save.mockRejectedValueOnce(new ORPCError("TARGET_NOT_SAVED"));
    await click("Choose folder…");
    await screen.findByText("Not tested");
    await click("Use this project");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      godotTargetErrors.TARGET_NOT_SAVED.message
    );
    expect(onReady).not.toHaveBeenCalled();
    await click("Choose another folder…");
    await screen.findByRole("button", { name: "Use this project" });
    await click("Use this project");
    await waitFor(() => {
      expect(onReady).toHaveBeenCalledOnce();
    });
  });
});
