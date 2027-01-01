import { formatForAria, useHotkey } from "@tanstack/react-hotkeys";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { useEffect } from "react";
import type { RefObject } from "react";

export { workspaceShortcuts } from "@gameartcraft/contracts";

/** The value of `aria-keyshortcuts`. `useFormatForAria` subscribes each caller
 * to every registration and re-runs all `enabled` checks on each change, which
 * stalls the editor for hundreds of milliseconds. */
export function ariaShortcut(hotkey: Hotkey) {
  // oxlint-disable-next-line typescript/no-deprecated -- See above.
  return formatForAria(hotkey);
}

export const editorShortcuts = {
  undo: "Mod+Z",
  redo: "Mod+Shift+Z",
  zoomIn: "=",
  zoomInShifted: "+",
  zoomOut: "-",
  fit: "0",
  actual: "1",
  before: "B",
  split: "\\",
  back: "Escape",
} as const;

export const clipShortcuts = {
  play: "Space",
  earlier: "Alt+ArrowLeft",
  later: "Alt+ArrowRight",
  previousCell: "ArrowLeft",
  nextCell: "ArrowRight",
} as const;

export const toolShortcuts = {
  inspect: "V",
  grid: "G",
  scale: "S",
  hd: "S",
  cutout: "C",
  alpha: "A",
  palette: "P",
  eraser: "E",
  variant: "R",
  nineSlice: "N",
} as const;

export const libraryShortcuts = {
  next: "ArrowRight",
  below: "ArrowDown",
  open: "Enter",
} as const;

export const referenceShortcuts = {
  generate: "Mod+Enter",
  yes: "Y",
  no: "N",
} as const;

export const saveShortcut = "Mod+S";

const openLayer =
  '[data-open]:is([role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"])';

/** An open dialog or menu owns the keyboard, and hidden workspaces keep their
 * state without listening. A panel left open in one of them owns nothing. */
export function acceptsShortcuts(surface: Element | null) {
  return (
    surface !== null &&
    surface.closest("[hidden], [inert]") === null &&
    [...document.querySelectorAll(openLayer)].every(
      (layer) => layer.closest("[hidden]") !== null
    )
  );
}

const placeholder = "data-focus-placeholder";

/** The pressed button is gone, or its page is covered by another one. A page
 * heading that only holds the focus until a step is ready counts as lost. */
export function focusIsLost() {
  const focused = document.activeElement;
  return (
    focused === null ||
    focused === document.body ||
    focused.hasAttribute(placeholder) ||
    focused.closest("[hidden]") !== null
  );
}

const shownIn = <T extends HTMLElement>(
  surface: HTMLElement,
  selector: string
) =>
  [...surface.querySelectorAll<T>(selector)].filter(
    (element) => element.offsetHeight > 0 && acceptsShortcuts(element)
  );

/** A list beside the page keeps its own title while the page changes. */
const inPage = (heading: HTMLElement) => heading.closest("nav, aside") === null;

function pageHeading(surface: HTMLElement): HTMLElement | undefined {
  return ["h1", "h2"]
    .map((level) => shownIn(surface, level).find(inPage))
    .find((heading) => heading !== undefined);
}

const nextSteps = (surface: HTMLElement) =>
  shownIn(surface, "[data-next-step]").flatMap((element) => {
    const button = element.matches("button")
      ? element
      : element.querySelector("button");
    return button?.matches(":enabled") === true ? [button] : [];
  });

function holdFocus(heading: HTMLElement) {
  if (!heading.hasAttribute("tabindex")) {
    heading.tabIndex = -1;
  }
  heading.setAttribute(placeholder, "");
  heading.addEventListener(
    "blur",
    () => {
      heading.removeAttribute(placeholder);
    },
    { once: true }
  );
  heading.focus({ preventScroll: true });
}

/** A press often replaces the button that was pressed, and the keyboard would
 * start over at the top of the window. The focus goes on to the step marked
 * `data-next-step` that took its place, or waits on the heading of the page
 * that did. Pages that place it themselves go first, and a button that only
 * left its own page leaves the keyboard where it stood. */
