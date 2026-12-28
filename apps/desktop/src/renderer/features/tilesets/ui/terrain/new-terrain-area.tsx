import { Spinner } from "@gameartcraft/ui/components/spinner";

import exampleOverhang from "../../assets/example-overhang.png";
import { TilesetsButton, StageSegments } from "../components/controls";
import { FitIcon } from "../components/example-area";
import type { ExampleView } from "../components/example-area";
import { GroundView, PictureView, TileView } from "../components/tile-art";
import type { TileAtlas, TilesetDraft } from "../tileset-models";
import { exampleGrounds, previewGround } from "./new-terrain-ground";
import { inSentence, terrainFixes, tileText } from "./new-terrain-model";
import type {
  ListedTexture,
  NewTerrainModel,
  TerrainMisfit,
} from "./new-terrain-model";
import { textureFile } from "./terrain-models";

export interface NewTerrainAreaProps {
  model: NewTerrainModel;
  view: ExampleView;
  onView: (view: ExampleView) => void;
  onKind: (kind: TilesetDraft["kind"]) => void;
  onPick: (terrain: TilesetDraft["terrain"]) => void;
  /** Reads the textures and the preview again. */
  onRead: () => void;
  onResize: (texture: ListedTexture, tileSize: number) => void;
  /** Goes to the checks of a texture. */
  onReview: (tilesetId: string) => void;
}

