import { useEffect, useRef } from "react";

/** Focuses a screen's main control once, as soon as it can take focus. */
export function useFirstFocus(ready = true) {
  const control = useRef<HTMLButtonElement>(null);
  const done = useRef(false);
  useEffect(() => {
    if (ready && !done.current) {
      done.current = true;
      control.current?.focus({ preventScroll: true });
    }
  }, [ready]);
  return control;
}
