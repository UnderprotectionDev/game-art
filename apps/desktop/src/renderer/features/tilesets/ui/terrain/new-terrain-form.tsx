import { Button } from "@gameartcraft/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@gameartcraft/ui/components/select";
import { useId } from "react";

import { ariaShortcut, referenceShortcuts } from "../../../../shortcuts";
import { SubmitKeys } from "../../../generation/ui/components/submit-keys";
import { TilesetsButton } from "../components/controls";
import { CheckList } from "../components/inspector-parts";
import { PictureView, repeated } from "../components/tile-art";
import type { Picture, TilesetDraft } from "../tileset-models";
import { fileText, pickTexture, tileText } from "./new-terrain-model";
import type { ListedTexture, NewTerrainModel } from "./new-terrain-model";

/** Pixels of a picture on screen, and how much of it the field shows. */
const shownTile = 64;
const field = 40;

function Art({ picture, cover }: { picture?: Picture; cover?: string }) {
  if (picture === undefined && cover === undefined) {
    return <span className="terrain-new-no-art" aria-hidden="true" />;
  }
  return (
    <PictureView
      picture={
        picture
          ? repeated(picture, shownTile)
          : { src: cover ?? "", width: shownTile, height: shownTile }
      }
      width={field}
      height={field}
    />
  );
}

function TextureText({ texture }: { texture: ListedTexture }) {
  return (
    <span className="terrain-new-texture">
      <strong>{texture.name}</strong>{" "}
      <span title={texture.path}>{fileText(texture)}</span>
    </span>
  );
}

const nothingText: Record<NewTerrainModel["list"], string> = {
  loading: "Reading your textures…",
  failed: "Could not be read",
  ready: "No approved texture",
};

function TextureSelect({
  labelId,
  value,
  picture,
  model: { textures, covers, list },
  onPick,
}: {
  labelId: string;
  value?: ListedTexture;
  picture?: Picture;
  model: NewTerrainModel;
  onPick: (id: string) => void;
}) {
  const valueId = useId();
  return (
    <Select
      value={value?.id ?? null}
      disabled={textures.length === 0}
      onValueChange={(id) => {
        if (id !== null) {
          onPick(id);
        }
      }}
    >
      <SelectTrigger
        className="terrain-new-select"
        aria-labelledby={`${labelId} ${valueId}`}
      >
        {value && <Art picture={picture} cover={covers.get(value.id)} />}
        <span id={valueId}>
          {value ? (
            <TextureText texture={value} />
          ) : (
            <span className="terrain-new-nothing">{nothingText[list]}</span>
          )}
        </span>
      </SelectTrigger>
      <SelectContent align="start">
        {textures.map((texture) => (
          <SelectItem
            key={texture.id}
            value={texture.id}
            className="terrain-new-option"
          >
            <Art cover={covers.get(texture.id)} />
            <TextureText texture={texture} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** The two textures of a new terrain and how they fit. */
export function NewTerrainFields({
  model,
  onPick,
}: {
  model: NewTerrainModel;
  onPick: (terrain: TilesetDraft["terrain"]) => void;
}) {
  const id = useId();
  const { upper, lower, checks, misfit, waiting, covers, pictures } = model;
  const paired = upper !== undefined && lower !== undefined;
  const pick = (side: "upper" | "lower") => (picked: string) => {
    onPick(pickTexture(model, side, picked));
  };
  let title = "Two textures that fit";
  if (paired) {
    title = misfit ? "These two don't fit yet" : "These two fit together";
  }
  return (
    <>
      <div className="tilesets-section terrain-new-sources">
        <h3 id={`${id}-upper`}>On top</h3>
        <TextureSelect
          labelId={`${id}-upper`}
          value={upper}
          picture={pictures.upper}
          model={model}
          onPick={pick("upper")}
        />
        <div>
          <h3 id={`${id}-lower`}>Below</h3>
          <TilesetsButton
            size="small"
            disabledReason={paired ? undefined : "Pick two textures first."}
            onClick={() => {
              onPick({ upper: lower?.id ?? "", lower: upper?.id ?? "" });
            }}
          >
            Swap
          </TilesetsButton>
        </div>
        <TextureSelect
          labelId={`${id}-lower`}
          value={lower}
          picture={pictures.lower}
          model={model}
          onPick={pick("lower")}
        />
      </div>
      <section
        className="tilesets-section terrain-new-rules"
        aria-labelledby={`${id}-rules`}
      >
        <h3 id={`${id}-rules`} aria-live="polite">
          {title}
        </h3>
        <CheckList checks={checks} />
      </section>
      {misfit === undefined &&
        waiting.map((texture) => (
          <div
            key={texture.id}
            className="tilesets-section terrain-new-waiting"
          >
            {covers.has(texture.id) ? (
              <PictureView
                picture={{
                  src: covers.get(texture.id) ?? "",
                  width: field,
                  height: field,
                }}
                width={field}
                height={field}
              />
            ) : (
              <span className="terrain-new-no-art" aria-hidden="true" />
            )}
            <div>
              <p>{texture.name} isn&apos;t in the list yet</p>
              <p>
                {texture.count === 1
                  ? "Approve it to use it here."
                  : `Approve one of its ${texture.count} candidates to use it here.`}
              </p>
            </div>
          </div>
        ))}
    </>
  );
}

export function NewTerrainSubmit({ model }: { model: NewTerrainModel }) {
  const noteId = useId();
  const { upper, misfit, blocked, preview } = model;
  const size =
    upper === undefined || misfit !== undefined || preview.state === "none"
      ? ""
      : ` · 32 tiles, ${tileText(upper.tileSize)}`;
  return (
    <footer className="tilesets-submit terrain-new-submit">
      <p>{`Draft · 0 requests · New terrain${size}`}</p>
      <Button
        type="submit"
        className="tilesets-button"
        disabled={blocked !== undefined}
        focusableWhenDisabled
        aria-describedby={noteId}
        aria-keyshortcuts={ariaShortcut(referenceShortcuts.generate)}
      >
        Build 32 tiles
        <SubmitKeys shown={blocked === undefined} />
      </Button>
      <p id={noteId}>
        {blocked ?? "Made on this device, works offline. Nothing is sent."}
      </p>
    </footer>
  );
}
