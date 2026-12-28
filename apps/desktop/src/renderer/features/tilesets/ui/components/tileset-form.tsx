import { maxPixelGridTargetEdge } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Input } from "@gameartcraft/ui/components/input";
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
import { Textarea } from "@gameartcraft/ui/components/textarea";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useId } from "react";

import {
  ComposerRow,
  ComposerSegments,
} from "../../../generation/ui/components/generation-settings-fields";
import buildHills from "../../assets/build-hills.png";
import buildThin from "../../assets/build-thin.png";
import { buildTiles } from "../tileset-models";
import type {
  PlatformBuild,
  StyleOption,
  SubmitState,
  TilesetDraft,
  TileSizeChoice,
} from "../tileset-models";
import { counted } from "../tileset-text";
import { KindPicker } from "./kind-picker";
import { PictureView } from "./tile-art";

type Output = TilesetDraft["output"];

/** The edge of one tile in pixels, or null while the typed size can't be used. */
function draftTileEdge({ tileSize, customSize }: Output) {
  const edge = Number(tileSize === "custom" ? customSize : tileSize);
  return Number.isInteger(edge) && edge >= 1 && edge <= maxPixelGridTargetEdge
    ? edge
    : null;
}

/** The first thing the draft still needs before Generate turns on. */
function missingInput({ kind, platform, texture, output }: TilesetDraft) {
  if (kind === "platform" && platform.surface.trim() === "") {
    return "Describe the surface to turn on Generate.";
  }
  if (kind === "platform" && platform.inside.trim() === "") {
    return "Describe the inside to turn on Generate.";
  }
  if (kind === "texture" && texture.ground.trim() === "") {
    return "Describe the ground to turn on Generate.";
  }
  return draftTileEdge(output) === null
    ? `Enter a tile size from 1 to ${maxPixelGridTargetEdge}.`
    : undefined;
}

function Material({
  name,
  value,
  placeholder,
  disabled,
  onChange,
}: {
  name: "Surface" | "Inside";
  value: string;
  placeholder: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="tilesets-material" data-material={name.toLowerCase()}>
      <i aria-hidden="true" />
      <span>{name}</span>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </label>
  );
}

const builds: readonly {
  id: PlatformBuild;
  name: string;
  rule: string;
  src: string;
}[] = [
  {
    id: "hills",
    name: "Hills and caves",
    rule: "Ground is 2 tiles thick or more",
    src: buildHills,
  },
  {
    id: "thin",
    name: "Hills, caves and thin pieces",
    rule: "Also 1-tile ledges and pillars",
    src: buildThin,
  },
];

