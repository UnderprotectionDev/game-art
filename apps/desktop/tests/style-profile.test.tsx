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
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import palettes from "../../../packages/contracts/tests/fixtures/palettes.json";
import examples from "../../../packages/contracts/tests/fixtures/style-profile.json";
import { ArtDirection } from "../src/renderer/features/styles/ui/art-direction";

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
      savePalette: vi.fn<Client["styles"]["savePalette"]>(),
      getStyleProfile,
      listPalettes: vi
        .fn<Client["styles"]["listPalettes"]>()
        .mockResolvedValue([palettes.palette]),
    },
    jobs: {
      referencePreview,
      list: vi.fn<Client["jobs"]["list"]>().mockResolvedValue([]),
    },
  });
  const client = new QueryClient();
  const renderFeature = () =>
    render(
      <QueryClientProvider client={client}>
        <ArtDirection
          styles={styles}
          jobs={jobs}
          project={{
            id: examples.getInput.projectId,
            name: "Offline art",
            folder: "/test",
            generationRecords: records,
          }}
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

  it("saves a locked palette, rules and approved Revision offline and shows them after reopening", async () => {
    onlineManager.setOnline(false);
    const user = userEvent.setup();
    const { mounted, renderFeature, saveStyleProfile } = setup();
    await user.click(
      await screen.findByRole("button", { name: /No profile/u })
    );
    await user.click(screen.getByRole("button", { name: "Create profile" }));
    await user.type(
      screen.getByRole("textbox", { name: "Profile name" }),
      "Alevli"
    );
    const rulesField = screen.getByRole("textbox", { name: "Style rules" });
    rulesField.textContent = saved.rules;
    fireEvent.input(rulesField);
    await user.click(screen.getByRole("combobox", { name: "Profile palette" }));
    await user.click(await screen.findByRole("option", { name: "Ember 16" }));
    const lock = screen.getByRole("switch", { name: "Profile Palette Lock" });
    lock.focus();
    await user.keyboard(" ");
    await user.click(
      await screen.findByRole("button", { name: "Use knight as reference" })
    );
    const image = await screen.findByRole("img", {
      name: "Style Profile reference preview",
    });
    expect(image.getAttribute("src")).toBe(preview);
    const save = screen.getByRole("button", { name: "Save profile" });
    save.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("Saved to project");
    expect(saveStyleProfile).toHaveBeenCalledWith(
      {
        ...examples.saveInput,
        paletteId: palettes.palette.id,
        referenceNames: {},
      },
      expect.anything()
    );
    mounted.unmount();
    renderFeature();
    await screen.findByText("Saved to project");
    const reopenedPreview = await screen.findByRole("img", {
      name: "Style Profile reference preview",
    });
    expect(reopenedPreview.getAttribute("src")).toBe(preview);
    expect([
      screen.getByRole<HTMLInputElement>("textbox", { name: "Profile name" })
        .value,
      [...screen.getByRole("textbox", { name: "Style rules" }).children]
        .map((paragraph) => paragraph.textContent)
        .join("\n"),
      screen
        .getByRole("switch", { name: "Profile Palette Lock" })
        .getAttribute("aria-checked"),
      screen.getByRole("img", { name: "Profile palette colors" }).children
        .length,
    ]).toStrictEqual(["Alevli", saved.rules, "true", 16]);
  });

  it("preserves a draft after save failure and allows cancel", async () => {
    const user = userEvent.setup();
    const { saveStyleProfile } = setup();
    saveStyleProfile.mockRejectedValueOnce(new ORPCError("WRITE_FAILED"));
    await user.click(
      await screen.findByRole("button", { name: /No profile/u })
    );
    await user.click(screen.getByRole("button", { name: "Create profile" }));
    const name = screen.getByRole<HTMLInputElement>("textbox", {
      name: "Profile name",
    });
    const save = screen.getByRole<HTMLButtonElement>("button", {
      name: "Save profile",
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
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("No Style Profile")).toBeTruthy();
  });
});
