import type { ClipAsset, ClipTarget, Project } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQuery } from "@tanstack/react-query";

import { shortId } from "../../editor/ui/workspace/editor-env";
import { approvedLabel } from "./approved-clip";
import { clipListQuery } from "./clip-editor/use-clip-document";
import type { ClipsQueryUtils } from "./clip-editor/use-clip-document";
import { clipDisplayName } from "./motion-presets";

import "./saved-clips.css";

const noRecords: Project["generationRecords"] = [];

function assetState(asset: ClipAsset) {
  const { active, edited, editUnreadable } = asset;
  const { frames, lengthMs } = active;
  return [
    approvedLabel(asset),
    `${frames} ${frames === 1 ? "frame plays" : "frames play"}`,
    `${lengthMs} ms`,
    ...(edited ? ["edited since"] : []),
    ...(editUnreadable ? ["its working edit can’t be read"] : []),
  ].join(" · ");
}

interface ClipOpeners {
  /** Opens an approved clip in the clip editor. */
  openClip?: (target: ClipTarget) => void;
  /** Opens an approved clip as its sprite sheet. */
  openSheet?: (target: ClipTarget) => void;
}

function ClipRow({
  name,
  asset,
  review,
  openClip,
  openSheet,
}: {
  name: string;
  asset?: ClipAsset;
  review?: () => void;
} & ClipOpeners) {
  const title = clipDisplayName(name);
  return (
    <li>
      <div>
        <strong title={title}>{title}</strong>
        <small>{asset ? assetState(asset) : "not approved"}</small>
      </div>
      {review && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          aria-label={`Review saved clip ${title}`}
          onClick={() => {
            review();
          }}
        >
          Review clip
        </Button>
      )}
      {asset && openClip && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          aria-label={`Edit clip ${title}, ${shortId("A", asset.assetId)}`}
          onClick={() => {
            openClip({ kind: "asset", assetId: asset.assetId });
          }}
        >
          Edit clip
        </Button>
      )}
      {asset && openSheet && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          aria-label={`Sprite sheet of ${title}, ${shortId("A", asset.assetId)}`}
          onClick={() => {
            openSheet({ kind: "asset", assetId: asset.assetId });
          }}
        >
          Sprite sheet
        </Button>
      )}
    </li>
  );
}

function ListFailed() {
  return (
    <p role="alert">
      Approved clips can’t be listed right now. Nothing in the project changed.
    </p>
  );
}

function ClipRows({
  records,
  assets,
  damaged = 0,
  failed = false,
  review,
  ...openers
}: {
  records: Project["generationRecords"];
  assets: readonly ClipAsset[];
  damaged?: number;
  failed?: boolean;
  review: (resultId: string) => void;
} & ClipOpeners) {
  const saved = records.flatMap(({ resultId, clip }) =>
    clip
      ? [
          {
            resultId,
            title: clip.title,
            asset: assets.find(
              ({ separate, origin }) =>
                !separate && origin.resultId === resultId
            ),
          },
        ]
      : []
  );
  const shown = new Set(saved.map(({ asset }) => asset?.assetId));
  const apart = assets.filter(({ assetId }) => !shown.has(assetId));
  if (saved.length + apart.length + damaged === 0 && !failed) {
    return null;
  }
  return (
    <section className="jobs-focus saved-clips" aria-label="Saved clips">
      <h2>Saved clips</h2>
      <ul>
        {saved.map(({ resultId, title, asset }) => (
          <ClipRow
            key={resultId}
            name={asset?.name ?? title}
            asset={asset}
            review={() => {
              review(resultId);
            }}
            {...openers}
          />
        ))}
        {apart.map((asset) => (
          <ClipRow
            key={asset.assetId}
            name={asset.name}
            asset={asset}
            {...openers}
          />
        ))}
      </ul>
      {damaged > 0 && (
        <p role="alert">
          {damaged === 1
            ? "1 approved clip can’t be read, so it isn’t listed. Its files stay in the project folder."
            : `${damaged} approved clips can’t be read, so they aren’t listed. Their files stay in the project folder.`}
        </p>
      )}
      {failed && <ListFailed />}
    </section>
  );
}

function ListedClips({
  clips,
  projectId,
  ...rows
}: {
  clips: ClipsQueryUtils;
  projectId: string;
  records: Project["generationRecords"];
  review: (resultId: string) => void;
} & ClipOpeners) {
  const list = useQuery(clipListQuery(clips, projectId));
  return (
    <ClipRows
      {...rows}
      assets={list.data?.clips ?? []}
      damaged={list.data?.damaged}
      failed={list.isError}
    />
  );
}

/** The clips drawn from one Asset, for its details in the Library: the
 * approved ones, then those that still wait for approval. */
export function AssetClips({
  clips,
  projectId,
  records = noRecords,
  revisionIds,
  openClip,
  openSheet,
  review,
}: {
  clips: ClipsQueryUtils;
  projectId: string;
  records?: Project["generationRecords"];
  revisionIds: readonly string[];
  /** Opens a generated clip in clip review, by its Job. */
  review: (jobId: string) => void;
} & Required<ClipOpeners>) {
  const list = useQuery(clipListQuery(clips, projectId));
  const all = list.data?.clips ?? [];
  const drawn = all.filter(({ origin }) =>
    revisionIds.some((id) => id === origin.referenceRevisionId)
  );
  const approved = new Set(all.map(({ origin }) => origin.resultId));
  // Until the list is there, nothing tells an approved clip from a new one.
  const waiting = list.isSuccess
    ? records.flatMap(({ resultId, clip }) =>
        clip?.referenceRevisionId !== undefined &&
        revisionIds.includes(clip.referenceRevisionId) &&
        !approved.has(resultId)
          ? [{ resultId, ...clip }]
          : []
      )
    : [];
  if (drawn.length + waiting.length === 0 && !list.isError) {
    return null;
  }
  const counts = [
    ...(drawn.length > 0 ? [`${drawn.length} approved`] : []),
    ...(waiting.length > 0 ? [`${waiting.length} to approve`] : []),
  ].join(" · ");
  return (
    <section className="asset-clips saved-clips" aria-label="Animations">
      <h3 className="library-inspector-heading">
        Animations
        {counts !== "" && <small>{counts}</small>}
      </h3>
      <ul>
        {drawn.map((asset) => (
          <ClipRow
            key={asset.assetId}
            name={asset.name}
            asset={asset}
            openClip={openClip}
            openSheet={openSheet}
          />
        ))}
        {waiting.map(({ resultId, title, jobId }) => (
          <ClipRow
            key={resultId}
            name={title}
            review={() => {
              review(jobId);
            }}
          />
        ))}
      </ul>
      {list.isError && <ListFailed />}
    </section>
  );
}

/** Generated clips the project keeps and the Assets approved from them. */
export function SavedClips({
  clips,
  records = noRecords,
  ...props
}: {
  clips?: ClipsQueryUtils;
  projectId: string;
  records?: Project["generationRecords"];
  review: (resultId: string) => void;
} & ClipOpeners) {
  return clips ? (
    <ListedClips clips={clips} records={records} {...props} />
  ) : (
    <ClipRows records={records} assets={[]} review={props.review} />
  );
}
