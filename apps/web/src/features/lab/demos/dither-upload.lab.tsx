import DitherUploadPreview from "@/features/product/ui/components/uicapsule/dither-upload/preview";

export default function DitherUploadLab() {
  return (
    // uicapsule.com preview frame: 750x861. The preview's <main> is h-dvh; size it to the frame.
    // `!` on padding: the app's unlayered `main { padding }` rule would otherwise win over p-4.
    <div className="h-[861px] w-full max-w-[750px] overflow-hidden rounded-[10px] [&>main]:h-full [&>main]:p-4!">
      <DitherUploadPreview />
    </div>
  );
}
