import {
  PROMPT_MAX_UTF16_UNITS,
  vfxTargetSizes,
} from "@gameartcraft/contracts";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@gameartcraft/ui/components/popover";
import { Textarea } from "@gameartcraft/ui/components/textarea";
import { ChevronDown } from "lucide-react";
import { useId } from "react";
import type { ReactNode } from "react";

import { RecentPrompts } from "../../../generation/ui/components/recent-prompts";
import { fallbackText } from "./background";
import { sentParts } from "./effect-draft";
import type { EffectDraft } from "./effect-draft";
import { Segments } from "./segments";
import type { EffectForm } from "./use-effect-form";

const starts = [
  { value: "text", label: "Text only" },
  { value: "reference", label: "From reference" },
  {
    value: "edit",
    label: "AI edit",
    unavailable: "AI edit is not available for effects.",
  },
] as const;
const effects = [
  { value: "aura", label: "Aura" },
  { value: "cast", label: "Cast" },
  { value: "impact", label: "Impact" },
  { value: "projectile", label: "Projectile" },
] as const;
/** A cast or a hit ends in a game, an aura or a projectile goes on. */
const usualPlays = {
  aura: "loop",
  cast: "once",
  impact: "once",
  projectile: "loop",
} as const;
const plays = [
  { value: "loop", label: "Loop" },
  { value: "once", label: "Once" },
] as const;
const numbered = <Value extends number>(values: readonly Value[]) =>
  values.map((value) => ({ value, label: String(value) }));
const frameCounts = numbered([4, 6, 8]);
const sizes = numbered(vfxTargetSizes);
const counts = numbered([1, 2, 3, 4]);

const headingClass =
  "text-label text-workbench-text leading-[17px] font-semibold";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-label text-workbench-muted-text leading-[17px]">
        {label}
      </span>
      {children}
    </div>
  );
}

function Prompt({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const full = value.length >= PROMPT_MAX_UTF16_UNITS;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={headingClass}>
        Describe it
      </label>
      <div className="border-pixel-edge bg-workbench-preview shadow-recessed rounded-card focus-within:ring-workbench-focus flex flex-col gap-2 border px-3 py-2.5 focus-within:ring-2">
        <Textarea
          aria-required="true"
          id={id}
          value={value}
          disabled={disabled}
          maxLength={PROMPT_MAX_UTF16_UNITS}
          placeholder="Describe the spell you want…"
          onChange={(event) => {
            onChange(event.target.value);
          }}
          className="text-data max-h-[168px] min-h-[63px] resize-none rounded-none border-0 bg-transparent p-0 leading-[21px] shadow-none hover:bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 disabled:bg-transparent"
        />
        <span className="text-caption text-workbench-label-text text-right font-mono leading-4">
          {full && "Limit reached · "}
          {value.length} / {PROMPT_MAX_UTF16_UNITS}
        </span>
      </div>
    </div>
  );
}

export function EffectRail({
  form,
  draft,
  prompts,
  fallback,
  disabled,
}: {
  form: EffectForm;
  draft: EffectDraft;
  prompts: readonly string[];
  fallback?: string;
  disabled: boolean;
}) {
  const divider = (
    <hr className="border-workbench-border m-0 h-0 border-0 border-t" />
  );
  return (
    <div className="flex min-h-0 flex-1 [scrollbar-width:thin] flex-col gap-4 overflow-y-auto px-5 pt-[18px] pb-2 max-[850px]:flex-none">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading-compact text-workbench-text leading-[26px] font-semibold">
          Generate
        </h2>
        {prompts.length > 0 && (
          <RecentPrompts
            prompts={prompts}
            disabled={disabled}
            className="text-label text-workbench-muted-text h-auto gap-2 px-0 pb-0 leading-[17px] font-normal [&_svg:not([class*='size-'])]:size-3"
            onPick={(prompt) => {
              form.setFieldValue("prompt", prompt);
            }}
          />
        )}
      </div>
      <div className="flex flex-col gap-[9px]">
        <h3 className={headingClass}>Start from</h3>
        <Segments
          label="Start from"
          wide
          options={starts}
          value={draft.mode}
          disabled={disabled}
          onChange={(mode) => {
            if (mode !== "edit") {
              form.setFieldValue("mode", mode);
            }
          }}
        />
        <p className="text-label text-workbench-muted-text leading-[18px]">
          {draft.mode === "text"
            ? "Codex draws the whole spell from your words."
            : "The references stay unchanged."}
        </p>
      </div>
      <Prompt
        value={draft.prompt}
        disabled={disabled}
        onChange={(prompt) => {
          form.setFieldValue("prompt", prompt);
        }}
      />
      {divider}
      <div className="flex flex-col gap-[11px]">
        <h3 className={headingClass}>Effect</h3>
        <Segments
          label="Effect"
          wide
          small
          options={effects}
          value={draft.effect}
          disabled={disabled}
          onChange={(effect) => {
            form.setFieldValue("effect", effect);
            form.setFieldValue("plays", usualPlays[effect]);
          }}
        />
        <Row label="Plays">
          <Segments
            label="Plays"
            options={plays}
            value={draft.plays}
            disabled={disabled}
            onChange={(value) => {
              form.setFieldValue("plays", value);
            }}
          />
        </Row>
        <Row label="Frames">
          <Segments
            label="Frames"
            options={frameCounts}
            value={draft.frames}
            disabled={disabled}
            onChange={(frames) => {
              form.setFieldValue("frames", frames);
            }}
          />
        </Row>
      </div>
      {divider}
      <div className="flex flex-col gap-[11px]">
        <h3 className={headingClass}>Output</h3>
        <Row label="Target Size">
          <Segments
            label="Target Size"
            options={sizes}
            value={draft.size}
            disabled={disabled}
            onChange={(size) => {
              form.setFieldValue("size", size);
            }}
          />
        </Row>
        <Row label="Candidates">
          <Segments
            label="Candidates"
            options={counts}
            value={draft.count}
            disabled={disabled}
            onChange={(count) => {
              form.setFieldValue("count", count);
            }}
          />
        </Row>
        <Row label="Background">
          <Popover>
            <PopoverTrigger className="text-label text-workbench-text focus-visible:ring-workbench-focus rounded-tag flex items-center gap-1.5 leading-[17px] font-semibold outline-none focus-visible:ring-2">
              Auto, transparent
              <ChevronDown
                size={12}
                aria-hidden="true"
                className="text-workbench-label-text"
              />
            </PopoverTrigger>
            <PopoverContent align="end" className="gap-1.5">
              <PopoverTitle>Background</PopoverTitle>
              <PopoverDescription>
                {fallbackText(fallback, sentParts(draft).length)} That color is
                taken out on this device.
              </PopoverDescription>
            </PopoverContent>
          </Popover>
        </Row>
      </div>
    </div>
  );
}
