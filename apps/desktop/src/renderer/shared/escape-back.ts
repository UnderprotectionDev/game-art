import { useEffect, useEffectEvent } from "react";

/** Whether Escape belongs to the shown screen, not a field or portaled layer. */
function escapesScreen(
  screen: string,
  target: EventTarget | null,
  fromFields: boolean
) {
  if (!(target instanceof Element)) {
    return false;
  }
  // A control the new screen hid keeps the focus until the next frame.
  const shown =
    target === document.body || target.closest("[hidden]") !== null
      ? document.querySelector(screen)
      : target.closest(screen);
  return (
    shown !== null &&
    shown.closest("[hidden]") === null &&
    (fromFields ||
      target.closest("input, textarea, select, [contenteditable]") === null)
  );
}

/** Escape leaves the screen this selector names. A screen that works like a
 * dialog also leaves from its fields. */
export function useEscapeBack(
  screen: string,
  onBack: () => void,
  fromFields = false
) {
  const back = useEffectEvent(onBack);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        !escapesScreen(screen, event.target, fromFields)
      ) {
        return;
      }
      event.preventDefault();
      back();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [screen, fromFields]);
}
