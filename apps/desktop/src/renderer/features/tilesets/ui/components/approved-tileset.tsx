import { useState } from "react";
import type { ReactNode } from "react";

import buildThin from "../../assets/build-thin.png";
import extraTiles from "../../assets/extra-tiles.png";
import { idleStatus } from "../tileset-models";
import type {
  ActionStatus,
  ApprovedModel,
  GroundSelection,
  GroundTab,
  PictureCrop,
} from "../tileset-models";
import { sizeText } from "../tileset-text";
import { ApprovedFooter, WhereItIs } from "./approved-parts";
import type { ApprovedAction } from "./approved-parts";
import { ReviewHeader, StageSegments, TilesetsButton } from "./controls";
import { nextSelection, SampleGround, TileDock } from "./ground-stage";
import { Inspector, InspectorSection, stepButton } from "./inspector-parts";
import { groundCoverage, groundTabs, marksOf } from "./platform-review";
import { setTotal, SetChecks } from "./set-inspector";
import { PictureView } from "./tile-art";

const additions: Record<
  ApprovedModel["additions"][number],
  { name: string; note: string; art: PictureCrop }
> = {
  thin: {
    name: "Thin pieces",
    note: "24 more tiles",
    art: { src: buildThin, width: 256, height: 192, scale: 0.28125 },
  },
  extra: {
    name: "Extra tiles",
    note: "6 more, less repetition",
    art: {
      src: extraTiles,
      width: 384,
      height: 424,
      scale: 0.5,
      x: -10,
      y: -14,
    },
  },
};

/** The approved set, where it is and what can still be made from it. */
export function ApprovedTileset({
  model,
  godot,
  others,
  status = idleStatus,
  onAction,
}: {
  model: ApprovedModel;
  /** Where it is in Godot. */
  godot: ReactNode;
  /** The other candidates of the same request. */
  others?: ReactNode;
  status?: ActionStatus<ApprovedAction>;
  onAction: (action: ApprovedAction) => void;
}) {
  const [ground, setGround] = useState<GroundTab>("sample");
  const [selection, setSelection] = useState<GroundSelection>({
    tile: model.tiles.some(({ number }) => number === 14) ? 14 : 1,
    place: 0,
  });
  const layout = model[ground];
  const { atlas, tiles } = model;
  const total = setTotal(model.check, tiles.length);
  return (
    <div className="tilesets-review-screen">
      <section className="tilesets-review" aria-label={model.name}>
        <ReviewHeader trail={`Tilesets › ${model.name}`} title={model.name} />
        <div className="tilesets-stage">
          <header>
            <StageSegments
              label="Ground"
              value={ground}
              options={groundTabs}
              onChange={(next) => {
                setGround(next);
                setSelection({ ...selection, place: 0 });
              }}
            />
            <p>{groundCoverage(layout, tiles.length)}</p>
          </header>
          <div className="tilesets-stage-ground">
            <SampleGround
              atlas={atlas}
              tiles={tiles}
              layout={layout}
              marks={marksOf(model.check)}
              selection={selection}
              onSelect={setSelection}
            />
            <TileDock
              atlas={atlas}
              tiles={tiles}
              selection={selection}
              onSelect={(tile) => {
                setSelection(nextSelection(layout, selection, tile));
              }}
            />
          </div>
        </div>
        <WhereItIs
          facts={model}
          what={`${total} tiles, ${sizeText(atlas.tile)}`}
          godot={godot}
        />
      </section>
      <Inspector
        title="Approved set"
        note={`${model.revision} · from ${model.from}`}
      >
        <div className="tilesets-inspector-body">
          <SetChecks check={model.check} atlas={atlas} tiles={tiles.length} />
          {model.additions.length > 0 && (
            <InspectorSection
              title="Add to this set"
              className="tilesets-additions"
            >
              <p>
                Made on this device from the tiles you approved. You check the
                result before it replaces anything.
              </p>
              <ul>
                {model.additions.map((id) => {
                  const { name, note, art } = additions[id];
                  const add = stepButton(status, onAction, id, "Add");
                  return (
                    <li key={id}>
                      <PictureView picture={art} width={72} height={54} />
                      <div>
                        <strong>{name}</strong>
                        <span>{note}</span>
                      </div>
                      <TilesetsButton
                        size="small"
                        pending={add.pending}
                        disabledReason={add.disabledReason}
                        onClick={add.handleClick}
                      >
                        Add{" "}
                        <span className="sr-only">{name.toLowerCase()}</span>
                      </TilesetsButton>
                    </li>
                  );
                })}
              </ul>
            </InspectorSection>
          )}
          {others}
        </div>
        <ApprovedFooter next="send" status={status} onAction={onAction} />
      </Inspector>
    </div>
  );
}
