import { clipFrameLongestMs } from "@gameartcraft/contracts";
import type { ClipFrame } from "@gameartcraft/contracts";
import { useForm, useSelector } from "@tanstack/react-form";

import {
  useClipEditor,
  useClipPlayback,
  useClipState,
} from "./clip-editor-env";

/** Why a typed duration can't be applied, or nothing when it can. */
export function durationProblem(text: string) {
  const ms = Number(text.trim());
  if (text.trim() === "" || !Number.isFinite(ms) || ms < 1) {
    return "Type 1 ms or more.";
  }
  if (ms > clipFrameLongestMs) {
    return `Type ${clipFrameLongestMs} ms or less.`;
  }
  return Number.isInteger(ms) ? undefined : "Type whole ms.";
}

/** The duration on screen: the one under the pointer or on its way to the
 * core, otherwise the frame's own. */
export function useShownDuration(frame: ClipFrame | undefined) {
  const { pending } = useClipEditor();
  const resize = useClipState((state) => state.resize);
  if (frame !== undefined && resize?.frame === frame.id) {
    return resize.durationMs;
  }
  return pending?.type === "setDuration" && pending.frame === frame?.id
    ? pending.durationMs
    : (frame?.durationMs ?? 1);
}

/** The typed duration of the selected frame. The inspector edits it and
 * approval waits while it is invalid. It is a new form for every frame and
 * whenever the field leaves the screen, so typed text never outlives it. */
export function useDurationForm() {
  const { selected, playing } = useClipPlayback();
  const editing = useClipState(
    ({ mode, approving }) => mode === "timeline" && !approving
  );
  const frame = editing && !playing ? selected : undefined;
  return useForm({
    formId: `clip-duration-${frame?.id ?? "closed"}`,
    defaultValues: { duration: String(useShownDuration(frame)) },
  });
}
export type DurationForm = ReturnType<typeof useDurationForm>;

export function useInvalidDuration(form: DurationForm) {
  return useSelector(
    form.store,
    ({ values }) => durationProblem(values.duration) !== undefined
  );
}
