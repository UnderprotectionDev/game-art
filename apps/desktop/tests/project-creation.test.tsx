// @vitest-environment jsdom
import type { contract } from "@gameartcraft/contracts";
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
import { afterEach, describe, expect, it, vi } from "vitest";

import example from "../../../packages/contracts/tests/fixtures/projects.json";
import { ProjectCreation } from "../src/renderer/features/projects/ui/project-creation";

function setup() {
  const create = vi
    .fn<ContractRouterClient<typeof contract>["projects"]["create"]>()
    .mockResolvedValue(example.project);
  const current = vi
    .fn<ContractRouterClient<typeof contract>["projects"]["current"]>()
    .mockResolvedValue(null);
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

describe("Create project", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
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
    expect(submit.disabled).toBeTruthy();
    fireEvent.change(name, { target: { value: example.project.name } });
    expect(submit.disabled).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Choose folder" }));
    await screen.findByText(example.project.folder);
    await waitFor(() => {
      expect(submit.disabled).toBeFalsy();
    });
    fireEvent.click(submit);
    await screen.findByText(example.project.name);
    expect(screen.getByText("Writable", { exact: true })).toBeTruthy();
    expect(screen.getByTitle(/This app holds write ownership/u)).toBeTruthy();
  });

  it("keeps Create project disabled until the chosen folder is inspected", async () => {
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
    await screen.findByText(example.project.folder);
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
    fireEvent.click(screen.getByRole("button", { name: "Close Project" }));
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
      await screen.findByRole("menuitem", { name: "Close Project" })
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
      await screen.findByRole("menuitem", { name: "Close Project" })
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
    await screen.findByText(example.project.folder);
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
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Create project" })
        .disabled
    ).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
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
    await screen.findByText(example.project.folder);
    fireEvent.click(screen.getByRole("button", { name: "Create project" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/another process/iu);
    expect(alert.textContent).toMatch(/close it safely/iu);
    expect(screen.getByText(example.project.folder)).toBeTruthy();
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
    expect(screen.getByText(example.project.folder)).toBeTruthy();
    expect(screen.queryByText("Writable", { exact: true })).toBeNull();
    result.resolve(example.reopenedProject);
    await screen.findByText("Writable", { exact: true });
  });
});