export function useFocusRecovery(surface: RefObject<HTMLElement | null>) {
  useEffect(() => {
    let last: {
      element: Element;
      heading?: HTMLElement;
      words?: string | null;
      steps: readonly HTMLElement[];
      /** A form that sends turns its fields off, and they lose the focus. */
      turnedOff: boolean;
    } | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const remember = ({ target }: FocusEvent) => {
      const page = surface.current;
      if (target instanceof Element && page !== null) {
        const heading = pageHeading(page);
        last = {
          element: target,
          heading,
          words: heading?.textContent,
          steps: nextSteps(page),
          turnedOff: false,
        };
      }
    };
    // A click on empty space leaves its button in place, and loses nothing.
    const isGone = () =>
      last !== null &&
      focusIsLost() &&
      (last.turnedOff ||
        !last.element.isConnected ||
        last.element.hasAttribute(placeholder) ||
        last.element.closest("[hidden]") !== null);
    const recover = () => {
      timer = undefined;
      const page = surface.current;
      if (page === null || last === null || !isGone()) {
        return;
      }
      const heading = pageHeading(page);
      const turned =
        heading !== last.heading || heading?.textContent !== last.words;
      const known = turned ? [] : last.steps;
      const step = nextSteps(page).find((button) => !known.includes(button));
      if (step) {
        step.focus();
      } else if (turned && heading) {
        holdFocus(heading);
      }
    };
    const changes = new MutationObserver(() => {
      if (last?.element.matches(":disabled, [data-disabled]") === true) {
        last.turnedOff = true;
      }
      if (timer === undefined && isGone()) {
        timer = setTimeout(recover, 120);
      }
    });
    document.addEventListener("focusin", remember);
    changes.observe(document.body, {
      attributeFilter: ["hidden", "disabled"],
      childList: true,
      subtree: true,
    });
    return () => {
      clearTimeout(timer);
      changes.disconnect();
      document.removeEventListener("focusin", remember);
    };
  }, [surface]);
}

/** Focuses the next step once it is ready, so Enter goes on. The button of the
 * step before it is gone after a press and the focus would be lost. A step
 * that still loads its picture is disabled, and gets the focus when it can. A
 * page that stays mounted while another one covers it asks again when it is
 * shown. */
export function useNextStepFocus(
  surface: RefObject<HTMLElement | null>,
  ready: boolean
) {
  useEffect(() => {
    const step = surface.current;
    const focusStep = () => {
      const button = step?.querySelector("button");
      const enabled = button?.matches(":disabled") === false;
      if (enabled && focusIsLost() && acceptsShortcuts(step)) {
        button.focus();
      }
      return enabled;
    };
    const changes = new MutationObserver(() => {
      if (focusStep()) {
        changes.disconnect();
      }
    });
    const ask = () => {
      changes.disconnect();
      if (step && !focusStep()) {
        changes.observe(step, {
          attributeFilter: ["disabled"],
          childList: true,
          subtree: true,
        });
      }
    };
    let wasShown = step !== null && step.offsetHeight > 0;
    const shown =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(() => {
            const isShown = step !== null && step.offsetHeight > 0;
            if (isShown && !wasShown) {
              ask();
            }
            wasShown = isShown;
          });
    if (ready && step) {
      ask();
      shown?.observe(step);
    }
    return () => {
      changes.disconnect();
      shown?.disconnect();
    };
  }, [ready, surface]);
}

/** Presses the save button on screen that names the shortcut, if it can save. */
export function useSaveShortcut() {
  useHotkey(
    saveShortcut,
    () => {
      const buttons = document.querySelectorAll<HTMLButtonElement>(
        `button[aria-keyshortcuts="${ariaShortcut(saveShortcut)}"]`
      );
      [...buttons]
        .find(
          (button) =>
            acceptsShortcuts(button) &&
            button.matches(':not(:disabled, [aria-disabled="true"])')
        )
        ?.click();
    },
    { ignoreInputs: false }
  );
}

const submitButton = 'button[type="submit"][aria-keyshortcuts]';

/** Sends a form from any of its fields, when its submit button names the
 * shortcut. A form that can't be sent yet moves to its first empty field. */
export function useSubmitShortcut(form: RefObject<HTMLFormElement | null>) {
  useHotkey(
    referenceShortcuts.generate,
    () => {
      const button = form.current?.querySelector(submitButton);
      if (button?.matches(':not(:disabled, [aria-disabled="true"])') === true) {
        form.current?.requestSubmit();
        return;
      }
      const required =
        form.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
          ':is(input, textarea)[aria-required="true"]:not(:disabled)'
        ) ?? [];
      [...required].find(({ value }) => value.trim() === "")?.focus();
    },
    {
      enabled: () =>
        acceptsShortcuts(form.current) &&
        form.current?.querySelector(submitButton) !== null,
      ignoreInputs: false,
      // Hidden forms register it too, and do not listen.
      conflictBehavior: "allow",
    }
  );
}
