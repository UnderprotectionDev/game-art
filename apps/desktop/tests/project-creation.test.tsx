// @vitest-environment jsdom
import { jobSchema } from "@gameartcraft/contracts";
import type { contract, GenerationJob } from "@gameartcraft/contracts";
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
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import jobExamples from "../../../packages/contracts/tests/fixtures/jobs.json";
import example from "../../../packages/contracts/tests/fixtures/projects.json";
import { ProjectCreation } from "../src/renderer/features/projects/ui/project-creation";

function setup(
  surfaces?: Pick<
    Parameters<typeof ProjectCreation>[0],
    "renderConnection" | "renderWorkspace" | "recents" | "writeFailed" | "jobs"
  >
) {
  const create = vi
    .fn<ContractRouterClient<typeof contract>["projects"]["create"]>()
    .mockResolvedValue(example.project);
  const current = vi
    .fn<ContractRouterClient<typeof contract>["projects"]["current"]>()
    .mockResolvedValue(surfaces?.renderWorkspace ? example.project : null);
  const open = vi
    .fn<ContractRouterClient<typeof contract>["projects"]["open"]>()
    .mockResolvedValue(example.reopenedProject);
  const close = vi
    .fn<ContractRouterClient<typeof contract>["projects"]["close"]>()
    .mockResolvedValue(null);
  const chooseFolder = vi
    .fn<() => Promise<string | null>>()
    .mockResolvedValue(example.project.folder);
  const inspectFolder = vi
    .fn<ContractRouterClient<typeof contract>["projects"]["inspectFolder"]>()
    .mockResolvedValue({
      folder: example.project.folder,
      existingEntries: 12,
      projectName: null,
    });
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <ProjectCreation
        projects={
          createTanstackQueryUtils(
            {
              projects: { create, current, open, close, inspectFolder },
            },
            { path: ["core", "1"] }
          ).projects
        }
        chooseFolder={chooseFolder}
        {...surfaces}
      />
    </QueryClientProvider>
  );
  return {
    create,
    chooseFolder,
    open,
    close,
    current,
    inspectFolder,
    queryClient,
  };
}

// The UI shows the home folder as `~`, like the approved Paper screens.
const shownFolder = example.project.folder.replace(/^\/Users\/[^/]+/u, "~");

function WorkspaceConnectionEntry({
  open,
  disappear,
}: {
  open: () => void;
  disappear: boolean;
}) {
  const [opened, setOpened] = useState(false);
  return disappear && opened ? null : (
    <button
      type="button"
      onClick={() => {
        open();
        setOpened(true);
      }}
    >
      Open AI Connection
    </button>
  );
}

function setupConnection(disappear = false) {
  setup({
    renderConnection: (_project, _backLabel, close) => (
      <section aria-label="Connection">
        <button type="button" onClick={close}>
          Back
        </button>
      </section>
    ),
    renderWorkspace: (_project, _view, _library, _navigate, open) => (
      <WorkspaceConnectionEntry open={open} disappear={disappear} />
    ),
  });
}

const finishedJob = jobSchema.parse({
  ...jobExamples.job,
  request: {
    ...jobExamples.job.request,
    prompt: "Finished knight",
    projectId: example.project.id,
  },
  canCancel: false,
});
const drawnJob = jobSchema.parse({
  ...finishedJob,
  id: "5f0e2d8c-52c4-4a0f-8f3e-0d8b4f5f7c11",
  request: {
    ...finishedJob.request,
    prompt: "Goblin in progress",
    requestId: "0d5a2f7e-3a2f-4f0b-9c6e-5b7f3c1e2a90",
  },
  verifiedCount: 0,
  succeededCount: 0,
  canCancel: true,
  slots: finishedJob.slots.map((slot) => ({
    ...slot,
    status: "running",
    attempts: [],
  })),
});

type JobsClient = ContractRouterClient<typeof contract>["jobs"];

