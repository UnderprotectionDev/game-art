import type { HdResizeRecipe, LibraryRecord } from "@gameartcraft/contracts";

export const hdTargetPresets = {
  "2k": { width: 2048, height: 2048 },
  "4k": { width: 3840, height: 2160 },
} as const;

type Size = HdResizeRecipe["targetSize"];
export type HdDelivery = NonNullable<LibraryRecord["hdDelivery"]>;

export function hdDeliveryOf(record?: LibraryRecord) {
  return record?.hdDelivery;
}

export function sizeLabel({ width, height }: Size) {
  return `${width} × ${height} px`;
}

export function sameSize(a: Size, b: Size) {
  return a.width === b.width && a.height === b.height;
}

export function HdDeliverySummary({ recipe }: { recipe: HdResizeRecipe }) {
  const { sourceSize, inputSize, targetSize, fittedSize, fit } = recipe;
  const enlarged =
    fittedSize.width > inputSize.width || fittedSize.height > inputSize.height;
  const framed = !sameSize(fittedSize, targetSize);
  let operation = "Original sampling";
  if (enlarged) {
    operation = "Local upscale · Classical resampling";
  } else if (!sameSize(inputSize, fittedSize)) {
    operation = "Local resampling";
  }
  return (
    <div className="text-caption space-y-1">
      <p>{operation}</p>
      {framed &&
        (fit === "contain" ? (
          <p>
            Artwork {sizeLabel(fittedSize)} centered in {sizeLabel(targetSize)}{" "}
            with transparent padding
          </p>
        ) : (
          <p>
            Center crop: {sizeLabel(targetSize)} within {sizeLabel(fittedSize)}
          </p>
        ))}
      {!sameSize(sourceSize, inputSize) && (
        <p>Preparation input {sizeLabel(inputSize)}</p>
      )}
    </div>
  );
}
