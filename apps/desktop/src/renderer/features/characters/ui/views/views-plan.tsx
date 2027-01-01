import type { CarriedItem, Facing, ViewPlan } from "@gameartcraft/contracts";
import { cameraAngleSchema } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Input } from "@gameartcraft/ui/components/input";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { PlusIcon, XIcon } from "lucide-react";
import { Fragment } from "react";

import { cameraWords, carriedLabel, facingWords, sideWord } from "./view-words";
import { CameraDrawing } from "./views-camera";
import { Compass } from "./views-compass";

const itemLimit = 4;
const itemNameLimit = 24;

/** The items while they are typed; a row keeps its id when others leave. */
export interface PlanDraft {
  camera: ViewPlan["camera"];
  equipment: readonly (CarriedItem & { id: string })[];
}

export function planDraft(plan: ViewPlan): PlanDraft {
  return {
    camera: plan.camera,
    equipment: plan.equipment.map((carried, index) => ({
      ...carried,
      id: `${index}`,
    })),
  };
}

export function draftPlan({ camera, equipment }: PlanDraft): ViewPlan {
  return {
    camera,
    equipment: equipment.map(({ item, held, side }) => ({
      item: item.trim(),
      held,
      side,
    })),
  };
}

export const hasUnnamedItem = ({ equipment }: ViewPlan) =>
  equipment.some(({ item }) => item === "");

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <ToggleGroup
      className="views-choice"
      aria-label={label}
      value={[value]}
      onValueChange={(next: unknown[]) => {
        const picked = options.find(([id]) => id === next[0]);
        if (picked !== undefined) {
          onChange(picked[0]);
        }
      }}
    >
      {options.map(([id, name]) => (
        <ToggleGroupItem key={id} value={id}>
          {name}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export function FacingCard({
  facing,
  onFacing,
}: {
  facing: Facing;
  onFacing: (facing: Facing) => void;
}) {
  return (
    <section className="views-card" aria-label="Facing">
      <div className="views-card-row">
        <span>Facing</span>
        <strong>{facingWords[facing].name}</strong>
      </div>
      <Compass
        label="Show a direction"
        selected={[facing]}
        onToggle={onFacing}
      />
    </section>
  );
}

export function CameraCard({
  camera,
  onCamera,
}: {
  camera: ViewPlan["camera"];
  /** Left out once the camera is settled. */
  onCamera?: (camera: ViewPlan["camera"]) => void;
}) {
  return (
    <section className="views-card" aria-label="Camera">
      <div className="views-card-row">
        <span>Camera</span>
        <strong>{cameraWords[camera]}</strong>
      </div>
      <CameraDrawing camera={camera} />
      {onCamera && (
        <Choice
          label="Camera angle"
          value={camera}
          options={cameraAngleSchema.options.map(
            (angle) => [angle, cameraWords[angle]] as const
          )}
          onChange={onCamera}
        />
      )}
    </section>
  );
}

export function EquipmentCard({
  equipment,
}: {
  equipment: ViewPlan["equipment"];
}) {
  return equipment.length === 0 ? null : (
    <section className="views-card views-equipment" aria-label="Equipment">
      <dl>
        {equipment.map((carried, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- Settled items keep their places.
          <Fragment key={index}>
            <dt>{carriedLabel(carried)}</dt>
            <dd>{sideWord(carried.side)}</dd>
          </Fragment>
        ))}
      </dl>
    </section>
  );
}

const holds = [
  ["hand", "Hand"],
  ["arm", "Arm"],
] as const;
const sides = [
  ["left", "Left"],
  ["right", "Right"],
] as const;

export function EquipmentEditor({
  equipment,
  onEquipment,
}: {
  equipment: PlanDraft["equipment"];
  onEquipment: (equipment: PlanDraft["equipment"]) => void;
}) {
  const change = (id: string, next: Partial<CarriedItem>) => {
    onEquipment(
      equipment.map((carried) =>
        carried.id === id ? { ...carried, ...next } : carried
      )
    );
  };
  return (
    <section className="views-card views-equipment" aria-label="Equipment">
      <div className="views-card-row">
        <span>Carries</span>
        {equipment.length === 0 && <strong>Nothing</strong>}
      </div>
      <p>
        Add what sits on one side, like a sword. Left and right are the
        character’s own.
      </p>
      {equipment.map(({ id, item, held, side }, index) => {
        const name = item.trim() || `item ${index + 1}`;
        return (
          <fieldset key={id} aria-label={`Item ${index + 1}`}>
            <Input
              size="compact"
              aria-label={`Item ${index + 1} name`}
              placeholder="e.g. Sword"
              // oxlint-disable-next-line jsx-a11y/no-autofocus -- Adding an item opens this field.
              autoFocus={item === ""}
              maxLength={itemNameLimit}
              value={item}
              onChange={(event) => {
                change(id, { item: event.currentTarget.value });
              }}
            />
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remove ${name}`}
              onClick={() => {
                onEquipment(equipment.filter((other) => other.id !== id));
              }}
            >
              <XIcon />
            </Button>
            <Choice
              label={`Where ${name} is held`}
              value={held}
              options={holds}
              onChange={(next) => {
                change(id, { held: next });
              }}
            />
            <Choice
              label={`Side of ${name}`}
              value={side}
              options={sides}
              onChange={(next) => {
                change(id, { side: next });
              }}
            />
          </fieldset>
        );
      })}
      {equipment.length < itemLimit && (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            onEquipment([
              ...equipment,
              {
                id: crypto.randomUUID(),
                item: "",
                held: "hand",
                side: "right",
              },
            ]);
          }}
        >
          <PlusIcon />
          Add item
        </Button>
      )}
    </section>
  );
}
