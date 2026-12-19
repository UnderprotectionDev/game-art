import { DirectionallyAwareHeader } from "@/features/product/ui/components/directionally-aware-header/directionally-aware-header";

const ROWS = Array.from({ length: 12 }, (_, index) => `Row ${index + 1}`);

export default function DirectionallyAwareHeaderLab() {
  return (
    <div className="relative">
      <DirectionallyAwareHeader
        className="h-20 bg-neutral-200 text-neutral-950"
        position="sticky"
      >
        Header
      </DirectionallyAwareHeader>
      <div className="min-h-[200vh] space-y-4 border border-dashed border-neutral-800 p-6">
        {ROWS.map((row) => (
          <p className="text-neutral-500" key={row}>
            {row} · Lorem ipsum dolor sit amet, consectetur adipiscing elit.
          </p>
        ))}
      </div>
    </div>
  );
}
