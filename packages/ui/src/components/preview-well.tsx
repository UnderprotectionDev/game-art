import { cn } from "../lib/utils";

/** A recessed frame for a bounded raster preview. */
function PreviewWell({
  src,
  alt,
  showTransparency = false,
}: {
  src: string;
  alt: string;
  showTransparency?: boolean;
}) {
  return (
    <div
      data-slot="preview-well"
      className="rounded-card bg-workbench-preview shadow-recessed flex min-h-40 items-center justify-center overflow-hidden p-3"
    >
      <img
        src={src}
        alt={alt}
        className={cn(
          "h-40 max-w-full object-contain",
          showTransparency &&
            "bg-[repeating-conic-gradient(var(--color-canvas-checker-dark-alt)_0%_25%,var(--color-canvas-checker-dark)_0%_50%)] bg-[length:16px_16px]"
        )}
      />
    </div>
  );
}

export { PreviewWell };
