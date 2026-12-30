import type {
  CharacterViews,
  Facing,
  ViewPlan,
  ViewRejection,
} from "@gameartcraft/contracts";
import type { ReactNode } from "react";

import type { DecisionTile, ViewTile } from "./view-tiles";
import {
  cameraWords,
  facingRing,
  facingWords,
  rejectionWords,
} from "./view-words";
import { CameraDrawing } from "./views-camera";
import type { ViewsPlace } from "./views-data";
import { tilePicture, ViewPicture } from "./views-picture";
import { ViewStatus } from "./views-status";

/** The closest other direction on the compass that fits; clockwise first. */
export function nearestFacing(
  facing: Facing,
  fits: (facing: Facing) => boolean
) {
  const from = facingRing.indexOf(facing);
  return [1, -1, 2, -2, 3, -3, 4]
    .map((step) => facingRing.at((from + step) % facingRing.length) ?? facing)
    .find(fits);
}

export function Compared({
  name,
  state,
  children,
}: {
  name: string;
  state: DecisionTile["state"];
  children: ReactNode;
}) {
  return (
    <li>
      <div className="views-compared" data-state={state}>
        {children}
      </div>
      <strong title={name}>{name}</strong>
      <ViewStatus state={state} />
    </li>
  );
}

export function Reason({
  rejection,
  plan,
  from,
}: {
  rejection: ViewRejection | null;
  /** What the reason speaks of. */
  plan: ViewPlan;
  from: string;
}) {
  return (
    <>
      <div className="views-reason">
        <strong>
          {rejection ? rejectionWords(rejection, plan) : "Set aside"}
        </strong>
        <span>{rejection ? from : "without a reason"}</span>
      </div>
      {rejection !== null && rejection.note !== "" && (
        <p className="views-note">{rejection.note}</p>
      )}
    </>
  );
}

/** One thing the new request starts from. */
export function OpensWith({
  gives,
  title,
  detail,
  children,
}: {
  gives: "look" | "angle" | "step";
  title: string;
  detail: string;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="views-opens-picture" data-gives={gives}>
        {children}
      </div>
      <div>
        <strong>{title}</strong>
        <span>{detail}</span>
      </div>
    </div>
  );
}

/** Why a view was rejected, and what its new request starts from. */
export function RejectedView({
  place,
  character,
  tiles,
  tile,
  camera,
}: {
  place: ViewsPlace;
  character: CharacterViews;
  tiles: ReadonlyMap<Facing, ViewTile>;
  tile: Extract<ViewTile, { state: "rejected" }>;
  /** The camera of the new request. */
  camera: ViewPlan["camera"];
}) {
  const { facing, rejection, plan } = tile;
  const { short, name } = facingWords[facing];
  const pixels = character.targetSize.width;
  const look = { revisionId: character.revision.revisionId };
  const nearest = nearestFacing(
    facing,
    (other) => tiles.get(other)?.state === "approved"
  );
  const near = nearest && tiles.get(nearest);
  const compared = near
    ? `${facingWords[near.facing].short} view`
    : character.name;
  return (
    <>
      <ul className="views-comparison" aria-label="Compare">
        <Compared name={`${short} view`} state="rejected">
          <ViewPicture
            place={place}
            source={{ jobId: tile.jobId, resultId: tile.resultId }}
            alt={`${short} view`}
            box={128}
            pixels={pixels}
          />
        </Compared>
        <Compared name={compared} state="approved">
          <ViewPicture
            place={place}
            source={(near && tilePicture(near)) ?? look}
            alt={compared}
            box={128}
            pixels={pixels}
          />
        </Compared>
      </ul>
      <Reason rejection={rejection} plan={plan} from="from Review" />
      <hr />
      <section className="views-opens" aria-label="Generate opens with">
        <h3>Generate opens with</h3>
        <OpensWith
          gives="look"
          title={`${character.name}, approved`}
          detail="Gives the look"
        >
          <ViewPicture
            place={place}
            source={look}
            alt=""
            box={60}
            pixels={pixels}
          />
        </OpensWith>
        <OpensWith
          gives="angle"
          title={`${name}, ${cameraWords[camera].toLowerCase()}`}
          detail="Gives the angle in words"
        >
          <CameraDrawing camera={camera} size={44} />
        </OpensWith>
      </section>
    </>
  );
}
