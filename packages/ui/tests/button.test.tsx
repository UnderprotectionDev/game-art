// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Button } from "../src/components/button";

describe("bootstrap", () => {
  it("shared button renders an accessible button", () => {
    render(<Button>Refresh version</Button>);
    expect(
      screen.getByRole("button", { name: "Refresh version" })
    ).toBeTruthy();
  });
});
