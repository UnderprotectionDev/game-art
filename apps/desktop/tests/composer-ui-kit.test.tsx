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
    render(<UiKitComposer onSubmit={submit} />);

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

  it("goes to the missing field with the shortcut, then sends the form", async () => {
    const user = userEvent.setup();
    const submit = vi.fn<(draft: UiKitComposerSubmission) => void>();
    render(<UiKitComposer onSubmit={submit} />);
    const send = async () => {
      await user.keyboard("{Control>}{Enter}{/Control}");
    };

    // A panel left open in a workspace that is not on screen changes nothing.
    const hidden = document.createElement("div");
    hidden.hidden = true;
    hidden.innerHTML = '<div role="dialog" data-open></div>';
    document.body.append(hidden);

    await send();
    hidden.remove();
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Describe the look" })
    );
    await user.keyboard("Brass and leather");
    await send();
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Kit name" })
    );
    expect(submit).not.toHaveBeenCalled();
    await user.keyboard("Inventory");
    await send();
    expect(submit).toHaveBeenCalledOnce();
  });

  it("uses the approved Ready reference and submits only the missing state", async () => {
    const user = userEvent.setup();
    const submit = vi.fn<(draft: UiKitComposerSubmission) => void>();
    const change = vi.fn<() => void>();
    render(
      <UiKitComposer
        onChangeTarget={change}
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
    ).toHaveProperty("disabled", false);
    await user.click(screen.getByRole("button", { name: "Change" }));
    expect(change).toHaveBeenCalledOnce();
    const changes = screen.getByRole("textbox", { name: "What changes" });
    expect(changes).toHaveProperty(
      "value",
      "Cooling down: darker face, no glow. Same outline and frame."
    );
    await user.clear(changes);
    await user.type(changes, "Dull blue face");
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
  });

  it("starts a later state with as many candidates as the kit was made with", () => {
    render(
      <UiKitComposer
        candidates={2}
        onSubmit={vi.fn<(draft: UiKitComposerSubmission) => void>()}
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

    expect(
      screen.getByRole("button", { name: "Generate 2 candidates" })
    ).toHaveProperty("disabled", false);
  });
});
