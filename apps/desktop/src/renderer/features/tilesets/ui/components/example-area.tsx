import type { ReactNode } from "react";

import exampleCave from "../../assets/example-cave.png";
import exampleLedge from "../../assets/example-ledge.png";
import exampleOverhang from "../../assets/example-overhang.png";
import examplePillar from "../../assets/example-pillar.png";
import exampleSteps from "../../assets/example-steps.png";
import sceneHills from "../../assets/scene-hills.png";
import sceneThin from "../../assets/scene-thin.png";
import textureLeaves from "../../assets/texture-leaves.png";
import textureRock from "../../assets/texture-rock.png";
import sheet47 from "../../assets/tiles-47.png";
import { buildTiles } from "../tileset-models";
import type { PlatformBuild, TileAtlas, TilesetDraft } from "../tileset-models";
import { StageSegments, TilesetsButton } from "./controls";
import { PictureView, TileView } from "./tile-art";

/** Example sheet. Its first 23 tiles are the smaller set. */
const exampleAtlas: TileAtlas = {
  src: sheet47,
  width: 712,
  height: 352,
  tile: { width: 64, height: 64 },
  pitch: 72,
  columns: 10,
};

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);

const hillGroups = [
  { name: "Surface", note: "5 tiles you walk on", tiles: [1, 3, 2, 6, 20] },
  {
    name: "Walls",
    note: "6 tiles, one open side",
    tiles: [4, 13, 14, 15, 22, 23],
  },
  { name: "Underside", note: "5 tiles, cave roofs", tiles: [16, 8, 12, 5, 21] },
  {
    name: "Inner corners",
    note: "6 tiles, at wall turns",
    tiles: [7, 9, 11, 17, 18, 19],
  },
  { name: "Fill", note: "1 tile, solid ground", tiles: [10] },
];
const thinGroups = [
  ...hillGroups,
  {
    name: "Thin pieces",
    note: "16 tiles, ledges and pillars",
    tiles: range(24, 39),
  },
  {
    name: "Tight corners",
    note: "8 tiles, where thin pieces meet",
    tiles: range(40, 47),
  },
];

const exampleNote = "Example art. Yours follows your description.";

export function FitIcon({ fits }: { fits: boolean }) {
  return (
    <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
      <path d={fits ? "M2.5 7.5l3 3 6-7" : "M3 3l8 8M11 3l-8 8"} />
    </svg>
  );
}

function ExampleCard({
  label,
  fits = true,
  src,
}: {
  label: string;
  fits?: boolean;
  src: string;
}) {
  return (
    <li className="tilesets-example-card" data-fits={fits}>
      <PictureView
        picture={{ src, width: 448, height: 320, scale: 0.28125 }}
        width={126}
        height={90}
      />
      <span>
        <FitIcon fits={fits} />
        {label}
      </span>
    </li>
  );
}

function Guide({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

const alwaysFits = [
  { label: "Steps", src: exampleSteps },
  { label: "Caves", src: exampleCave },
  { label: "Overhangs", src: exampleOverhang },
];
const thinOnly = [
  { label: "Thin ledges", src: exampleLedge },
  { label: "Narrow pillars", src: examplePillar },
];

function PlatformGuide({
  build,
  onAddThin,
}: {
  build: PlatformBuild;
  onAddThin: () => void;
}) {
  if (build === "thin") {
    return (
      <div className="tilesets-guide">
        <Guide title="Works with this set">
          <ul>
            {[...alwaysFits, ...thinOnly].map((card) => (
              <ExampleCard key={card.label} {...card} />
            ))}
          </ul>
          <p>
            You check {buildTiles.thin - buildTiles.hills} more tiles than with
            Hills and caves.
          </p>
        </Guide>
      </div>
    );
  }
  return (
    <div className="tilesets-guide">
      <Guide title="Works with this set">
        <ul>
          {alwaysFits.map((card) => (
            <ExampleCard key={card.label} {...card} />
          ))}
        </ul>
      </Guide>
      <Guide title="Too thin for this set">
        <ul>
          {thinOnly.map((card) => (
            <ExampleCard key={card.label} {...card} fits={false} />
          ))}
        </ul>
        <TilesetsButton size="small" onClick={onAddThin}>
          Add thin pieces · {buildTiles.thin} tiles
        </TilesetsButton>
      </Guide>
    </div>
  );
}

function TileGroups({ build }: { build: PlatformBuild }) {
  const size = build === "thin" ? 48 : 80;
  return (
    <div className="tilesets-groups" data-build={build}>
      <ul>
        {(build === "thin" ? thinGroups : hillGroups).map(
          ({ name, note, tiles }) => (
            <li key={name}>
              <span>
                <strong>{name}</strong> <span>{note}</span>
              </span>
              <span>
                {tiles.map((tile) => (
                  <TileView
                    key={tile}
                    atlas={exampleAtlas}
                    tile={tile}
                    size={size}
                  />
                ))}
              </span>
            </li>
          )
        )}
      </ul>
      <p>{exampleNote}</p>
    </div>
  );
}

function TextureExample() {
  const examples = [
    {
      title: "Good to describe",
      label: "Small details, spread evenly",
      src: textureLeaves,
      fits: true,
    },
    {
      title: "Better to avoid",
      label: "One big thing, back in every copy",
      src: textureRock,
      fits: false,
    },
  ];
  return (
    <section className="tilesets-example" aria-label="Example">
      <header>
        <h2>One tile covers the whole ground</h2>
      </header>
      <div
        className="tilesets-scene"
        data-kind="texture"
        style={{ backgroundImage: `url("${textureLeaves}")` }}
      >
        <span className="tilesets-scene-tile" aria-hidden="true" />
        <p className="tilesets-scene-tile-note">This is the tile you get</p>
        <p>{exampleNote}</p>
      </div>
      <div className="tilesets-guide">
        {examples.map(({ title, label, src, fits }) => (
          <Guide key={title} title={title}>
            <div className="tilesets-example-card" data-fits={fits}>
              <PictureView
                picture={{ src, width: 64, height: 64 }}
                width={344}
                height={112}
                repeat
              />
              <span>
                <FitIcon fits={fits} />
                {label}
              </span>
            </div>
          </Guide>
        ))}
      </div>
    </section>
  );
}

export type ExampleView = "example" | "tiles";

/** What the open draft can build, drawn with example art. */
export function ExampleArea({
  draft,
  view,
  onView,
  onAddThin,
}: {
  draft: TilesetDraft;
  view: ExampleView;
  onView: (view: ExampleView) => void;
  onAddThin: () => void;
}) {
  if (draft.kind === "texture") {
    return <TextureExample />;
  }
  const { build } = draft.platform;
  const tiles = `${buildTiles[build]} tiles`;
  return (
    <section className="tilesets-example" aria-label="Example">
      <header>
        <h2>
          {view === "tiles" ? `The ${tiles} you get` : "What you can build"}
        </h2>
        <StageSegments
          label="Example view"
          value={view}
          options={[
            ["example", "Example"],
            ["tiles", tiles],
          ]}
          onChange={onView}
        />
      </header>
      {view === "tiles" ? (
        <TileGroups build={build} />
      ) : (
        <>
          <div
            className="tilesets-scene"
            style={{
              backgroundImage: `url("${build === "thin" ? sceneThin : sceneHills}")`,
            }}
          >
            <p>{exampleNote}</p>
          </div>
          <PlatformGuide build={build} onAddThin={onAddThin} />
        </>
      )}
    </section>
  );
}