function showActivity(jobs: GenerationJob[]) {
  setup({
    jobs: createTanstackQueryUtils({
      jobs: {
        list: vi.fn<JobsClient["list"]>().mockResolvedValue(jobs),
        preview: vi.fn<JobsClient["preview"]>().mockResolvedValue(""),
      },
    }).jobs,
    renderWorkspace: () => null,
  });
}

describe("activity in the title bar", () => {
  afterEach(cleanup);

  it("shows the job being drawn before older results to review", async () => {
    showActivity([drawnJob, finishedJob]);
    const activity = await screen.findByRole("button", {
      name: /^Goblin in progress 0\/\d ready · Open Jobs$/u,
    });
    expect(activity).toBeTruthy();
    expect(
      screen
        .getByRole("tab", { name: /^Jobs/u })
        .getAttribute("aria-description")
    ).toMatch(/to review$/u);
  });

  it("goes back to the results to review once nothing is drawn", async () => {
    showActivity([finishedJob]);
    await expect(
      screen.findByRole("button", {
        name: /^Finished knight \d to review · Review candidates$/u,
      })
    ).resolves.toBeTruthy();
  });
});

describe("project status", () => {
  afterEach(cleanup);

  it.each([
    [false, "Writable"],
    [true, "Can’t write"],
  ])("with a failed write %s says %s", async (writeFailed, status) => {
    setup({ writeFailed, renderWorkspace: () => null });
    await expect(screen.findByText(status)).resolves.toBeTruthy();
  });
});

describe("AI Connection focus", () => {
  afterEach(cleanup);

  it.each([
    ["Escape", "AI Connection", false, "AI Connection"],
    ["Back", "AI Connection", false, "AI Connection"],
    ["Escape", "Open AI Connection", false, "Open AI Connection"],
    ["Back", "Open AI Connection", false, "Open AI Connection"],
    ["Escape", "Open AI Connection", true, "AI Connection"],
    ["Back", "Open AI Connection", true, "AI Connection"],
  ] as const)(
    "%s from %s (opener disappears: %s) focuses %s",
    async (action, name, disappear, destination) => {
      setupConnection(disappear);
      const user = userEvent.setup();
      const opener = await screen.findByRole("button", { name });
      await user.click(opener);
      const back = screen.getByRole("button", { name: "Back" });
      expect(document.activeElement).toBe(back);
      await (action === "Escape"
        ? user.keyboard("{Escape}")
        : user.click(back));
      expect(screen.queryByRole("region", { name: "Connection" })).toBeNull();
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: destination })
      );
    }
  );

  it("closes AI Connection and keeps focus on the selected workspace tab", async () => {
    setupConnection();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Open AI Connection" })
    );
    const tab = screen.getByRole("tab", { name: "Generate" });
    await user.click(tab);
    expect(screen.queryByRole("region", { name: "Connection" })).toBeNull();
    expect(tab.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tab);
  });
});

