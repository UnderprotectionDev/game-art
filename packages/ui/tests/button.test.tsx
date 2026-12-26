// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Button } from "../src/components/button";

describe(Button, () => {
  it("quiet button uses the panel face and accepts the danger label tone", () => {
    render(
      <Button variant="quiet" className="text-workbench-danger-soft">
        Reject
      </Button>
    );
    const reject = screen.getByRole("button", { name: "Reject" });
    expect(reject.className).toContain("bg-workbench-panel");
    expect(reject.className).toContain("shadow-raised");
    expect(reject.className).toContain("text-workbench-danger-soft");
    expect(reject.className).not.toContain("text-workbench-text");
  });
});
