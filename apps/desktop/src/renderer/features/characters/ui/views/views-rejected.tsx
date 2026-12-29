import type { CharacterViews, Facing, ViewPlan } from "@gameartcraft/contracts";

import type { ViewTile } from "./view-tiles";
import {
  cameraWords,
  facingRing,
  facingWords,
  rejectionWords,
} from "./view-words";
import { CameraDrawing } from "./views-camera";
import type { ViewsPlace } from "./views-data";
import { tilePicture, ViewPicture } from "./views-picture";
import type { PictureSource } from "./views-picture";
import { ViewStatus } from "./views-status";

/** The approved view closest on the compass; clockwise first. */
function nearestApproved(tiles: ReadonlyMap<Facing, ViewTile>, facing: Facing) {
  const from = facingRing.indexOf(facing);
  return [1, -1, 2, -2, 3, -3, 4]
    .map((step) =>
      tiles.get(facingRing.at((from + step) % facingRing.length) ?? facing)
    )
    .find((tile) => tile?.state === "approved");
}

function Compared({
  place,
  source,
  name,
  state,
  pixels,
}: {
  place: ViewsPlace;
  source: PictureSource;
  name: string;
  state: "approved" | "rejected";
  pixels: number;
}) {
  return (
    <li>
      <div className="views-compared" data-state={state}>
        <ViewPicture
          place={place}
          source={source}
          alt={name}
          box={128}
          pixels={pixels}
        />
      </div>
      <strong title={name}>{name}</strong>
      <ViewStatus state={state} />
    </li>
  );
}

/** Why a view was rejected, and what its new request starts from. */
export function RejectedView({
  place,
  character,
  tiles,
  tile,
  plan,
  camera,
}: {
  place: ViewsPlace;
  character: CharacterViews;
  tiles: ReadonlyMap<Facing, ViewTile>;
  tile: Extract<ViewTile, { state: "rejected" }>;
  /** The plan the reason was given for. */
  plan: ViewPlan;
  /** The camera of the new request. */
  camera: ViewPlan["camera"];
}) {
  const { facing, rejection } = tile;
  const { short, name } = facingWords[facing];
  const pixels = character.targetSize.width;
  const look = { revisionId: character.revision.revisionId };
  const near = nearestApproved(tiles, facing);
  return (
    <>
      <ul className="views-comparison" aria-label="Compare">
        <Compared
          place={place}
          source={{ jobId: tile.jobId, resultId: tile.resultId }}
          name={`${short} view`}
          state="rejected"
          pixels={pixels}
        />
        <Compared
          place={place}
          source={(near && tilePicture(near)) ?? look}
          name={
            near ? `${facingWords[near.facing].short} view` : character.name
          }
          state="approved"
          pixels={pixels}
        />
      </ul>
      <div className="views-reason">
        <strong>
          {rejection ? rejectionWords(rejection, plan) : "Set aside"}
        </strong>
        <span>{rejection ? "from Review" : "without a reason"}</span>
      </div>
      {rejection !== null && rejection.note !== "" && (
        <p className="views-note">{rejection.note}</p>
      )}
      <hr />
      <section className="views-opens" aria-label="Generate opens with">
        <h3>Generate opens with</h3>
        <div>
          <div className="views-opens-picture" data-gives="look">
            <ViewPicture
              place={place}
              source={look}
              alt=""
              box={60}
              pixels={pixels}
            />
          </div>
          <div>
            <strong>{character.name}, approved</strong>
            <span>Gives the look</span>
          </div>
        </div>
        <div>
          <div className="views-opens-picture" data-gives="angle">
            <CameraDrawing camera={camera} size={44} />
          </div>
          <div>
            <strong>
              {name}, {cameraWords[camera].toLowerCase()}
            </strong>
            <span>Gives the angle in words</span>
          </div>
        </div>
      </section>
    </>
  );
}
