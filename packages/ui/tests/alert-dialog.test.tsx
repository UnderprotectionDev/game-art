// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { createRef, StrictMode } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogTitle,
} from "../src/components/alert-dialog";

describe(AlertDialogContent, () => {
  it("cleans up the previous popup ref when it changes and clears the new ref on unmount", () => {
    const release = vi.fn<() => void>();
    const attach = vi.fn<(node: HTMLDivElement | null) => () => void>(
      () => release
    );
    const replacement = createRef<HTMLDivElement>();
    const dialog = (ref: typeof attach | typeof replacement) => (
      <StrictMode>
        <AlertDialog open>
          <AlertDialogContent ref={ref}>
            <AlertDialogTitle>Discard changes?</AlertDialogTitle>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
          </AlertDialogContent>
        </AlertDialog>
      </StrictMode>
    );
    const view = render(dialog(attach));
    expect(attach).toHaveBeenCalledWith(expect.any(HTMLDivElement));
    view.rerender(dialog(replacement));
    expect(release).toHaveBeenCalledTimes(attach.mock.calls.length);
    expect(replacement.current).toBeInstanceOf(HTMLDivElement);
    view.unmount();
    expect(replacement.current).toBeNull();
  });
});
