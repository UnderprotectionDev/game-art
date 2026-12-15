// @vitest-environment jsdom
import { Button } from "@gameartcraft/ui/components/button";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createToggleGroupController } from "@ui-sdk/core/toggle";
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import { afterEach, describe, expect, it } from "vitest";

describe("UI SDK integration", () => {
  afterEach(cleanup);

  it("moves focus from a UI SDK toggle group to a Base UI-backed reset button", async () => {
    const user = userEvent.setup();
    const controller = createToggleGroupController();

    render(
      <>
        <ToggleGroup
          aria-label="Example selection"
          controller={controller}
          defaultValue={["first"]}
          deselectable={false}
        >
          <Toggle value="first">First</Toggle>
          <Toggle value="second">Second</Toggle>
        </ToggleGroup>
        <Button
          onClick={() => {
            controller.setValue(["first"]);
          }}
        >
          Reset
        </Button>
      </>
    );

    const first = screen.getByRole("button", { name: "First" });
    const second = screen.getByRole("button", { name: "Second" });
    const reset = screen.getByRole("button", { name: "Reset" });

    await user.tab();
    expect([
      document.activeElement,
      first.getAttribute("aria-pressed"),
    ]).toStrictEqual([first, "true"]);

    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(second);
    await user.keyboard(" ");
    expect([
      first.getAttribute("aria-pressed"),
      second.getAttribute("aria-pressed"),
      controller.getValue(),
    ]).toStrictEqual(["false", "true", ["second"]]);

    await user.tab();
    expect(document.activeElement).toBe(reset);
    await user.keyboard("{Enter}");
    expect([
      first.getAttribute("aria-pressed"),
      second.getAttribute("aria-pressed"),
      controller.getValue(),
    ]).toStrictEqual(["true", "false", ["first"]]);
  });
});
