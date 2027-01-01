import {
  hdTargetSizeSchema,
  maxPixelGridTargetEdge,
  targetSizeSchema,
} from "@gameartcraft/contracts";
import type { GenerationSettings } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Input } from "@gameartcraft/ui/components/input";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import type { ReactNode } from "react";

import { hdTargetPresets } from "../../../image-viewer/ui/hd-delivery-summary";

export const pixelArtTargetSize = { width: 32, height: 32 } as const;
const pixelSizes = [16, 32, 64, 128].map((size) => ({
  label: String(size),
  size: { width: size, height: size },
}));
const hdSizes = [
  { label: "Source", size: null },
  { label: "2K", size: hdTargetPresets["2k"] },
  { label: "4K", size: hdTargetPresets["4k"] },
];

export function ComposerSegments({
  label,
  options,
  value,
  onChange,
  disabled,
  className,
}: {
  label: string;
  options: readonly { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <ToggleGroup
      aria-label={label}
      className={`composer-segments ${className ?? ""}`}
      value={[value]}
      disabled={disabled}
      onValueChange={([next]) => {
        if (next !== undefined) {
          onChange(next);
        }
      }}
    >
      {options.map((option) => (
        <ToggleGroupItem key={option.value} value={option.value}>
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export function ComposerRow({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="composer-row">
      <span>{label}</span>
      <div>{children}</div>
    </div>
  );
}

export function dimensions(size: GenerationSettings["targetSize"]) {
  if (size === null) {
    return "Source size";
  }
  const edges = [size.width, size.height];
  return edges.map((edge) => (Number.isNaN(edge) ? "?" : edge)).join(" × ");
}

export function aspectRatio(width: number, height: number) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return null;
  }
  let larger = width;
  let divisor = height;
  while (divisor !== 0) {
    [larger, divisor] = [divisor, larger % divisor];
  }
  return `${width / larger}:${height / larger}`;
}

export function GenerationSettingsFields({
  settings,
  onChange,
  disabled,
  artTypeFrom,
  custom,
  onCustomChange,
}: {
  settings: GenerationSettings;
  onChange: (settings: GenerationSettings) => void;
  disabled: boolean;
  /** The Style Profile that decides the art type. */
  artTypeFrom?: string;
  custom: boolean;
  onCustomChange: (custom: boolean) => void;
}) {
  const isPixelArt = settings.artType === "pixelArt";
  const presets = isPixelArt ? pixelSizes : hdSizes;
  const { targetSize } = settings;
  const preset = presets.find(
    ({ size }) =>
      size?.width === targetSize?.width && size?.height === targetSize?.height
  );
  const customSize = custom || preset === undefined;
  const aspect = targetSize && aspectRatio(targetSize.width, targetSize.height);

  return (
    <>
      <ComposerRow label="Art type">
        <ComposerSegments
          label="Art type"
          options={[
            { value: "pixelArt", label: "Pixel art" },
            { value: "hd", label: "HD" },
          ]}
          value={settings.artType}
          disabled={disabled || artTypeFrom !== undefined}
          onChange={(artType) => {
            const pixelArt = artType === "pixelArt";
            onCustomChange(false);
            onChange({
              ...settings,
              artType: pixelArt ? "pixelArt" : "hd",
              grid: pixelArt ? "auto" : "none",
              targetSize: pixelArt ? pixelArtTargetSize : null,
            });
          }}
        />
      </ComposerRow>
      {artTypeFrom !== undefined && (
        <p className="composer-hd-target-note">
          Set by {artTypeFrom}. Turn the style off to change it.
        </p>
      )}
      <ComposerRow label="Target size">
        <ComposerSegments
          label="Target Size"
          options={[
            ...presets.map(({ label }) => ({ value: label, label })),
            { value: "custom", label: "W×H" },
          ]}
          value={customSize ? "custom" : preset.label}
          disabled={disabled}
          onChange={(value) => {
            onCustomChange(value === "custom");
            if (value === "custom") {
              onChange({
                ...settings,
                targetSize: targetSize ?? hdTargetPresets["2k"],
              });
              return;
            }
            const next = presets.find(({ label }) => label === value);
            if (next) {
              onChange({ ...settings, targetSize: next.size });
            }
          }}
        />
      </ComposerRow>
      {customSize && targetSize && (
        <ComposerRow label="Width × height">
          <div className="composer-dimensions">
            {(["width", "height"] as const).map((dimension) => (
              <label key={dimension}>
                <Input
                  aria-label={`Target ${dimension}`}
                  type="number"
                  min={1}
                  max={isPixelArt ? maxPixelGridTargetEdge : 16_384}
                  step={1}
                  disabled={disabled}
                  value={
                    Number.isNaN(targetSize[dimension])
                      ? ""
                      : targetSize[dimension]
                  }
                  onChange={(event) => {
                    onChange({
                      ...settings,
                      targetSize: {
                        ...targetSize,
                        [dimension]: event.target.valueAsNumber,
                      },
                    });
                  }}
                />
                <span aria-hidden="true">
                  {dimension === "width" ? "W" : "H"}
                </span>
              </label>
            ))}
            <output aria-label="Target aspect ratio">{aspect}</output>
          </div>
        </ComposerRow>
      )}
      {isPixelArt && !targetSizeSchema.safeParse(targetSize).success && (
        <p role="alert">
          Pixel art targets must be 1–{maxPixelGridTargetEdge} pixels on each
          side.
        </p>
      )}
      {!isPixelArt && targetSize !== null && (
        <p className="composer-hd-target-note">
          {hdTargetSizeSchema.safeParse(targetSize).success
            ? "Prepare this delivery size from the saved Candidate in Jobs."
            : "Enter a Target Size within the local PNG limit."}
        </p>
      )}
      <ComposerRow label="Background">
        <ComposerSegments
          label="Background"
          options={[
            { value: "transparent", label: "Transparent" },
            { value: "any", label: "Any" },
          ]}
          value={settings.transparentBackground ? "transparent" : "any"}
          disabled={disabled}
          onChange={(value) => {
            onChange({
              ...settings,
              transparentBackground: value === "transparent",
            });
          }}
        />
      </ComposerRow>
    </>
  );
}

export function CandidateCount({
  count,
  onChange,
  onBlur,
  disabled,
}: {
  count: number;
  onChange: (count: number) => void;
  onBlur: () => void;
  disabled: boolean;
}) {
  return (
    <ComposerRow label={<label htmlFor="candidate-count">Candidates</label>}>
      <div className="composer-count">
        <span>1–4</span>
        <div>
          <Button
            type="button"
            variant="ghost"
            aria-label="Fewer candidates"
            disabled={disabled || !(count > 1)}
            onClick={() => {
              onChange(Math.min(4, count - 1));
            }}
          >
            −
          </Button>
          <Input
            id="candidate-count"
            aria-label="Candidate count (1–4)"
            type="number"
            min={1}
            max={4}
            step={1}
            value={Number.isNaN(count) ? "" : count}
            onChange={(event) => {
              onChange(event.target.valueAsNumber);
            }}
            onBlur={onBlur}
            disabled={disabled}
          />
          <Button
            type="button"
            variant="ghost"
            aria-label="More candidates"
            disabled={disabled || count >= 4}
            onClick={() => {
              onChange(Number.isFinite(count) ? Math.max(1, count + 1) : 1);
            }}
          >
            +
          </Button>
        </div>
      </div>
    </ComposerRow>
  );
}
