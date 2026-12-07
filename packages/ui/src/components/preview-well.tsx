/** A recessed frame for a bounded raster preview. */
function PreviewWell({ src, alt }: { src: string; alt: string }) {
  return (
    <div
      data-slot="preview-well"
      className="rounded-card bg-workbench-preview shadow-recessed flex min-h-40 items-center justify-center overflow-hidden p-3"
    >
      <img src={src} alt={alt} className="h-40 max-w-full object-contain" />
    </div>
  );
}

export { PreviewWell };
