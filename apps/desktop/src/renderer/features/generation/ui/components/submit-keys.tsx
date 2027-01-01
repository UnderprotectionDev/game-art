import { useFormatForDisplay } from "@tanstack/react-hotkeys";

import { referenceShortcuts } from "../../../../shortcuts";

/** The keys that send a form, on its button while it can be sent. */
export function SubmitKeys({ shown }: { shown: boolean }) {
  const display = useFormatForDisplay();
  return shown ? (
    <kbd aria-hidden="true">{display(referenceShortcuts.generate)}</kbd>
  ) : null;
}