function Cards({
  atlas,
  onKind,
}: {
  atlas?: TileAtlas;
  onKind: NewTerrainAreaProps["onKind"];
}) {
  return (
    <div className="tilesets-guide terrain-new-guide">
      <section>
        <h3>Works with this set</h3>
        <ul>
          {exampleGrounds.map(({ label, layout }) => (
            <li key={label} className="tilesets-example-card" data-fits>
              <span className="terrain-new-card">
                {atlas && (
                  <GroundView atlas={atlas} layout={layout} cell={30} />
                )}
              </span>
              <span>
                <FitIcon fits />
                {label}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>Needs open sky</h3>
        <div className="tilesets-example-card" data-fits={false}>
          <PictureView
            picture={{
              src: exampleOverhang,
              width: 448,
              height: 320,
              scale: 15 / 32,
              y: -30,
            }}
            width={210}
            height={90}
          />
          <span>
            <FitIcon fits={false} />
            Cliffs and ledges
          </span>
        </div>
        <TilesetsButton
          size="small"
          onClick={() => {
            onKind("platform");
          }}
        >
          Make a Platform
        </TilesetsButton>
      </section>
    </div>
  );
}

function AllTiles({ atlas }: { atlas: TileAtlas }) {
  return (
    <div className="terrain-new-tiles">
      <ul aria-label="Tiles in the set">
        {Array.from({ length: 32 }, (_, index) => (
          <li key={index} aria-label={`Tile ${index + 1}`}>
            <TileView atlas={atlas} tile={index + 1} size={64} />
          </li>
        ))}
      </ul>
      <p>
        Tiles 17 to 32 join like tiles 1 to 16, with another middle. Not saved
        yet.
      </p>
    </div>
  );
}

function Preview({
  model: { upper, lower, preview },
  view,
  onView,
  onKind,
  onRead,
}: NewTerrainAreaProps & {
  model: { upper: ListedTexture; lower: ListedTexture };
}) {
  const atlas = preview.state === "ready" ? preview.atlas : undefined;
  return (
    <section
      className="tilesets-example terrain-new-area"
      data-art={upper.artType}
      aria-label="Preview"
      aria-busy={preview.state === "loading"}
    >
      <header>
        <h2>
          {view === "tiles"
            ? "The 32 tiles you get"
            : `How ${inSentence(upper.name)} and ${inSentence(lower.name)} will meet`}
        </h2>
        <StageSegments
          label="Preview view"
          value={view}
          options={[
            ["example", "Preview"],
            ["tiles", "32 tiles"],
          ]}
          onChange={onView}
        />
      </header>
      {view === "tiles" && atlas ? (
        <AllTiles atlas={atlas} />
      ) : (
        <>
          <div className="tilesets-scene terrain-new-scene">
            {atlas && (
              <GroundView atlas={atlas} layout={previewGround} cell={64} />
            )}
            {preview.state === "failed" ? (
              <div role="alert">
                <p>{preview.reason}</p>
                <TilesetsButton size="small" onClick={onRead}>
                  {preview.changed ? "Look again" : "Try again"}
                </TilesetsButton>
              </div>
            ) : (
              <output>
                {atlas ? (
                  `Preview from ${textureFile(upper.name)} and ${textureFile(lower.name)}. Not saved yet.`
                ) : (
                  <>
                    <Spinner aria-hidden="true" /> Drawing the preview…
                  </>
                )}
              </output>
            )}
          </div>
          <Cards atlas={atlas} onKind={onKind} />
        </>
      )}
    </section>
  );
}

/** One texture over its half of the scene, with one tile marked. Both halves
 * share one scale, so the sizes compare. */
function Half({
  texture,
  src,
  scale,
}: {
  texture: ListedTexture;
  src?: string;
  scale: number;
}) {
  const size = texture.tileSize * scale;
  const floor = 256;
  const left = size * Math.ceil((189 - size / 2) / size);
  return (
    <div
      className="terrain-new-half"
      style={{
        backgroundImage: src === undefined ? undefined : `url("${src}")`,
        backgroundSize: `${size}px ${size}px`,
        backgroundPosition: `0 ${floor % size}px`,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          left: left - 2,
          top: floor - size - 2,
          width: size + 4,
          height: size + 4,
        }}
      />
      <p style={{ left: left - 2 }}>
        {texture.name}, {tileText(texture.tileSize)}
      </p>
    </div>
  );
}

function misfitTitle(
  misfit: TerrainMisfit,
  upper: ListedTexture,
  lower: ListedTexture
) {
  if (misfit === "size") {
    return "The tiles are different sizes";
  }
  if (misfit === "art") {
    return "The art types are different";
  }
  const sideways = [upper, lower].find((texture) => texture.sideways);
  return sideways
    ? `${sideways.name} only repeats sideways`
    : "The edges of a texture don't match";
}

/** Widest tile of the scene on screen. */
const widest = 128;

function Misfit({
  model,
  misfit,
  onPick,
  onKind,
  onRead,
  onResize,
  onReview,
}: NewTerrainAreaProps & {
  model: { upper: ListedTexture; lower: ListedTexture };
  misfit: TerrainMisfit;
}) {
  const { upper, lower, pictures, covers, resize, textures } = model;
  const fixes = terrainFixes(misfit, upper, lower, textures);
  const scale = widest / Math.max(upper.tileSize, lower.tileSize);
  const { pick } = fixes;
  const smaller = fixes.resize;
  return (
    <section
      className="tilesets-example terrain-new-area"
      data-art={upper.artType}
      aria-label="Why they don't fit"
    >
      <header>
        <h2>{misfitTitle(misfit, upper, lower)}</h2>
      </header>
      <div className="tilesets-scene terrain-new-halves">
        <Half
          texture={upper}
          src={pictures.upper?.src ?? covers.get(upper.id)}
          scale={scale}
        />
        <Half
          texture={lower}
          src={pictures.lower?.src ?? covers.get(lower.id)}
          scale={scale}
        />
      </div>
      <div className="terrain-new-fixes">
        <h3>{pick && smaller ? "Two ways to fix it" : "How to fix it"}</h3>
        <ul>
          {pick ? (
            <li>
              <div>
                <p>{pick.title}</p>
                <p>
                  {pick.use.name} is approved and fits{" "}
                  {inSentence(pick.keep.name)}.
                </p>
              </div>
              <TilesetsButton
                size="small"
                onClick={() => {
                  onPick({
                    upper: upper.id,
                    lower: lower.id,
                    [pick.side]: pick.use.id,
                  });
                }}
              >
                Use {pick.use.name}
              </TilesetsButton>
            </li>
          ) : (
            smaller === undefined && (
              <li>
                <div>
                  <p>Make another texture</p>
                  <p>No other approved texture fits one of these two.</p>
                </div>
                <TilesetsButton
                  size="small"
                  onClick={() => {
                    onKind("texture");
                  }}
                >
                  Make a Texture
                </TilesetsButton>
              </li>
            )
          )}
          {smaller &&
            (smaller.texture.newer ? (
              <li>
                <div>
                  <p>{smaller.texture.name} has a new version</p>
                  <p>Approve it to use it here.</p>
                </div>
                <TilesetsButton
                  size="small"
                  onClick={() => {
                    onReview(smaller.texture.id);
                  }}
                >
                  Review it
                </TilesetsButton>
              </li>
            ) : (
              <li>
                <div>
                  <p>
                    Make a {tileText(smaller.tileSize)} version of{" "}
                    {smaller.texture.name}
                  </p>
                  <p>
                    The {tileText(smaller.texture.tileSize)} original stays.
                    Approve the new version to use it here.
                  </p>
                  {(resize.unread ?? resize.error) !== undefined && (
                    <p role="alert">{resize.unread ?? resize.error}</p>
                  )}
                </div>
                {resize.unread === undefined ? (
                  <TilesetsButton
                    size="small"
                    pending={resize.pending}
                    onClick={() => {
                      onResize(smaller.texture, smaller.tileSize);
                    }}
                  >
                    Open in Editor
                  </TilesetsButton>
                ) : (
                  <TilesetsButton size="small" onClick={onRead}>
                    Try again
                  </TilesetsButton>
                )}
              </li>
            ))}
        </ul>
      </div>
    </section>
  );
}

function NoTextures({
  model: { list, textures, waiting },
  onKind,
  onRead,
  onReview,
}: NewTerrainAreaProps) {
  if (list === "loading") {
    return <output className="tilesets-waiting">Reading your textures…</output>;
  }
  if (list === "failed") {
    return (
      <section className="terrain-new-empty" role="alert">
        <h2>Your textures could not be read</h2>
        <p>The files are still there.</p>
        <TilesetsButton size="small" onClick={onRead}>
          Try again
        </TilesetsButton>
      </section>
    );
  }
  const [next] = waiting;
  return (
    <section className="terrain-new-empty" aria-label="Preview">
      <h2>A terrain joins two approved textures</h2>
      <p>
        {textures.length === 0
          ? "None is approved yet."
          : "One is approved. You need one more."}
      </p>
      <TilesetsButton
        size="small"
        onClick={() => {
          if (next === undefined) {
            onKind("texture");
          } else {
            onReview(next.id);
          }
        }}
      >
        {next === undefined ? "Make a Texture" : `Review ${next.name}`}
      </TilesetsButton>
    </section>
  );
}

/** What the picked textures will look like together, or why they can't. */
export function NewTerrainArea(props: NewTerrainAreaProps) {
  const { model } = props;
  const { upper, lower, misfit } = model;
  if (upper === undefined || lower === undefined) {
    return <NoTextures {...props} />;
  }
  const pair = { ...model, upper, lower };
  return misfit === undefined ? (
    <Preview {...props} model={pair} />
  ) : (
    <Misfit {...props} model={pair} misfit={misfit} />
  );
}
