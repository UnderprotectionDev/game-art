// @vitest-environment jsdom
import { setTimeout as pause } from "node:timers/promises";

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useFocusRecovery, useNextStepFocus } from "../src/renderer/shortcuts";

function Step({ disabled = false }: { disabled?: boolean }) {
  const surface = useRef<HTMLDivElement>(null);
  useNextStepFocus(surface, true);
  return (
    <>
      <input aria-label="Name" />
      <div ref={surface}>
        <button type="button" disabled={disabled}>
          Keep
        </button>
      </div>
    </>
  );
}

const keep = () => screen.getByRole("button", { name: "Keep" });

describe("the next step's focus", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("waits for a step that is still disabled", async () => {
    const { rerender } = render(<Step disabled />);
    expect(document.activeElement).toBe(document.body);

    rerender(<Step />);
    await waitFor(() => {
      expect(document.activeElement).toBe(keep());
    });
  });

  it("leaves the field alone that the user went to meanwhile", async () => {
    const { rerender } = render(<Step disabled />);
    const name = screen.getByRole("textbox", { name: "Name" });
    name.focus();

    rerender(<Step />);
    await waitFor(() => {
      expect(keep()).toHaveProperty("disabled", false);
    });
    expect(document.activeElement).toBe(name);
  });

  it("comes back with a page that another page covered", () => {
    const notices: (() => void)[] = [];
    const resized = () => {
      for (const notify of notices) {
        notify();
      }
    };
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(notify: () => void) {
          notices.push(notify);
        }
        observe = vi.fn<() => void>();
        disconnect = vi.fn<() => void>();
      }
    );
    const height = vi
      .spyOn(HTMLElement.prototype, "offsetHeight", "get")
      .mockReturnValue(40);
    render(<Step />);
    keep().blur();

    resized();
    expect(document.activeElement).toBe(document.body);
    height.mockReturnValue(0);
    resized();
    height.mockReturnValue(40);
    resized();
    expect(document.activeElement).toBe(keep());
  });
});

function Pages({ page }: { page: "form" | "waiting" | "done" }) {
  const surface = useRef<HTMLElement>(null);
  useFocusRecovery(surface);
  return (
    <main ref={surface}>
      {page === "form" ? (
        <button type="button">Generate</button>
      ) : (
        <>
          <h1>Your tileset</h1>
          <footer data-next-step="">
            {page === "done" && <button type="button">Review</button>}
          </footer>
        </>
      )}
    </main>
  );
}

function Form({ optional }: { optional: boolean }) {
  const surface = useRef<HTMLElement>(null);
  useFocusRecovery(surface);
  return (
    <main ref={surface}>
      <h1>New tileset</h1>
      {optional && <button type="button">Use my style</button>}
      <footer data-next-step="">
        <button type="button">Generate</button>
      </footer>
    </main>
  );
}

function Sending({ step }: { step: "form" | "sending" | "done" }) {
  const surface = useRef<HTMLElement>(null);
  useFocusRecovery(surface);
  return (
    <main ref={surface}>
      <h1>Generate</h1>
      <textarea aria-label="Prompt" disabled={step === "sending"} />
      {step === "done" && (
        <p data-next-step="">
          <button type="button">Review candidates</button>
        </p>
      )}
    </main>
  );
}

function Listed({ page }: { page: "detail" | "review" }) {
  const surface = useRef<HTMLElement>(null);
  useFocusRecovery(surface);
  return (
    <main ref={surface}>
      <nav>
        <h1>Jobs</h1>
      </nav>
      <h2>{page === "detail" ? "Guard" : "Compare candidates"}</h2>
      {page === "detail" && <button type="button">Review</button>}
    </main>
  );
}

describe("a press that replaces its own button", () => {
  beforeEach(() => {
    // jsdom has no layout, so every element counts as shown.
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(20);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("follows the page and not the title of the list beside it", async () => {
    const { rerender } = render(<Listed page="detail" />);
    screen.getByRole("button", { name: "Review" }).focus();

    rerender(<Listed page="review" />);
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("heading", { name: "Compare candidates" })
      );
    });
  });

  it("goes on from a field that was off while the form was sent", async () => {
    const { rerender } = render(<Sending step="form" />);
    const prompt = screen.getByRole("textbox", { name: "Prompt" });
    prompt.focus();

    rerender(<Sending step="sending" />);
    await pause(200);
    prompt.blur();
    rerender(<Sending step="done" />);
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Review candidates" })
      );
    });
  });

  it("waits on the page's heading and goes on to the next step", async () => {
    const { rerender } = render(<Pages page="form" />);
    screen.getByRole("button", { name: "Generate" }).focus();

    rerender(<Pages page="waiting" />);
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole("heading"));
    });

    rerender(<Pages page="done" />);
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Review" })
      );
    });
  });

  it("keeps the place of a button that only left its own page", async () => {
    const { rerender } = render(<Form optional />);
    screen.getByRole("button", { name: "Use my style" }).focus();

    rerender(<Form optional={false} />);
    // Longer than the pause the recovery waits.
    await pause(200);
    expect(document.activeElement).toBe(document.body);
  });
});