describe("Create project", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("keeps the open project when the chosen recent project was moved away", async () => {
    const recent = {
      name: "Moved",
      folder: "/projects/moved",
      openedAt: "2026-12-25T00:00:00.000Z",
      available: true,
    };
    const { close, inspectFolder, open } = setup({
      renderWorkspace: () => <p>Workspace</p>,
      recents: {
        list: async () => await Promise.resolve([recent]),
        forget: async () => await Promise.resolve([]),
        select: async (folder) => await Promise.resolve(folder),
      },
    });
    inspectFolder.mockRejectedValueOnce(new ORPCError("INVALID_FOLDER"));
    const user = userEvent.setup();
    const choose = async () => {
      await user.click(
        await screen.findByRole("button", { name: /Project switcher/u })
      );
      await user.click(await screen.findByRole("menuitem", { name: "Moved" }));
    };
    await choose();
    await screen.findByText("No project found in that folder");
    expect(close).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    // A link to the open project leaves it as it is.
    inspectFolder.mockResolvedValueOnce({
      folder: example.project.folder,
      existingEntries: 3,
      projectName: example.project.name,
    });
    await choose();
    await waitFor(() => {
      expect(inspectFolder).toHaveBeenCalledTimes(2);
    });
    expect(close).not.toHaveBeenCalled();
    // Back in place, the same entry switches.
    inspectFolder.mockResolvedValue({
      folder: recent.folder,
      existingEntries: 3,
      projectName: "Moved",
    });
    await choose();
    await waitFor(() => {
      expect(open).toHaveBeenCalledOnce();
    });
    expect(close).toHaveBeenCalledOnce();
  });

  it("offers a recent project again once its folder is back", async () => {
    const recent = {
      name: "Moved",
      folder: "/projects/moved",
      openedAt: "2026-12-25T00:00:00.000Z",
    };
    const list = vi
      .fn<() => Promise<(typeof recent & { available: boolean })[]>>()
      .mockResolvedValue([{ ...recent, available: true }])
      .mockResolvedValueOnce([{ ...recent, available: false }]);
    setup({
      recents: {
        list,
        forget: async () => await Promise.resolve([]),
        select: async (folder) => await Promise.resolve(folder),
      },
    });
    const entry = await screen.findByRole<HTMLButtonElement>("button", {
      name: /^Moved/u,
    });
    expect(entry.disabled).toBeTruthy();
    await waitFor(
      () => {
        expect(entry.disabled).toBeFalsy();
      },
      { timeout: 4000 }
    );
  });

  it("keeps the typed form when Create project is asked for again", async () => {
    setup();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Create project" })
    );
    await user.type(screen.getByLabelText("Project name"), "Ember");
    await user.keyboard("{Control>}{Shift>}n{/Shift}{/Control}");
    expect(screen.getByLabelText<HTMLInputElement>("Project name").value).toBe(
      "Ember"
    );
  });

  it("opens each workspace tab with its number, in tab order", async () => {
    setup({
      renderWorkspace: (_project, view) => <output>{view}</output>,
    });
    const user = userEvent.setup();
    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toStrictEqual([
      "Library",
      "Generate",
      "Tilesets",
      "Jobs",
      "Art Direction",
    ]);
    await user.keyboard("{Control>}3{/Control}");
    await expect(screen.findByText("tilesets")).resolves.toBeTruthy();
    await user.keyboard("{Control>}4{/Control}");
    await expect(screen.findByText("jobs")).resolves.toBeTruthy();
  });

  it("creates a named project offline in a native-selected folder", async () => {
    onlineManager.setOnline(false);
    setup();
    fireEvent.click(
      await screen.findByRole("button", { name: "Create project" })
    );
    const name = await screen.findByRole("textbox", { name: "Project name" });
    const submit = screen.getByRole<HTMLButtonElement>("button", {
      name: "Create project",
    });
    expect(submit.disabled).toBeFalsy();
    fireEvent.change(name, { target: { value: example.project.name } });
    expect(submit.disabled).toBeFalsy();
    fireEvent.click(screen.getByRole("button", { name: "Choose folder" }));
    await screen.findByText(shownFolder);
    await waitFor(() => {
      expect(submit.disabled).toBeFalsy();
    });
    fireEvent.click(submit);
    await screen.findByText(example.project.name);
    expect(screen.getByText("Writable", { exact: true })).toBeTruthy();
    expect(screen.getByTitle(/This app holds write ownership/u)).toBeTruthy();
  });

  it("disables Create project while the chosen folder is inspected", async () => {
    const { inspectFolder } = setup();
    const inspection =
      Promise.withResolvers<
        Awaited<
          ReturnType<
            ContractRouterClient<typeof contract>["projects"]["inspectFolder"]
          >
        >
      >();
    inspectFolder.mockReturnValue(inspection.promise);
    fireEvent.click(
      await screen.findByRole("button", { name: "Create project" })
    );
    fireEvent.change(
      await screen.findByRole("textbox", { name: "Project name" }),
      { target: { value: example.project.name } }
    );
    const submit = screen.getByRole<HTMLButtonElement>("button", {
      name: "Create project",
    });
    // Mutation status arrives on a later timer than the chosen folder value.
    // A transiently enabled button would drop an immediate Enter.
    const enabledEarly = vi.fn<() => void>();
    const observer = new MutationObserver(() => {
      if (!submit.disabled) {
        enabledEarly();
      }
    });
    observer.observe(submit, { attributes: true });
    fireEvent.click(screen.getByRole("button", { name: "Choose folder" }));
    await screen.findByText(shownFolder);
    expect(enabledEarly).not.toHaveBeenCalled();
    expect(submit.disabled).toBeTruthy();
    observer.disconnect();
    inspection.resolve({
      folder: example.project.folder,
      existingEntries: 12,
      projectName: null,
    });
    await waitFor(() => {
      expect(submit.disabled).toBeFalsy();
    });
  });

  it("does not present stale ownership after an invalid approval refresh and permits close", async () => {
    const { current, close, queryClient } = setup();
    await screen.findByRole("button", { name: "Create project" });
    current.mockResolvedValue(example.reopenedProject);
    await queryClient.invalidateQueries();
    await screen.findByText("Writable", { exact: true });
    current.mockRejectedValue(new ORPCError("RECORD_INVALID"));
    await queryClient.invalidateQueries();
    await screen.findByRole("alert");
    expect(screen.queryByText("Writable", { exact: true })).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain(
      "A saved generation record or image is invalid."
    );
    fireEvent.click(screen.getByRole("button", { name: "Close project" }));
    await screen.findByRole("alertdialog");
    fireEvent.click(
      screen.getByRole("button", { name: "Stop jobs and close" })
    );
    await waitFor(() => {
      expect(close).toHaveBeenCalledOnce();
    });
  });

  it("opens a saved project offline and closes it back to the launcher", async () => {
    onlineManager.setOnline(false);
    const { chooseFolder, queryClient } = setup();
    await screen.findByRole("button", { name: "Create project" });
    const openButton = screen.getByRole<HTMLButtonElement>("button", {
      name: "Open project…",
    });
    expect(openButton.disabled).toBeFalsy();
    fireEvent.click(openButton);
    await screen.findByText("Writable", { exact: true });
    expect(chooseFolder).toHaveBeenCalledOnce();
    expect(screen.getByTitle(/1 saved result recovered/u)).toBeTruthy();
    const options = {
      input: { projectId: example.reopenedProject.id },
      type: "query",
    };
    const projectGallery = [["core", "1", "library", "list"], options];
    const otherConnection = [["core", "2", "library", "list"], options];
    const connectionQuery = [
      ["core", "1", "codex", "enabled"],
      { type: "query" },
    ];
    queryClient.setQueryData(projectGallery, ["old folder"]);
    queryClient.setQueryData(otherConnection, ["other connection"]);
    queryClient.setQueryData(connectionQuery, true);
    fireEvent.click(screen.getByRole("button", { name: /Project switcher/u }));
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Close project" })
    );
    await screen.findByRole("button", { name: "Create project" });
    expect(screen.getByText("No project")).toBeTruthy();
    expect(
      [projectGallery, otherConnection, connectionQuery].map((key) =>
        queryClient.getQueryData(key)
      )
    ).toStrictEqual([undefined, ["other connection"], true]);
  });

  it("keeps the close error visible while refreshing the authoritative project state", async () => {
    const { close } = setup();
    close.mockRejectedValueOnce(new ORPCError("JOB_CLOSE_FAILED"));
    await screen.findByRole("button", { name: "Create project" });
    fireEvent.click(screen.getByRole("button", { name: "Open project…" }));
    await screen.findByText("Writable", { exact: true });
    fireEvent.click(screen.getByRole("button", { name: /Project switcher/u }));
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Close project" })
    );
    await screen.findByRole("button", { name: "Create project" });
    expect(screen.getByRole("alert").textContent).toContain(
      "Could not persist generation jobs during close."
    );
    expect(screen.queryByText("Writable", { exact: true })).toBeNull();
  });

  it("does not open a project when the direct folder selection is cancelled", async () => {
    const { chooseFolder, open } = setup();
    chooseFolder.mockResolvedValue(null);
    await screen.findByRole("button", { name: "Create project" });
    const openButton = screen.getByRole<HTMLButtonElement>("button", {
      name: "Open project…",
    });
    fireEvent.click(openButton);
    await waitFor(() => {
      expect(chooseFolder).toHaveBeenCalledOnce();
      expect(openButton.disabled).toBeFalsy();
    });
    expect(open).not.toHaveBeenCalled();
    expect(screen.getByText("No project")).toBeTruthy();
  });

  it("explains how to open the existing project after a duplicate creation", async () => {
    const { create, open } = setup();
    create.mockRejectedValueOnce(new ORPCError("PROJECT_EXISTS"));
    fireEvent.click(
      await screen.findByRole("button", { name: "Create project" })
    );
    const name = await screen.findByRole("textbox", { name: "Project name" });
    fireEvent.change(name, { target: { value: "Another project" } });
    fireEvent.click(screen.getByRole("button", { name: "Choose folder" }));
    await screen.findByText(shownFolder);
    fireEvent.click(screen.getByRole("button", { name: "Create project" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Use Open Project");
    fireEvent.click(screen.getByRole("button", { name: "Open project…" }));
    await screen.findByText("Writable", { exact: true });
    expect(open).toHaveBeenCalledOnce();
  });

  it("shows an invalid project error without creating a replacement", async () => {
    const { open } = setup();
    open.mockRejectedValueOnce(new ORPCError("MANIFEST_INVALID"));
    await screen.findByRole("button", { name: "Create project" });
    fireEvent.click(screen.getByRole("button", { name: "Open project…" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/manifest is invalid/iu);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText("Writable", { exact: true });
  });

  it("locks failed Open actions until the replacement folder chooser settles", async () => {
    const { chooseFolder, open } = setup();
    open.mockRejectedValueOnce(new ORPCError("MANIFEST_INVALID"));
    fireEvent.click(
      await screen.findByRole("button", { name: "Open project…" })
    );
    await screen.findByText(/manifest is invalid/iu);

    const selection = Promise.withResolvers<string | null>();
    chooseFolder.mockReturnValueOnce(selection.promise);
    const chooseAnother = screen.getByRole<HTMLButtonElement>("button", {
      name: "Choose another folder…",
    });
    const retry = screen.getByRole<HTMLButtonElement>("button", {
      name: "Retry",
    });
    const cancel = screen.getByRole<HTMLButtonElement>("button", {
      name: "Cancel",
    });
    fireEvent.click(chooseAnother);
    expect(chooseAnother.disabled).toBeTruthy();
    expect(retry.disabled).toBeTruthy();
    expect(cancel.disabled).toBeTruthy();

    selection.resolve(null);
    await waitFor(() => {
      expect(chooseAnother.disabled).toBeFalsy();
      expect(retry.disabled).toBeFalsy();
      expect(cancel.disabled).toBeFalsy();
    });
    fireEvent.click(retry);
    await screen.findByText("Writable", { exact: true });
  });

  it("explains why a readable folder cannot be opened for writing", async () => {
    const { open, create } = setup();
    open.mockRejectedValueOnce(new ORPCError("FOLDER_NOT_WRITABLE"));
    await screen.findByRole("button", { name: "Create project" });
    fireEvent.click(screen.getByRole("button", { name: "Open project…" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("This project folder is not writable");
    expect(alert.textContent).toContain("Check folder permissions");
    expect(create).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText("Writable", { exact: true });
  });

  it("keeps the form when the folder chooser is cancelled", async () => {
    const { chooseFolder, create } = setup();
    chooseFolder.mockResolvedValue(null);
    fireEvent.click(
      await screen.findByRole("button", { name: "Create project" })
    );
    const name = await screen.findByRole("textbox", { name: "Project name" });
    fireEvent.change(name, { target: { value: example.project.name } });
    fireEvent.click(screen.getByRole("button", { name: "Choose folder" }));
    await waitFor(() => {
      expect(
        screen.getByRole<HTMLButtonElement>("button", { name: "Choose folder" })
          .disabled
      ).toBeFalsy();
    });
    const submit = screen.getByRole<HTMLButtonElement>("button", {
      name: "Create project",
    });
    expect(submit.disabled).toBeFalsy();
    fireEvent.click(submit);
    const chooseButton = screen.getByRole("button", { name: "Choose folder" });
    await waitFor(() => {
      expect(document.activeElement).toBe(chooseButton);
    });
    expect(screen.getByText("Choose a project folder.")).toBeTruthy();
    expect(chooseButton.getAttribute("aria-invalid")).toBe("true");
    expect(create).not.toHaveBeenCalled();
  });

  it("explains missing fields on submit and focuses the first invalid one", async () => {
    const { create } = setup();
    fireEvent.click(
      await screen.findByRole("button", { name: "Create project" })
    );
    const name = await screen.findByRole("textbox", { name: "Project name" });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Create project" }));
    await screen.findByText("Enter a project name.");
    expect(screen.getByText("Choose a project folder.")).toBeTruthy();
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(
      screen
        .getByRole("button", { name: "Choose folder" })
        .getAttribute("aria-invalid")
    ).toBe("true");
    await waitFor(() => {
      expect(document.activeElement).toBe(name);
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("clears submit errors once the name and folder are provided", async () => {
    setup();
    fireEvent.click(
      await screen.findByRole("button", { name: "Create project" })
    );
    const name = await screen.findByRole("textbox", { name: "Project name" });
    fireEvent.click(screen.getByRole("button", { name: "Create project" }));
    await screen.findByText("Enter a project name.");
    fireEvent.change(name, { target: { value: example.project.name } });
    await waitFor(() => {
      expect(screen.queryByText("Enter a project name.")).toBeNull();
    });
    expect(name.getAttribute("aria-invalid")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Choose folder" }));
    await screen.findByText(shownFolder);
    await waitFor(() => {
      expect(screen.queryByText("Choose a project folder.")).toBeNull();
    });
  });

  it("validates the project name on blur", async () => {
    setup();
    fireEvent.click(
      await screen.findByRole("button", { name: "Create project" })
    );
    const name = await screen.findByRole("textbox", { name: "Project name" });
    fireEvent.change(name, { target: { value: "   " } });
    expect(screen.queryByText("Enter a project name.")).toBeNull();
    fireEvent.blur(name);
    await screen.findByText("Enter a project name.");
    expect(name.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(name, { target: { value: example.project.name } });
    await waitFor(() => {
      expect(screen.queryByText("Enter a project name.")).toBeNull();
    });
  });

  it("explains a blocked folder and allows retry", async () => {
    const { create } = setup();
    create.mockRejectedValueOnce(new ORPCError("OWNERSHIP_BLOCKED"));
    fireEvent.click(
      await screen.findByRole("button", { name: "Create project" })
    );
    const name = await screen.findByRole("textbox", { name: "Project name" });
    fireEvent.change(name, { target: { value: example.project.name } });
    fireEvent.click(screen.getByRole("button", { name: "Choose folder" }));
    await screen.findByText(shownFolder);
    fireEvent.click(screen.getByRole("button", { name: "Create project" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(
      /Another GameArtCraft window owns this folder/u
    );
    expect(alert.textContent).toMatch(
      /Close the project in that window, then retry here/u
    );
    expect(screen.getByText(shownFolder)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Choose another folder…" })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText("Writable", { exact: true });
  });

  it("shows the actual selected manifest while opening and does not claim write ownership before the core returns", async () => {
    const { open, inspectFolder } = setup();
    inspectFolder.mockResolvedValueOnce({
      folder: example.project.folder,
      existingEntries: 3,
      projectName: example.project.name,
    });
    const result = Promise.withResolvers<typeof example.reopenedProject>();
    open.mockReturnValueOnce(result.promise);
    fireEvent.click(
      await screen.findByRole("button", { name: "Open project…" })
    );
    await screen.findByText("Checking write ownership…");
    expect(screen.getByText(example.project.name)).toBeTruthy();
    expect(screen.getByText(shownFolder)).toBeTruthy();
    expect(screen.queryByText("Writable", { exact: true })).toBeNull();
    result.resolve(example.reopenedProject);
    await screen.findByText("Writable", { exact: true });
  });
});
