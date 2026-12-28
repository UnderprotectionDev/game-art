import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@gameartcraft/ui/components/collapsible";
import { Input } from "@gameartcraft/ui/components/input";
import { useId, useState } from "react";
import type { ComponentProps, ReactNode } from "react";

import { TilesetsButton } from "../components/controls";
import { PictureView } from "../components/tile-art";
import type { Picture } from "../tileset-models";
import type { TerrainTone } from "./terrain-frame";
import { anotherSeed, readSeed } from "./terrain-joins";
import { firstSeed } from "./terrain-layout";

/** A texture is shown as if its tile were this wide. */
const usualTile = 64;

/** The upper left corner of a texture. */
export function TextureThumb({
  picture,
  size,
  zoom = 1,
}: {
  picture?: Picture;
  size: number;
  zoom?: number;
}) {
  return picture === undefined ? (
    <span
      aria-hidden="true"
      className="terrain-thumb"
      style={{ width: size, height: size }}
    />
  ) : (
    <PictureView
      picture={{ ...picture, scale: (usualTile * zoom) / picture.width }}
      width={size}
      height={size}
      className="terrain-thumb"
    />
  );
}

export function TerrainPanel({
  title,
  badge,
  tone = "muted",
  children,
}: {
  title: string;
  badge?: string;
  tone?: TerrainTone;
  children: ReactNode;
}) {
  return (
    <section className="terrain-panel" aria-label={title}>
      <header>
        <h3>{title}</h3>
        {badge !== undefined && <span data-tone={tone}>{badge}</span>}
      </header>
      {children}
    </section>
  );
}

export function TerrainSection({
  overline,
  note,
  children,
}: {
  overline?: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <div className="terrain-section">
      {overline !== undefined && (
        <header>
          <h4>{overline}</h4>
          {note !== undefined && <span>{note}</span>}
        </header>
      )}
      {children}
    </div>
  );
}

export interface TerrainFact {
  label: string;
  value: string;
  tone?: TerrainTone | "text";
  /** The whole value, when the shown one is shortened. */
  title?: string;
}

export function TerrainFacts({ facts }: { facts: readonly TerrainFact[] }) {
  return (
    <dl className="terrain-facts">
      {facts.map(({ label, value, tone = "text", title }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd data-tone={tone} title={title}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export interface SourceRowModel {
  name: string;
  note: string;
  path: string;
  picture?: Picture;
}

function SourceText({ name, note, picture }: SourceRowModel) {
  return (
    <>
      <TextureThumb picture={picture} size={40} />
      <span>
        <strong>{name}</strong>
        <span>{note}</span>
      </span>
    </>
  );
}

/** One of the two textures. With `facts` it opens to show where it stands. */
export function SourceRow({
  facts,
  startsOpen = false,
  ...source
}: SourceRowModel & {
  facts?: readonly TerrainFact[];
  startsOpen?: boolean;
}) {
  if (facts === undefined) {
    return (
      <div className="terrain-source" title={source.path}>
        <SourceText {...source} />
      </div>
    );
  }
  return (
    <Collapsible defaultOpen={startsOpen}>
      <CollapsibleTrigger className="terrain-source" title={source.path}>
        <SourceText {...source} />
        <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
          <path d="M5 9l7 7 7-7" />
        </svg>
      </CollapsibleTrigger>
      <CollapsibleContent className="terrain-source-facts">
        <TerrainFacts facts={facts} />
      </CollapsibleContent>
    </Collapsible>
  );
}

function SeedField({
  seed,
  onSeed,
}: {
  seed: number;
  onSeed: (seed: number) => void;
}) {
  const id = useId();
  const [typed, setTyped] = useState(String(seed));
  return (
    <label className="terrain-seed" htmlFor={id}>
      <span>Seed</span>
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        maxLength={3}
        value={typed}
        title="A number from 1 to 999"
        onChange={({ target }) => {
          setTyped(target.value);
        }}
        onBlur={() => {
          const next = readSeed(typed);
          if (next === undefined) {
            setTyped(String(seed));
          } else if (next !== seed) {
            onSeed(next);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}

/** Picks the sample ground by its number. */
export function SeedRow({
  seed,
  onSeed,
}: {
  seed: number;
  onSeed: (seed: number) => void;
}) {
  return (
    <div className="terrain-row">
      <SeedField key={seed} seed={seed} onSeed={onSeed} />
      <TilesetsButton
        size="small"
        onClick={() => {
          onSeed(anotherSeed(seed));
        }}
      >
        Shuffle
      </TilesetsButton>
    </div>
  );
}

export function SampleLayout(props: ComponentProps<typeof SeedRow>) {
  return (
    <TerrainSection overline="Sample layout" note="Same number, same ground">
      <SeedRow {...props} />
    </TerrainSection>
  );
}

export function ResetSeed({
  seed,
  onSeed,
}: {
  seed: number;
  onSeed: (seed: number) => void;
}) {
  return (
    <TilesetsButton
      size="small"
      disabledReason={
        seed === firstSeed ? "This is the first ground already." : undefined
      }
      onClick={() => {
        onSeed(firstSeed);
      }}
    >
      Reset
    </TilesetsButton>
  );
}
