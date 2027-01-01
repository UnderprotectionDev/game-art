import type { Palette, StyleProfile } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@gameartcraft/ui/components/popover";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import type { ComposerReference } from "../components/generation-reference";
import {
  ComposerRow,
  dimensions,
} from "../components/generation-settings-fields";
import type { ReskinSource } from "./use-reskin-source";

export function ReskinFacts({
  name,
  frames,
  source,
  size,
  palette,
  paletteControl,
  profile,
  profileId,
  disabled,
  onProfile,
}: {
  name?: string;
  frames?: number;
  source?: Pick<NonNullable<ReskinSource["selected"]>, "character" | "clip">;
  size: { width: number; height: number };
  palette?: Palette;
  paletteControl?: ReactNode;
  profile?: StyleProfile;
  profileId?: string;
  disabled: boolean;
  onProfile: (id: string | undefined) => void;
}) {
  return (
    <>
      <section className="composer-section reskin-output-facts">
        <h2>Output</h2>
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
          <code>{dimensions(size)}</code>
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
        <h2>Art direction</h2>
        <ComposerRow
          label={<label htmlFor="reskin-style-profile">Style Profile</label>}
        >
          <NativeSelect
            id="reskin-style-profile"
            value={profileId ?? ""}
            disabled={disabled}
            onChange={(event) => {
              onProfile(event.target.value || undefined);
            }}
          >
            <NativeSelectOption value="">Off</NativeSelectOption>
            {profile && (
              <NativeSelectOption value={profile.id}>
                {profile.name}
              </NativeSelectOption>
            )}
            {profileId !== undefined && profileId !== profile?.id && (
              <NativeSelectOption value={profileId}>
                Unavailable profile
              </NativeSelectOption>
            )}
          </NativeSelect>
        </ComposerRow>
        {profileId !== undefined && profileId !== profile?.id && (
          <p role="alert">
            Selected Style Profile unavailable. Choose Off or a saved profile.
          </p>
        )}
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
  profile,
}: {
  reference?: ComposerReference;
  source: ReskinSource;
  send: "both" | "character" | "motion";
  frame: number;
  images: number;
  profile?: StyleProfile | null;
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
            {profile && (
              <li data-active="true">
                <span>Style Profile · {profile.name}</span>
                <span>
                  {profile.paletteId === null ? "Rules" : "Rules and palette"}
                  {profile.reference && " · image not sent"}
                </span>
              </li>
            )}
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
