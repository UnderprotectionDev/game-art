import { StackedOutlineText } from "@/features/product/ui/components/stacked-outline-text";

export default function StackedOutlineTextLab() {
  return (
    // uselayouts.com preview: 1000px-tall black stage, the component fills it.
    <div className="h-[1000px] w-full bg-black">
      <StackedOutlineText text="LMNO" />
    </div>
  );
}
