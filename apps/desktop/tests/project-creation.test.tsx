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
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <ProjectCreation
        projects={
          createTanstackQueryUtils({
            projects: { create, current, open, close },
          }).projects
        }
        chooseFolder={chooseFolder}
      />
    </QueryClientProvider>
  );
  return { create, chooseFolder, open, close, current, queryClient };
}

describe("Create project", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("creates a named project offline in a native-selected folder", async () => {
    onlineManager.setOnline(false);
    setup();
    const name = await screen.findByRole("textbox", { name: "Project name" });
    const submit = screen.getByRole<HTMLButtonElement>("button", {
      name: "Create Project",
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
    expect(screen.getByText("Project open")).toBeTruthy();
    expect(
      screen.getByText("This app holds write ownership of this project folder.")
    ).toBeTruthy();
  });

  it("does not present stale ownership after an invalid approval refresh and permits close", async () => {
    const { current, close, queryClient } = setup();
    await screen.findByRole("textbox", { name: "Project name" });
    current.mockResolvedValue(example.reopenedProject);
    await queryClient.invalidateQueries();
    await screen.findByText("Project open");
    current.mockRejectedValue(new ORPCError("RECORD_INVALID"));
    await queryClient.invalidateQueries();
    await screen.findByRole("alert");
    expect(screen.queryByText("Project open")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain(
      "A saved generation record or image is invalid."
    );
    fireEvent.click(screen.getByRole("button", { name: "Close Project" }));
    await waitFor(() => {
      expect(close).toHaveBeenCalledOnce();
    });
  });

  it("opens a saved project offline and closes it back to the launcher", async () => {
    onlineManager.setOnline(false);
    const { chooseFolder, open } = setup();
    await screen.findByRole("textbox", { name: "Project name" });
    const openButton = screen.getByRole<HTMLButtonElement>("button", {
      name: "Open Project",
    });
    expect(openButton.disabled).toBeFalsy();
    fireEvent.click(openButton);
    await screen.findByText("Project open");
    expect(chooseFolder).toHaveBeenCalledOnce();
    expect(open).toHaveBeenCalledOnce();
    expect(screen.getByText("1 saved result recovered")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close Project" }));
    await screen.findByRole("textbox", { name: "Project name" });
    expect(screen.getByText("No folder selected")).toBeTruthy();
  });

  it("keeps the close error visible while refreshing the authoritative project state", async () => {
    const { close } = setup();
    close.mockRejectedValueOnce(new ORPCError("JOB_CLOSE_FAILED"));
    await screen.findByRole("textbox", { name: "Project name" });
    fireEvent.click(screen.getByRole("button", { name: "Open Project" }));
    await screen.findByText("Project open");
    fireEvent.click(screen.getByRole("button", { name: "Close Project" }));
    await screen.findByRole("textbox", { name: "Project name" });
    expect(screen.getByRole("alert").textContent).toContain(
      "Could not persist generation jobs during close."
    );
    expect(screen.queryByText("Project open")).toBeNull();
  });

  it("does not open a project when the direct folder selection is cancelled", async () => {
    const { chooseFolder, open } = setup();
    chooseFolder.mockResolvedValue(null);
    await screen.findByRole("textbox", { name: "Project name" });
    const openButton = screen.getByRole<HTMLButtonElement>("button", {
      name: "Open Project",
    });
    fireEvent.click(openButton);
    await waitFor(() => {
      expect(chooseFolder).toHaveBeenCalledOnce();
      expect(openButton.disabled).toBeFalsy();
    });
    expect(open).not.toHaveBeenCalled();
    expect(screen.getByText("No folder selected")).toBeTruthy();
  });

  it("explains how to open the existing project after a duplicate creation", async () => {
    const { create, open } = setup();
    create.mockRejectedValueOnce(new ORPCError("PROJECT_EXISTS"));
    const name = await screen.findByRole("textbox", { name: "Project name" });
    fireEvent.change(name, { target: { value: "Another project" } });
    fireEvent.click(screen.getByRole("button", { name: "Choose folder" }));
    await screen.findByText(example.project.folder);
    fireEvent.click(screen.getByRole("button", { name: "Create Project" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Use Open Project");
    fireEvent.click(screen.getByRole("button", { name: "Open Project" }));
    await screen.findByText("Project open");
    expect(open).toHaveBeenCalledOnce();
  });

  it("shows an invalid project error without creating a replacement", async () => {
    const { open } = setup();
    open.mockRejectedValueOnce(new ORPCError("MANIFEST_INVALID"));
    await screen.findByRole("textbox", { name: "Project name" });
    fireEvent.click(screen.getByRole("button", { name: "Choose folder" }));
    await screen.findByText(example.project.folder);
    fireEvent.click(screen.getByRole("button", { name: "Open Project" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/manifest is invalid/iu);
    fireEvent.click(screen.getByRole("button", { name: "Open Project" }));
    await screen.findByText("Project open");
  });

  it("explains why a readable folder cannot be opened for writing", async () => {
    const { open, create } = setup();
    open.mockRejectedValueOnce(new ORPCError("FOLDER_NOT_WRITABLE"));
    await screen.findByRole("textbox", { name: "Project name" });
    fireEvent.click(screen.getByRole("button", { name: "Choose folder" }));
    await screen.findByText(example.project.folder);
    fireEvent.click(screen.getByRole("button", { name: "Open Project" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("This project folder is not writable");
    expect(alert.textContent).toContain("Check folder permissions");
    expect(create).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Open Project" }));
    await screen.findByText("Project open");
  });

  it("keeps the form when the folder chooser is cancelled", async () => {
    const { chooseFolder, create } = setup();
    chooseFolder.mockResolvedValue(null);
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
      screen.getByRole<HTMLButtonElement>("button", { name: "Create Project" })
        .disabled
    ).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  });

  it("explains a blocked folder and allows retry", async () => {
    const { create } = setup();
    create.mockRejectedValueOnce(new ORPCError("OWNERSHIP_BLOCKED"));
    const name = await screen.findByRole("textbox", { name: "Project name" });
    fireEvent.change(name, { target: { value: example.project.name } });
    fireEvent.click(screen.getByRole("button", { name: "Choose folder" }));
    await screen.findByText(example.project.folder);
    fireEvent.click(screen.getByRole("button", { name: "Create Project" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/another process/iu);
    expect(alert.textContent).toMatch(/close it safely/iu);
    expect(screen.getByText(example.project.folder)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Choose another folder" })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText("Project open");
  });
});
