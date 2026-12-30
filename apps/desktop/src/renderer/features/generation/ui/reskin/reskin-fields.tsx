import type { Palette } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@gameartcraft/ui/components/popover";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import type { ComposerReference } from "../components/generation-reference";
import { ComposerRow } from "../components/generation-settings-fields";
import type { ReskinSource } from "./use-reskin-source";

export function ReskinFacts({
  name,
  frames,
  source,
  palette,
  paletteControl,
}: {
  name?: string;
  frames?: number;
  source?: Pick<NonNullable<ReskinSource["selected"]>, "character" | "clip">;
  palette?: Palette;
  paletteControl: ReactNode;
}) {
  return (
    <>
      <section className="composer-section reskin-output-facts">
        <h3>Output</h3>
        <ComposerRow label="Clip">
          <strong>{name ?? "Choose a source"}</strong>
        </ComposerRow>
        <ComposerRow label="Frames">
          <strong>
            {frames ?? "—"}
            {source?.character !== undefined &&
            source.clip.active.frames === frames
              ? `, from ${source.character}`
              : ""}
          </strong>
        </ComposerRow>
        <ComposerRow label="Frame size">
          <code>64 × 64</code>
        </ComposerRow>
        <ComposerRow label="Palette Lock">
          {palette ? (
            <span className="composer-swatches" aria-label={palette.name}>
              {palette.colors.map((color) => (
                <i key={color} style={{ backgroundColor: color }} />
              ))}
            </span>
          ) : (
            <span>From character</span>
          )}
        </ComposerRow>
      </section>
      <section className="composer-section composer-direction">
        <h3>Art direction</h3>
        {paletteControl}
      </section>
    </>
  );
}

export function ReskinSent({
  reference,
  source,
  send,
  frame,
  images,
}: {
  reference?: ComposerReference;
  source: ReskinSource;
  send: "both" | "character" | "motion";
  frame: number;
  images: number;
}) {
  return (
    <>
      <strong>
        1 request, {images} {images === 1 ? "image" : "images"}
      </strong>
      <Popover>
        <PopoverTrigger
          render={
            <Button type="button" variant="ghost" className="composer-link" />
          }
        >
          What&apos;s sent <ChevronRight size={13} />
        </PopoverTrigger>
        <PopoverContent
          side="right"
          align="end"
          className="composer-capabilities"
        >
          <PopoverTitle>Sent with your description</PopoverTitle>
          <ul>
            {send !== "motion" && (
              <li data-active="true">
                <span>Character · {reference?.name}</span>
                <span>{reference?.detail}</span>
              </li>
            )}
            {send !== "character" && (
              <li data-active="true">
                <span>
                  Motion · {source.selected?.name}, frame {frame}
                </span>
                <span>
                  {source.track?.revision && `R${source.track.revision.number}`}
                </span>
              </li>
            )}
          </ul>
        </PopoverContent>
      </Popover>
    </>
  );
}
