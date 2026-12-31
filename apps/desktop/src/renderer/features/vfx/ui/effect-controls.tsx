import type { VfxEffect } from "@gameartcraft/contracts";
import { Toggle } from "@gameartcraft/ui/components/toggle";
import { ToggleGroup } from "@gameartcraft/ui/components/toggle-group";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { ReactNode, RefObject } from "react";

import { acceptsShortcuts, clipShortcuts } from "../../../shortcuts";
import { keepsSpace } from "../../animations/ui/clip-editor/clip-keys";
import { TransportButtons } from "../../animations/ui/clip-editor/clip-playback-bar";
import { usePlaybackTicks } from "../../animations/ui/clip-editor/use-clip-clock";
import type { Tone } from "../../editor/ui/workspace/inspector-kit";
import {
  advanceEffect,
  speeds,
  startClock,
  stepFrame,
  togglePlay,
} from "../store/clock";
import type { EffectClock, EffectClockStore } from "../store/clock";
import { effectTimeline, frameRange, framesWith } from "../store/effect";
import type { Timed } from "../store/effect";

/** One pick from a few, in the recessed well of the Paper screens. */
export function Choice<Value extends string>({
  label,
  value,
  options,
  onChange,
  size = "small",
}: {
  label: string;
  value: Value;
  options: readonly (readonly [Value, ReactNode])[];
  onChange: (value: Value) => void;
  size?: "small" | "view" | "job";
}) {
  return (
    <ToggleGroup
      aria-label={label}
      className="vfx-choice"
      data-kind={size}
      value={[value]}
      onValueChange={(next: unknown[]) => {
        const chosen = options.find(([option]) => option === next[0]);
        if (chosen) {
          onChange(chosen[0]);
        }
      }}
    >
      {options.map(([option, name]) => (
        <Toggle key={option} value={option}>
          {name}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}

/** Plays by itself unless motion is unwanted. */
export function useEffectClock(
  surface: RefObject<HTMLElement | null>,
  frames: Timed,
  loops: boolean
) {
  const clock = useCreateStore<EffectClock>(
    startClock(
      !(
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
      )
    )
  );
  const playing = useSelector(clock, (state) => state.playing);
  const { lengthMs } = effectTimeline(frames);
  usePlaybackTicks(playing && frames.length > 0, (elapsed) => {
    // Another tab hides this one and keeps it mounted.
    if (surface.current?.closest("[hidden]")) {
      return;
    }
    clock.setState((state) =>
      advanceEffect(state, elapsed, { lengthMs, loops })
    );
  });
  return clock;
}

/** The index of the frame on screen. Renders again only when it changes. */
export function usePlayedFrame(clock: EffectClockStore, frames: Timed) {
  const { indexAt } = effectTimeline(frames);
  return useSelector(clock, ({ ms }) => indexAt(ms));
}

/** Space plays and pauses, the arrow keys step. */
export function useClockHotkeys(
  clock: EffectClockStore,
  frames: Timed,
  surface: RefObject<HTMLElement | null>
) {
  useHotkeys(
    [
      {
        hotkey: clipShortcuts.play,
        callback: (event) => {
          if (!keepsSpace(event)) {
            event.preventDefault();
            togglePlay(clock, frames);
          }
        },
      },
      {
        hotkey: clipShortcuts.previousCell,
        callback: () => {
          stepFrame(clock, frames, -1);
        },
      },
      {
        hotkey: clipShortcuts.nextCell,
        callback: () => {
          stepFrame(clock, frames, 1);
        },
      },
    ],
    {
      enabled: () => acceptsShortcuts(surface.current),
      ignoreInputs: true,
      ignoreDefaultPrevented: true,
      preventDefault: false,
      conflictBehavior: "allow",
    }
  );
}

export function EffectTransport({
  clock,
  frames,
  note,
}: {
  clock: EffectClockStore;
  frames: Timed;
  note: string;
}) {
  const playing = useSelector(clock, (state) => state.playing);
  const speed = useSelector(clock, (state) => state.speed);
  const { lengthMs, endAt } = effectTimeline(frames);
  const endMs = useSelector(clock, ({ ms }) => endAt(ms));
  return (
    <fieldset className="clip-playback vfx-transport" aria-label="Playback">
      <TransportButtons
        outlined
        playing={playing}
        back={{
          label: "Previous frame",
          run: () => {
            stepFrame(clock, frames, -1);
          },
        }}
        toggle={() => {
          togglePlay(clock, frames);
        }}
        forward={{
          label: "Next frame",
          run: () => {
            stepFrame(clock, frames, 1);
          },
        }}
      />
      <output className="clip-position" aria-live="off" aria-label="Position">
        {endMs} / {lengthMs} ms
      </output>
      <span className="clip-playback-note">{note}</span>
      <Choice
        label="Speed"
        value={String(speed)}
        options={speeds.map(([value, name]) => [String(value), name] as const)}
        onChange={(next) => {
          const chosen = speeds.find(([value]) => String(value) === next);
          if (chosen) {
            clock.setState((state) => ({ ...state, speed: chosen[0] }));
          }
        }}
      />
    </fieldset>
  );
}

export interface StripFrame {
  picture: string | undefined;
  caption: string;
  tone?: Tone | "text";
}

export function FrameStrip({
  title,
  note,
  frames,
  selected,
  onSelect,
}: {
  title: string;
  note: string;
  frames: readonly StripFrame[];
  selected: number;
  onSelect: (index: number) => void;
}) {
  return (
    <section className="vfx-strip" aria-label={title}>
      <header>
        <h2>{title}</h2>
        <span>{note}</span>
      </header>
      <ToggleGroup
        aria-label={`${title}: pick one`}
        className="vfx-cells"
        value={[String(selected)]}
        onValueChange={(next: unknown[]) => {
          onSelect(next.length === 0 ? selected : Number(next[0]));
        }}
      >
        {frames.map(({ picture, caption, tone }, index) => (
          <Toggle
            // oxlint-disable-next-line react/no-array-index-key -- A frame is its place in the sheet.
            key={index}
            value={String(index)}
            className="vfx-cell"
            aria-label={`F${index + 1}, ${caption}`}
          >
            <span className="vfx-cell-picture">
              {picture !== undefined && <img src={picture} alt="" />}
            </span>
            <span className="vfx-cell-text">
              <b>F{index + 1}</b>
              <small data-tone={tone}>{caption}</small>
            </span>
          </Toggle>
        ))}
      </ToggleGroup>
    </section>
  );
}

interface MeasuredRow {
  name: string;
  value: string;
  fine: boolean;
}

/** What to look for before the effect goes into a game: art cut by the frame,
 * and a jump where a loop starts again. */
export function playbackRows({
  frames,
  loopJump,
}: Pick<VfxEffect, "frames" | "loopJump">) {
  const cut = framesWith(frames, ({ touchesEdge }) => touchesEdge);
  const edge: MeasuredRow = {
    name: "Art touching the frame edge",
    value: cut.length === 0 ? "none" : frameRange(cut),
    fine: cut.length === 0,
  };
  const jump: MeasuredRow[] =
    loopJump === null
      ? []
      : [
          {
            name: `Jump from F${frames.length} to F1`,
            value: loopJump ? "visible" : "in step",
            fine: !loopJump,
          },
        ];
  return { edge, jump };
}

/** A check mark, or an exclamation mark for what needs a look. */
export function FactMark({ fine = true }: { fine?: boolean }) {
  return (
    <svg
      className="vfx-mark-icon"
      width="13"
      height="13"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d={fine ? "M5 12.5l4.5 4.5L19 7.5" : "M12 5v9M12 18.5v.5"} />
    </svg>
  );
}

/** One measured fact: a check mark when it is fine, else a warning. */
export function Measured({
  label,
  rows,
}: {
  label: string;
  rows: readonly MeasuredRow[];
}) {
  return (
    <dl className="vfx-measured" aria-label={label}>
      {rows.map(({ name, value, fine }) => (
        <div key={name} data-fine={fine}>
          <dt>
            <FactMark fine={fine} />
            {name}
          </dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