function BuildOptions({
  value,
  disabled,
  onChange,
}: {
  value: PlatformBuild;
  disabled: boolean;
  onChange: (build: PlatformBuild) => void;
}) {
  const titleId = useId();
  return (
    <section className="tilesets-section tilesets-build">
      <h3 id={titleId}>What will you build?</h3>
      <ToggleGroup
        aria-labelledby={titleId}
        orientation="vertical"
        className="tilesets-builds"
        value={[value]}
        disabled={disabled}
        onValueChange={([next]) => {
          const picked = builds.find(({ id }) => id === next);
          if (picked !== undefined) {
            onChange(picked.id);
          }
        }}
      >
        {builds.map(({ id, name, rule, src }) => (
          <ToggleGroupItem key={id} value={id}>
            <PictureView
              picture={{ src, width: 256, height: 192, scale: 0.28125 }}
              width={72}
              height={54}
            />
            <span>
              <strong>{name}</strong> <span>{rule}</span>
            </span>{" "}
            <b>{buildTiles[id]} tiles</b>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p>
        {value === "thin"
          ? "Sends the same number of requests."
          : "You can add thin pieces later, with no new request."}
      </p>
    </section>
  );
}

const sizes = [
  { value: "16", label: "16" },
  { value: "32", label: "32" },
  { value: "64", label: "64" },
  { value: "128", label: "128" },
  { value: "custom", label: "Custom" },
] as const satisfies readonly { value: TileSizeChoice; label: string }[];
const counts = ([1, 2, 3, 4] as const).map((count) => ({
  count,
  value: String(count),
  label: String(count),
}));

function OutputRows({
  output,
  styles,
  disabled,
  onChange,
}: {
  output: Output;
  styles: readonly StyleOption[];
  disabled: boolean;
  onChange: (output: Output) => void;
}) {
  const id = useId();
  return (
    <>
      <ComposerRow label="Tile size">
        <ComposerSegments
          label="Tile size"
          options={sizes}
          value={output.tileSize}
          disabled={disabled}
          onChange={(next) => {
            const picked = sizes.find(({ value }) => value === next);
            if (picked !== undefined) {
              onChange({ ...output, tileSize: picked.value });
            }
          }}
        />
      </ComposerRow>
      {output.tileSize === "custom" && (
        <ComposerRow label={<label htmlFor={`${id}-size`}>Custom size</label>}>
          <span className="tilesets-custom-size">
            <Input
              id={`${id}-size`}
              inputMode="numeric"
              value={output.customSize}
              disabled={disabled}
              aria-invalid={draftTileEdge(output) === null || undefined}
              onChange={(event) => {
                onChange({ ...output, customSize: event.target.value });
              }}
            />
            px square
          </span>
        </ComposerRow>
      )}
      <ComposerRow label="Art type">
        <ComposerSegments
          label="Art type"
          options={[
            { value: "pixelArt", label: "Pixel art" },
            { value: "hd", label: "HD" },
          ]}
          value={output.artType}
          disabled={disabled}
          onChange={(next) => {
            onChange({ ...output, artType: next === "hd" ? "hd" : "pixelArt" });
          }}
        />
      </ComposerRow>
      <ComposerRow label={<label htmlFor={`${id}-style`}>Style</label>}>
        <NativeSelect
          id={`${id}-style`}
          value={output.styleId}
          disabled={disabled}
          onChange={(event) => {
            onChange({ ...output, styleId: event.target.value });
          }}
        >
          {styles.map((style) => (
            <NativeSelectOption key={style.id} value={style.id}>
              {style.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </ComposerRow>
      <ComposerRow label="Candidates">
        <ComposerSegments
          label="Candidates"
          options={counts}
          value={String(output.candidates)}
          disabled={disabled}
          onChange={(next) => {
            const picked = counts.find(({ value }) => value === next);
            if (picked !== undefined) {
              onChange({ ...output, candidates: picked.count });
            }
          }}
        />
      </ComposerRow>
    </>
  );
}

/** What one request asks for, in the words the summary uses. */
function draftSummary({ kind, platform, output }: TilesetDraft) {
  const edge = draftTileEdge(output) ?? "?";
  const texture = kind === "texture";
  const tiles = texture ? 1 : buildTiles[platform.build];
  return [
    "Draft",
    counted(output.candidates, "request"),
    texture ? "New texture" : "New platform tileset",
    output.artType === "hd" ? "HD" : "Pixel art",
    `${counted(tiles, "tile")}, ${edge} × ${edge} local`,
    texture ? "No transparent pixels" : "Transparent background",
  ].join(" · ");
}

function WhatIsSent({ draft, style }: { draft: TilesetDraft; style?: string }) {
  const texts =
    draft.kind === "texture"
      ? [["Ground", draft.texture.ground]]
      : [
          ["Surface", draft.platform.surface],
          ["Inside", draft.platform.inside],
        ];
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size={null}
            className="tilesets-sent"
          />
        }
      >
        What&apos;s sent ›
      </PopoverTrigger>
      <PopoverContent side="top" align="end" className="tilesets-sent-panel">
        <PopoverTitle>Sent to Codex</PopoverTitle>
        <dl>
          {texts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value === "" ? "Not written yet" : value}</dd>
            </div>
          ))}
          {style !== undefined && (
            <div>
              <dt>Style</dt>
              <dd>{style}</dd>
            </div>
          )}
          <div>
            <dt>Each request</dt>
            <dd>Makes 1 candidate</dd>
          </div>
        </dl>
        <p>The tiles are cut and checked on this Mac.</p>
      </PopoverContent>
    </Popover>
  );
}

function SubmitBlock({
  draft,
  style,
  submit,
  blocked,
  error,
}: {
  draft: TilesetDraft;
  style?: string;
  submit: SubmitState;
  blocked?: string;
  error?: string;
}) {
  const noteId = useId();
  const { candidates } = draft.output;
  const texture = draft.kind === "texture";
  const sending = submit.state === "sending";
  const note = texture
    ? "Runs in the background. Seams are matched on this Mac."
    : "Runs in the background. Results appear here to review.";
  return (
    <footer className="tilesets-submit">
      <p>{draftSummary(draft)}</p>
      <div>
        <strong>
          {candidates === 1 ? "1 request" : `${candidates} separate requests`}
        </strong>
        <WhatIsSent draft={draft} style={style} />
      </div>
      <Button
        type="submit"
        className="tilesets-button"
        disabled={blocked !== undefined || sending}
        focusableWhenDisabled
        aria-describedby={noteId}
      >
        {sending
          ? "Starting…"
          : `Generate ${counted(candidates, texture ? "texture" : "tileset")}`}
      </Button>
      {error !== undefined && <p role="alert">{error}</p>}
      <p id={noteId} data-blocked={blocked !== undefined || undefined}>
        {blocked ?? note}
        {submit.state === "blocked" && submit.openConnection && (
          <>
            {" "}
            <Button
              type="button"
              variant="link"
              size={null}
              onClick={() => {
                submit.openConnection?.();
              }}
            >
              AI Connection
            </Button>
          </>
        )}
      </p>
    </footer>
  );
}

/** The new tileset form. The caller owns the draft. */
export function TilesetForm({
  draft,
  styles,
  submit,
  error,
  onChange,
  onSubmit,
}: {
  draft: TilesetDraft;
  styles: readonly StyleOption[];
  submit: SubmitState;
  /** Why the last send failed. */
  error?: string;
  onChange: (draft: TilesetDraft) => void;
  onSubmit: () => void;
}) {
  const groundId = useId();
  const disabled = submit.state === "sending";
  const blocked =
    submit.state === "blocked" ? submit.reason : missingInput(draft);
  const { platform, texture } = draft;
  const rows = (
    <OutputRows
      output={draft.output}
      styles={styles}
      disabled={disabled}
      onChange={(output) => {
        onChange({ ...draft, output });
      }}
    />
  );
  return (
    <form
      className="tilesets-form"
      aria-label="New tileset"
      onSubmit={(event) => {
        event.preventDefault();
        // Enter in a field reaches here while the button is off.
        if (blocked === undefined && !disabled) {
          onSubmit();
        }
      }}
    >
      <div className="tilesets-form-scroll">
        <div className="tilesets-kind-section">
          <KindPicker
            value={draft.kind}
            disabled={disabled}
            onChange={(kind) => {
              onChange({ ...draft, kind });
            }}
          />
        </div>
        {draft.kind === "platform" ? (
          <>
            <div className="tilesets-section tilesets-materials">
              <Material
                name="Surface"
                value={platform.surface}
                placeholder="What you walk on"
                disabled={disabled}
                onChange={(surface) => {
                  onChange({ ...draft, platform: { ...platform, surface } });
                }}
              />
              <Material
                name="Inside"
                value={platform.inside}
                placeholder="What the ground is made of"
                disabled={disabled}
                onChange={(inside) => {
                  onChange({ ...draft, platform: { ...platform, inside } });
                }}
              />
            </div>
            <BuildOptions
              value={platform.build}
              disabled={disabled}
              onChange={(build) => {
                onChange({ ...draft, platform: { ...platform, build } });
              }}
            />
            <div className="tilesets-section tilesets-output">{rows}</div>
          </>
        ) : (
          <>
            <div className="tilesets-section tilesets-describe">
              <label htmlFor={groundId}>Describe the ground</label>
              <Textarea
                id={groundId}
                value={texture.ground}
                placeholder="Grass, sand, snow, stone floor…"
                disabled={disabled}
                onChange={(event) => {
                  onChange({
                    ...draft,
                    texture: { ...texture, ground: event.target.value },
                  });
                }}
              />
            </div>
            <div className="tilesets-section tilesets-output">
              <ComposerRow label="Repeats">
                <ComposerSegments
                  label="Repeats"
                  options={[
                    { value: "every", label: "Every side" },
                    { value: "sideways", label: "Sideways only" },
                  ]}
                  value={texture.repeats}
                  disabled={disabled}
                  onChange={(next) => {
                    onChange({
                      ...draft,
                      texture: {
                        ...texture,
                        repeats: next === "sideways" ? "sideways" : "every",
                      },
                    });
                  }}
                />
              </ComposerRow>
              {rows}
            </div>
          </>
        )}
      </div>
      <SubmitBlock
        draft={draft}
        style={styles.find(({ id }) => id === draft.output.styleId)?.label}
        submit={submit}
        blocked={blocked}
        error={error}
      />
    </form>
  );
}
