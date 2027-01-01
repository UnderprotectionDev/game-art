import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";

const generationTypes = [
  { value: "single", label: "Image" },
  { value: "animation", label: "Animation" },
  { value: "kit", label: "UI kit" },
  { value: "effect", label: "Effect" },
] as const;
export type GenerationType = (typeof generationTypes)[number]["value"];

/** The same bar above every form, so changing the type never moves it. */
export function GenerationTypes({
  type,
  onType,
}: {
  /** Left out over a request that came from a character. */
  type?: GenerationType;
  onType: (type: GenerationType) => void;
}) {
  return (
    <div className="generation-types">
      <ToggleGroup
        aria-label="Generation type"
        value={type === undefined ? [] : [type]}
        onValueChange={([next]) => {
          const picked = generationTypes.find(({ value }) => value === next);
          if (picked && picked.value !== type) {
            onType(picked.value);
          }
        }}
      >
        {generationTypes.map(({ value, label }) => (
          <ToggleGroupItem key={value} value={value}>
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
