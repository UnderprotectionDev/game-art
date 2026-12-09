// @vitest-environment jsdom
import type { Project, StyleProfile, contract } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import palettes from "../../../packages/contracts/tests/fixtures/palettes.json";
import examples from "../../../packages/contracts/tests/fixtures/style-profile.json";
import { SavedStyleProfile } from "../src/renderer/features/styles/ui/saved-style-profile";

type Client = ContractRouterClient<typeof contract>;
const saved: StyleProfile = {
  ...examples.styleProfile,
  artType: "pixelArt",
  paletteId: palettes.palette.id,
};
const records: Project["generationRecords"] = [
  {
    resultId: "a9ef0b5d-ff6c-4c8c-a117-755cb99a0eb9",
    sourceId: saved.reference?.sourceId ?? "",
    imagePath: "assets/knight/revision.png",
    recordPath: "assets/knight/revision.generation.json",
    approvedRevision: examples.styleProfile.reference,
  },
];
const preview = "data:image/png;base64,aW1hZ2U=";

function setup() {
  let profile: StyleProfile | null = null;
  const saveStyleProfile = vi
    .fn<Client["styles"]["saveStyleProfile"]>()
    .mockImplementation(async () => {
      profile = saved;
      return await Promise.resolve(saved);
    });
  const getStyleProfile = vi
    .fn<Client["styles"]["getStyleProfile"]>()
    .mockImplementation(async () => await Promise.resolve(profile));
  const referencePreview = vi
    .fn<Client["jobs"]["referencePreview"]>()
    .mockResolvedValue(preview);
  const { styles, jobs } = createTanstackQueryUtils({
    styles: {
      saveStyleProfile,
      getStyleProfile,
      listPalettes: vi
        .fn<Client["styles"]["listPalettes"]>()
        .mockResolvedValue([palettes.palette]),
    },
    jobs: { referencePreview },
  });
  const client = new QueryClient();
  const renderFeature = () =>
    render(
      <QueryClientProvider client={client}>
        <SavedStyleProfile
          styles={styles}
          jobs={jobs}
          projectId={examples.getInput.projectId}
          generationRecords={records}
        />
      </QueryClientProvider>
    );
  return {
    mounted: renderFeature(),
    renderFeature,
    saveStyleProfile,
    referencePreview,
  };
}

describe("Style Profile art direction", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("saves a locked palette, rules and approved Revision offline using the keyboard and shows them after reopening", async () => {
    onlineManager.setOnline(false);
    const user = userEvent.setup();
    const { mounted, renderFeature, saveStyleProfile } = setup();
    await screen.findByText("No saved Style Profile yet.");
    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Style Profile name" })
    );
    await user.keyboard("Alevli");
    await user.tab();
    await user.keyboard(saved.rules);
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Profile palette" }),
      palettes.palette.id
    );
    const lock = screen.getByRole("checkbox", { name: "Profile Palette Lock" });
    lock.focus();
    await user.keyboard(" ");
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Profile reference" }),
      examples.styleProfile.reference.revisionId
    );
    const image = await screen.findByRole("img", {
      name: "Style Profile reference preview",
    });
    expect(image.getAttribute("src")).toBe(preview);
    const save = screen.getByRole("button", { name: "Save Style Profile" });
    save.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("Alevli", { exact: true });
    expect(saveStyleProfile).toHaveBeenCalledWith(
      { ...examples.saveInput, paletteId: palettes.palette.id },
      expect.anything()
    );
    mounted.unmount();
    renderFeature();
    await screen.findByText("Alevli", { exact: true });
    const reopenedPreview = await screen.findByRole("img", {
      name: "Style Profile reference preview",
    });
    expect([
      screen.getByText("Palette Lock on").textContent,
      screen.getByText("Pixel art", { exact: true }).textContent,
      screen.getByText("Warm outlines Strong silhouettes").textContent,
      screen
        .getByRole("list", { name: "Profile palette colors" })
        .querySelectorAll("li").length,
      reopenedPreview.getAttribute("src"),
    ]).toStrictEqual([
      "Palette Lock on",
      "Pixel art",
      saved.rules,
      16,
      preview,
    ]);
  });

  it("preserves a draft after save failure and allows cancel", async () => {
    const user = userEvent.setup();
    const { saveStyleProfile } = setup();
    saveStyleProfile.mockRejectedValueOnce(new ORPCError("WRITE_FAILED"));
    const name = await screen.findByRole<HTMLInputElement>("textbox", {
      name: "Style Profile name",
    });
    const save = screen.getByRole<HTMLButtonElement>("button", {
      name: "Save Style Profile",
    });
    const emptyDisabled = save.disabled;
    await user.type(name, "   ");
    const whitespaceDisabled = save.disabled;
    await user.clear(name);
    await user.type(name, "Alevli");
    expect([emptyDisabled, whitespaceDisabled, save.disabled]).toStrictEqual([
      true,
      true,
      false,
    ]);
    await user.click(save);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Could not save the Style Profile.");
    expect(name.value).toBe("Alevli");
    await user.click(
      screen.getByRole("button", { name: "Cancel Style Profile draft" })
    );
    expect(name.value).toBe("");
  });
});
