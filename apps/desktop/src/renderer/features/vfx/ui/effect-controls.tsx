import { Toggle } from "@gameartcraft/ui/components/toggle";
import { ToggleGroup } from "@gameartcraft/ui/components/toggle-group";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { ReactNode, RefObject } from "react";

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
import { clipLength, frameAt } from "../store/effect";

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

type Frames = readonly { durationMs: number }[];

/** Plays by itself unless motion is unwanted. */
export function useEffectClock(
  surface: RefObject<HTMLElement | null>,
  frames: Frames,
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
  usePlaybackTicks(playing && frames.length > 0, (elapsed) => {
    // Another tab hides this one and keeps it mounted.
    if (surface.current?.closest("[hidden]")) {
      return;
    }
    clock.setState((state) =>
      advanceEffect(state, elapsed, { lengthMs: clipLength(frames), loops })
    );
  });
  return clock;
}

/** The index of the frame on screen. Renders again only when it changes. */
export function usePlayedFrame(clock: EffectClockStore, frames: Frames) {
  return useSelector(clock, ({ ms }) => frameAt(frames, ms).index);
}

export function EffectTransport({
  clock,
  frames,
  note,
}: {
  clock: EffectClockStore;
  frames: Frames;
  note: string;
}) {
  const playing = useSelector(clock, (state) => state.playing);
  const speed = useSelector(clock, (state) => state.speed);
  const endMs = useSelector(clock, ({ ms }) => frameAt(frames, ms).endMs);
  return (
    <fieldset className="clip-playback vfx-transport" aria-label="Playback">
      <TransportButtons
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
        {endMs} / {clipLength(frames)} ms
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
  tone?: Tone;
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

/** One measured fact: a check mark when it is fine, else a warning. */
export function Measured({
  label,
  rows,
}: {
  label: string;
  rows: readonly {
    name: string;
    value: string;
    fine: boolean;
  }[];
}) {
  return (
    <dl className="vfx-measured" aria-label={label}>
      {rows.map(({ name, value, fine }) => (
        <div key={name} data-fine={fine}>
          <dt>
            <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d={fine ? "M5 12.5l4.5 4.5L19 7.5" : "M12 5v9M12 18.5v.5"}
              />
            </svg>
            {name}
          </dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
