import { Button } from "@gameartcraft/ui/components/button";
import { Input } from "@gameartcraft/ui/components/input";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@gameartcraft/ui/components/popover";
import { Toggle } from "@gameartcraft/ui/components/toggle";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { Check, ChevronRight } from "lucide-react";
import { useId } from "react";

import { laterPieces, pieceLabel } from "./composer-model";
import type {
  composerPlan,
  defaultDraft,
  KitResolution,
  UiKitComposerTarget,
} from "./composer-model";

const generationTypes = [
  { value: "single", label: "Single image" },
  { value: "kit", label: "UI kit" },
  { value: "effect", label: "Effect" },
] as const;
export type GenerationType = (typeof generationTypes)[number]["value"];

export function UiKitGenerateMode({
  mode,
  onMode,
}: {
  mode: GenerationType;
  onMode: (mode: GenerationType) => void;
}) {
  return (
    <ToggleGroup
      aria-label="Generation type"
      className="ui-kit-compose-modes"
      value={[mode]}
      onValueChange={([next]) => {
        const type = generationTypes.find(({ value }) => value === next);
        if (type && type.value !== mode) {
          onMode(type.value);
        }
      }}
    >
      {generationTypes.map(({ value, label }) => (
        <ToggleGroupItem key={value} value={value}>
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export function KitPiecePicker({
  available,
  disabled,
  initial,
  later,
  onInitialChange,
  onLaterChange,
}: Pick<typeof defaultDraft, "initial" | "later"> & {
  available: ReturnType<typeof composerPlan>["available"];
  disabled: boolean;
  onInitialChange: (value: typeof defaultDraft.initial) => void;
  onLaterChange: (value: typeof defaultDraft.later) => void;
}) {
  const hasButton = initial.includes("ready");
  return (
    <section className="ui-kit-compose-section">
      <div className="ui-kit-compose-piece-heading">
        <h2>Pick the pieces</h2>
        {!initial.includes("other") && (
          <Button
            type="button"
            variant="ghost"
            size="compact"
            disabled={disabled}
            onClick={() => {
              onInitialChange([...initial, "other"]);
            }}
          >
            Add other graphic
          </Button>
        )}
      </div>
      <fieldset className="ui-kit-compose-piece-picks" aria-label="Pieces">
        {available
          .filter(({ piece }) => piece !== "other" || initial.includes(piece))
          .map(({ piece, label, width, height }) => (
            <Toggle
              aria-label={label}
              className="ui-kit-compose-piece"
              disabled={disabled}
              key={piece}
              onPressedChange={(pressed) => {
                onInitialChange(
                  pressed
                    ? [...initial, piece]
                    : initial.filter((item) => item !== piece)
                );
              }}
              pressed={initial.includes(piece)}
            >
              <span
                className="ui-kit-compose-piece-shape"
                data-piece={piece}
                aria-hidden="true"
              >
                <span />
              </span>
              <strong>{label}</strong>
              <span className="ui-kit-compose-dimensions">
                {width} × {height} px
              </span>
            </Toggle>
          ))}
      </fieldset>
      <span className="ui-kit-compose-small">Button states</span>
      <fieldset
        className="ui-kit-compose-state-picks"
        aria-label="Button states"
      >
        <span className="ui-kit-compose-state" data-selected={hasButton}>
          {hasButton && <Check aria-hidden="true" className="size-3" />}
          Ready
        </span>
        {laterPieces.map((piece) => {
          const selected = hasButton && later.includes(piece);
          return (
            <Toggle
              className="ui-kit-compose-state"
              data-selected={selected}
              disabled={disabled || !hasButton}
              key={piece}
              onPressedChange={(pressed) => {
                onLaterChange(
                  pressed
                    ? [...later, piece]
                    : later.filter((item) => item !== piece)
                );
              }}
              pressed={selected}
            >
              {selected && <Check aria-hidden="true" className="size-3" />}
              {pieceLabel[piece]}
            </Toggle>
          );
        })}
      </fieldset>
    </section>
  );
}

export function KitResolutionPicker({
  disabled,
  value,
  onChange,
}: {
  disabled: boolean;
  value: KitResolution;
  onChange: (value: KitResolution) => void;
}) {
  return (
    <div className="ui-kit-compose-row">
      <span>Resolution</span>
      <ToggleGroup
        aria-label="Resolution"
        className="ui-kit-compose-resolution"
        disabled={disabled}
        value={[value]}
        onValueChange={([next]) => {
          if (next === "compact" || next === "detailed") {
            onChange(next);
          }
        }}
      >
        <ToggleGroupItem value="compact">Compact</ToggleGroupItem>
        <ToggleGroupItem value="detailed">Detailed</ToggleGroupItem>
      </ToggleGroup>
    </div>
  );
}

export function KitCandidateCount({
  count,
  disabled,
  label,
  onChange,
}: {
  count: number;
  disabled: boolean;
  label: string;
  onChange: (count: number) => void;
}) {
  const id = useId();
  return (
    <div className="ui-kit-compose-row">
      <label htmlFor={id}>{label}</label>
      <div className="ui-kit-compose-count">
        <Button
          aria-label="Fewer candidates"
          disabled={disabled || !(count > 1)}
          onClick={() => {
            onChange(Math.min(4, Math.ceil(count) - 1));
          }}
          type="button"
          variant="ghost"
        >
          −
        </Button>
        <Input
          disabled={disabled}
          id={id}
          max={4}
          min={1}
          onChange={(event) => {
            onChange(event.target.valueAsNumber);
          }}
          step={1}
          type="number"
          value={Number.isNaN(count) ? "" : count}
        />
        <Button
          aria-label="More candidates"
          disabled={disabled || count >= 4}
          onClick={() => {
            onChange(
              Number.isNaN(count) ? 1 : Math.max(1, Math.floor(count) + 1)
            );
          }}
          type="button"
          variant="ghost"
        >
          +
        </Button>
      </div>
    </div>
  );
}

export function KitTargetCard({
  target,
  onChangeTarget,
}: {
  target: UiKitComposerTarget;
  onChangeTarget?: () => void;
}) {
  const { width, height } = target.reference;
  return (
    <div className="ui-kit-compose-reference-card ui-kit-compose-target">
      <span className="ui-kit-compose-missing-icon" aria-hidden="true" />
      <div>
        <strong>Only {pieceLabel[target.piece]}</strong>
        <span className="ui-kit-compose-small">
          {target.name} · Button · {width} × {height} px
        </span>
      </div>
      {onChangeTarget && (
        <Button
          className="ui-kit-compose-change"
          onClick={onChangeTarget}
          size="sm"
          type="button"
          variant="link"
        >
          Change
        </Button>
      )}
    </div>
  );
}

export function KitReference({
  reference,
}: {
  reference: UiKitComposerTarget["reference"];
}) {
  return (
    <section className="ui-kit-compose-section">
      <h2>Follows</h2>
      <div className="ui-kit-compose-reference-card">
        {reference.src !== undefined && <img alt="" src={reference.src} />}
        <div>
          <strong>{reference.name}</strong>
          <span className="ui-kit-compose-small">Same outline and frame</span>
        </div>
      </div>
    </section>
  );
}

export function KitRequestDetails({
  target,
  plan,
  count,
}: {
  target?: UiKitComposerTarget;
  plan: ReturnType<typeof composerPlan>;
  count: number;
}) {
  const pieces = target
    ? [target.piece]
    : plan.pieces.map(({ piece }) => piece);
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            className="ui-kit-compose-disclosure"
            size="sm"
            type="button"
            variant="ghost"
          />
        }
      >
        What’s sent <ChevronRight aria-hidden="true" className="size-3" />
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        className="ui-kit-compose-request-details"
      >
        <PopoverTitle>What’s sent</PopoverTitle>
        {pieces.length ? (
          <ul>
            {pieces.map((piece) => (
              <li key={piece}>
                {pieceLabel[piece]} · {count || "—"}{" "}
                {count === 1 ? "candidate" : "candidates"}
              </li>
            ))}
          </ul>
        ) : (
          <p>Pick the pieces to generate.</p>
        )}
        <p>
          Each request asks for one text-free picture with a transparent
          background.
        </p>
        {target && <p>Includes the approved Ready image as a reference.</p>}
        {!target && plan.later.length > 0 && (
          <p>
            {plan.later.map((piece) => pieceLabel[piece]).join(" and ")} can
            follow after you approve Ready.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
