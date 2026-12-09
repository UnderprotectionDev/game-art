import type { GenerationSettings } from "@gameartcraft/contracts";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";

export const pixelArtTargetSize = { width: 32, height: 32 } as const;

export function GenerationSettingsFields({
  settings,
  onChange,
  disabled,
  fixedArtType = false,
}: {
  settings: GenerationSettings;
  onChange: (settings: GenerationSettings) => void;
  disabled: boolean;
  fixedArtType?: boolean;
}) {
  const isPixelArt = settings.artType === "pixelArt";
  return (
    <div className="grid gap-3 @xs:grid-cols-2">
      <Field className="min-w-0">
        <FieldLabel htmlFor="generation-art-type">Art type</FieldLabel>
        <NativeSelect
          id="generation-art-type"
          value={settings.artType}
          disabled={disabled || fixedArtType}
          onChange={(event) => {
            const pixelArt = event.target.value === "pixelArt";
            onChange({
              ...settings,
              artType: pixelArt ? "pixelArt" : "hd",
              grid: pixelArt ? "auto" : "none",
              targetSize: pixelArt ? { ...pixelArtTargetSize } : null,
            });
          }}
        >
          <NativeSelectOption value="pixelArt">Pixel art</NativeSelectOption>
          <NativeSelectOption value="hd">HD</NativeSelectOption>
        </NativeSelect>
      </Field>
      <Field className="min-w-0">
        <FieldLabel htmlFor="generation-background">Background</FieldLabel>
        <NativeSelect
          id="generation-background"
          disabled={disabled}
          value={settings.transparentBackground ? "transparent" : "any"}
          onChange={(event) => {
            onChange({
              ...settings,
              transparentBackground: event.target.value === "transparent",
            });
          }}
        >
          <NativeSelectOption value="transparent">
            Request transparency
          </NativeSelectOption>
          <NativeSelectOption value="any">
            No background preference
          </NativeSelectOption>
        </NativeSelect>
      </Field>
      <p className="text-caption text-workbench-muted-text @xs:col-span-2">
        Actual alpha is verified on the Source.
      </p>
      {!isPixelArt && (
        <Field className="@xs:col-span-2">
          <FieldLabel htmlFor="generation-target-mode">Target Size</FieldLabel>
          <NativeSelect
            id="generation-target-mode"
            value={settings.targetSize ? "custom" : "source"}
            disabled={disabled}
            onChange={(event) => {
              onChange({
                ...settings,
                targetSize:
                  event.target.value === "source"
                    ? null
                    : { width: 2048, height: 2048 },
              });
            }}
          >
            <NativeSelectOption value="source">
              Keep Source size
            </NativeSelectOption>
            <NativeSelectOption value="custom">
              Custom local size
            </NativeSelectOption>
          </NativeSelect>
        </Field>
      )}
      {settings.targetSize && (
        <div className="grid grid-cols-2 gap-2 @xs:col-span-2">
          {(["width", "height"] as const).map((dimension) => (
            <Field key={dimension}>
              <FieldLabel htmlFor={`generation-target-${dimension}`}>
                Target {dimension}
              </FieldLabel>
              <Input
                id={`generation-target-${dimension}`}
                type="number"
                min={1}
                max={4_294_967_295}
                step={1}
                disabled={disabled}
                value={
                  Number.isNaN(settings.targetSize?.[dimension])
                    ? ""
                    : settings.targetSize?.[dimension]
                }
                onChange={(event) => {
                  if (settings.targetSize) {
                    onChange({
                      ...settings,
                      targetSize: {
                        ...settings.targetSize,
                        [dimension]: event.target.valueAsNumber,
                      },
                    });
                  }
                }}
              />
            </Field>
          ))}
        </div>
      )}
      <p className="text-caption text-workbench-muted-text @xs:col-span-2">
        Target Size is a local preparation goal, not the AI Source resolution.
      </p>
      {isPixelArt && (
        <Field className="@xs:col-span-2">
          <FieldLabel htmlFor="generation-grid">Pixel grid</FieldLabel>
          <NativeSelect
            id="generation-grid"
            value={settings.grid}
            disabled={disabled}
            onChange={(event) => {
              onChange({
                ...settings,
                grid: event.target.value === "auto" ? "auto" : "none",
              });
            }}
          >
            <NativeSelectOption value="auto">
              Automatic local correction
            </NativeSelectOption>
            <NativeSelectOption value="none">
              No grid correction
            </NativeSelectOption>
          </NativeSelect>
        </Field>
      )}
    </div>
  );
}
