import type { LibraryRecord } from "@gameartcraft/contracts";

/** The scale still in an image's pixels, with the size before it: its own
 * scale, or an earlier one followed by edits. */
export function scaledEarlier({ steps }: LibraryRecord) {
  const index = steps.findIndex(
    (step) => step.local?.operation === "integerScale"
  );
  const factor = Number(steps[index]?.local?.parameters.factor);
  // The recipe always starts from the unscaled image; the step after it can be
  // an approved Revision that was scaled already.
  const scaled = steps[index]?.result;
  // A newer pixel grid replaced the scaled pixels.
  const regridded = steps
    .slice(0, Math.max(0, index))
    .some(
      (step) =>
        step.local?.operation === "pixelGrid" ||
        step.local?.operation === "removeIntegerScale"
    );
  return scaled === undefined || !Number.isInteger(factor) || regridded
    ? undefined
    : {
        factor,
        size: { width: scaled.width / factor, height: scaled.height / factor },
      };
}
