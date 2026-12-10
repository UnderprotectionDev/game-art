// @vitest-environment jsdom
import type { Candidate, contract } from "@gameartcraft/contracts";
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
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/png-import.json";
import { PngImport } from "../src/renderer/features/candidates/ui/png-import";

type Assets = ContractRouterClient<typeof contract>["assets"];
const file = "/Downloads/fern.png";
const preview = "data:image/png;base64,aW1hZ2U=";
function setup(
  initial: Candidate[] = [],
  layout?: Pick<ComponentProps<typeof PngImport>, "renderLayout" | "onImported">
) {
  let candidates = [...initial];
  const choose = vi.fn<() => Promise<string | null>>().mockResolvedValue(file);
  const importPng = vi
    .fn<Assets["importPng"]>()
    .mockImplementation(async () => {
      candidates = [...candidates, examples.candidate];
      return await Promise.resolve(examples.candidate);
    });
  const listImports = vi
    .fn<Assets["listImports"]>()
    .mockImplementation(async () => await Promise.resolve(candidates));
  const importedSourcePreview = vi
    .fn<Assets["importedSourcePreview"]>()
    .mockResolvedValue(preview);
  const queryClient = new QueryClient();
  const renderFeature = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <PngImport
          assets={
            createTanstackQueryUtils({
              assets: { importPng, listImports, importedSourcePreview },
            }).assets
          }
          projectId={examples.input.projectId}
          choosePng={choose}
          {...layout}
        />
      </QueryClientProvider>
    );
  const mounted = renderFeature();
  return {
    choose,
    importPng,
    importedSourcePreview,
    listImports,
    mounted,
    renderFeature,
  };
}

describe("Import PNG", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("imports a selected PNG offline and shows a pending candidate with the saved source", async () => {
    onlineManager.setOnline(false);
    setup();
    fireEvent.click(await screen.findByRole("button", { name: "Import PNG" }));
    await screen.findByText("Pending approval");
    expect(screen.getByText(file)).toBeTruthy();
    expect(screen.getByText(examples.candidate.sourceId)).toBeTruthy();
    expect(screen.getByText(examples.candidate.resultId)).toBeTruthy();
    expect(screen.getByText("2 × 2 px")).toBeTruthy();
    const image = await screen.findByRole("img", {
      name: "Imported source preview",
    });
    expect(image.getAttribute("src")).toBe(preview);
  });

  it("shows recovered imports offline without selecting the external file", async () => {
    onlineManager.setOnline(false);
    setup([examples.candidate]);
    await screen.findByRole("img", { name: "Imported source preview" });
    expect(screen.getByText("Pending approval")).toBeTruthy();
    expect(screen.getByText(examples.candidate.imagePath)).toBeTruthy();
  });

  it("does not show cached Candidates while reopening a project with the same identity", async () => {
    const { listImports, mounted, renderFeature } = setup([examples.candidate]);
    await screen.findByRole("img", { name: "Imported source preview" });
    mounted.unmount();

    const next = Promise.withResolvers<Candidate[]>();
    listImports.mockReturnValueOnce(next.promise);
    renderFeature();
    expect(screen.queryByText("Pending approval")).toBeNull();
    next.resolve([]);
    await screen.findByText("No imported candidates yet.");
  });

  it("does not create a candidate on cancellation or invalid PNG; another selection can succeed", async () => {
    const { choose, importPng } = setup();
    choose.mockResolvedValueOnce(null);
    importPng.mockRejectedValueOnce(new ORPCError("INVALID_PNG"));
    const button = await screen.findByRole<HTMLButtonElement>("button", {
      name: "Import PNG",
    });
    fireEvent.click(button);
    await waitFor(() => {
      expect(button.disabled).toBeFalsy();
    });
    expect(importPng).not.toHaveBeenCalled();
    expect(screen.queryByText("Pending approval")).toBeNull();
    fireEvent.click(button);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Choose a valid PNG.");
    expect(screen.queryByText("Pending approval")).toBeNull();
    fireEvent.click(button);
    await screen.findByText("Pending approval");
  });

  it("imports by keyboard and shows the external path only for a successful import", async () => {
    const user = userEvent.setup();
    const { importPng } = setup();
    importPng.mockRejectedValueOnce(new ORPCError("INVALID_PNG"));
    const button = await screen.findByRole("button", { name: "Import PNG" });
    await user.tab();
    expect(document.activeElement).toBe(button);
    await user.keyboard("{Enter}");
    await screen.findByRole("alert");
    expect(screen.queryByText(file)).toBeNull();
    button.focus();
    await user.keyboard(" ");
    await screen.findByText("Pending approval");
    expect(screen.getByText(file)).toBeTruthy();
  });

  it("keeps the primary import action in the supplied toolbar and prioritizes the new Candidate", async () => {
    const older = {
      ...examples.candidate,
      resultId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    };
    const onImported = vi.fn<() => void>();
    setup([older], {
      onImported,
      renderLayout: (action, candidates) => (
        <>
          <header aria-label="Library actions">{action}</header>
          {candidates}
        </>
      ),
    });
    const toolbar = screen.getByRole("banner", { name: "Library actions" });
    await screen.findByText(older.resultId);
    expect(screen.getAllByRole("button", { name: "Import PNG" })).toHaveLength(
      1
    );
    fireEvent.click(
      within(toolbar).getByRole("button", { name: "Import PNG" })
    );
    await screen.findByText(examples.candidate.resultId);
    await waitFor(() => {
      expect(onImported).toHaveBeenCalledOnce();
    });
    const cards = screen.getAllByRole("figure");
    expect(cards[0]?.textContent).toContain(examples.candidate.resultId);
    expect(cards[1]?.textContent).toContain(older.resultId);
  });
});
