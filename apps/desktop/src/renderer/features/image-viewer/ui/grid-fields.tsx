import type { ApplyPixelGridInput } from "@gameartcraft/contracts";
import { Checkbox } from "@gameartcraft/ui/components/checkbox";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import { useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/store";
import { useId } from "react";

import type { GridSettings } from "../store/grid-settings";

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  disabled,
  step,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  min: number;
  max: number;
  disabled: boolean;
  step: number;
}) {
  const id = useId();
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type="number"
        step={step}
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </Field>
  );
}

export function GridMeasurementFields({
  store,
  width,
  height,
  disabled,
  onChange,
}: {
  store: Store<GridSettings>;
  width: number;
  height: number;
  disabled: boolean;
  onChange?: () => void;
}) {
  const grid = useSelector(store);
  const manualId = useId();
  const update = <Key extends keyof GridSettings>(
    key: Key,
    value: GridSettings[Key]
  ) => {
    onChange?.();
    store.setState((last) => ({ ...last, [key]: value }));
  };
  const gridField = (
    key: "pitchX" | "pitchY" | "phaseX" | "phaseY",
    label: string,
    min: number,
    max: number
  ) => (
    <NumberField
      label={label}
      step={0.25}
      value={grid[key]}
      min={min}
      max={max}
      disabled={disabled}
      onChange={(value) => {
        update(key, value);
      }}
    />
  );
  return (
    <>
      <Field orientation="horizontal">
        <Checkbox
          id={manualId}
          checked={grid.manual}
          disabled={disabled}
          onCheckedChange={(value) => {
            update("manual", value);
          }}
        />
        <FieldLabel htmlFor={manualId}>Manual grid</FieldLabel>
      </Field>
      {grid.manual && (
        <div className="grid grid-cols-2 gap-2">
          {gridField("pitchX", "Grid pitch X", 1, width)}
          {gridField("pitchY", "Grid pitch Y", 1, height)}
          {gridField(
            "phaseX",
            "Grid phase X",
            0,
            Math.max(0, Number(grid.pitchX) - 0.25)
          )}
          {gridField(
            "phaseY",
            "Grid phase Y",
            0,
            Math.max(0, Number(grid.pitchY) - 0.25)
          )}
          <p className="text-caption col-span-2">
            Enter the grid phase or drag the grid overlay.
          </p>
        </div>
      )}
    </>
  );
}

export function GridFitField({
  value,
  disabled,
  onChange,
}: {
  value: ApplyPixelGridInput["fit"];
  disabled: boolean;
  onChange: (value: ApplyPixelGridInput["fit"]) => void;
}) {
  const id = useId();
  return (
    <Field>
      <FieldLabel htmlFor={id}>Aspect fit</FieldLabel>
      <NativeSelect
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.value === "crop" ? "crop" : "pad");
        }}
      >
        <NativeSelectOption value="pad">Pad — transparent</NativeSelectOption>
        <NativeSelectOption value="crop">
          Crop — may cut silhouette
        </NativeSelectOption>
      </NativeSelect>
    </Field>
  );
}
