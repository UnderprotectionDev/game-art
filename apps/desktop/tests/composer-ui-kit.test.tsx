// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { UiKitComposer } from "../src/renderer/features/ui-kits/ui/composer";
import type { UiKitComposerSubmission } from "../src/renderer/features/ui-kits/ui/composer";

describe("UI kit composer", () => {
  afterEach(cleanup);

  it("submits only selected initial pieces and stages the selected later state", async () => {
    const user = userEvent.setup();
    const submit = vi.fn<(draft: UiKitComposerSubmission) => void>();
    render(
      <UiKitComposer
        onMode={vi.fn<(mode: string) => void>()}
        onSubmit={submit}
      />
    );

    await user.type(
      screen.getByRole("textbox", { name: "Describe the look" }),
      "Brass and leather"
    );
    await user.type(
      screen.getByRole("textbox", { name: "Kit name" }),
      "Inventory"
    );
    await user.click(screen.getByRole("button", { name: "Frame" }));
    await user.click(screen.getByRole("button", { name: "Add other graphic" }));
    expect(
      screen.getByRole("button", { name: "Detailed", pressed: true })
    ).toBeTruthy();
    expect([
      screen.getByRole("button", { name: "Panel" }).textContent,
      screen.getByRole("button", { name: "Button" }).textContent,
    ]).toStrictEqual(["Panel96 × 96 px", "Button120 × 40 px"]);
    await user.click(screen.getByRole("button", { name: "Compact" }));
    expect([
      screen.getByRole("button", { name: "Other" }).textContent,
      screen.getByRole("button", { name: "Button" }).textContent,
    ]).toStrictEqual(["Other48 × 48 px", "Button72 × 24 px"]);
    await user.click(screen.getByRole("button", { name: "Detailed" }));
    await user.click(screen.getByRole("button", { name: "Waiting" }));
    await user.click(screen.getByRole("button", { name: "Fewer candidates" }));

    expect(screen.getByText("9 separate requests")).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: "Generate panel, Ready, other" })
    );

    expect(submit).toHaveBeenCalledExactlyOnceWith({
      kind: "initial",
      name: "Inventory",
      prompt: "Brass and leather",
      candidateCount: 3,
      pieces: [
        { piece: "panel", width: 96, height: 96 },
        { piece: "ready", width: 120, height: 40 },
        { piece: "other", width: 96, height: 96 },
      ],
      later: ["unavailable"],
    });
  });

  it("uses the approved Ready reference and submits only the missing state", async () => {
    const user = userEvent.setup();
    const submit = vi.fn<(draft: UiKitComposerSubmission) => void>();
    const change = vi.fn<() => void>();
    const type = vi.fn<(mode: string) => void>();
    render(
      <UiKitComposer
        onChangeTarget={change}
        onMode={type}
        onSubmit={submit}
        target={{
          kitId: "a-kit",
          name: "Inventory",
          piece: "waiting",
          reference: {
            revisionId: "approved-ready",
            name: "Ready · R1",
            width: 80,
            height: 32,
          },
        }}
      />
    );

    expect(screen.getByText("Ready · R1")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Generate 4 candidates" })
    ).toHaveProperty("disabled", true);
    await user.click(screen.getByRole("button", { name: "Change" }));
    expect(change).toHaveBeenCalledOnce();
    await user.type(
      screen.getByRole("textbox", { name: "What changes" }),
      "Dull blue face"
    );
    await user.click(
      screen.getByRole("button", { name: "Generate 4 candidates" })
    );
    expect(submit).toHaveBeenCalledExactlyOnceWith({
      kind: "targeted",
      kitId: "a-kit",
      name: "Inventory",
      piece: "waiting",
      referenceRevisionId: "approved-ready",
      prompt: "Dull blue face",
      candidateCount: 4,
      width: 80,
      height: 32,
    });
    screen.getByRole("button", { name: "UI kit", pressed: true }).focus();
    await user.keyboard("{ArrowLeft}{Enter}");
    expect(type).toHaveBeenCalledExactlyOnceWith("single");
  });
});
