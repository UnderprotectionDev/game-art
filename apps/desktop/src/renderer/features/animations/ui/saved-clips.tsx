import type { ClipAsset, ClipTarget, Project } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQuery } from "@tanstack/react-query";

import { shortId } from "../../editor/ui/workspace/editor-env";
import { clipListQuery } from "./clip-editor/use-clip-document";
import type { ClipsQueryUtils } from "./clip-editor/use-clip-document";

import "./saved-clips.css";

const noRecords: Project["generationRecords"] = [];

function assetState({ assetId, active, edited, editUnreadable }: ClipAsset) {
  const { number, frames, lengthMs } = active;
  return [
    `${shortId("A", assetId)}/R${number}`,
    `${frames} ${frames === 1 ? "frame" : "frames"}`,
    `${lengthMs} ms`,
    ...(edited ? ["edited since"] : []),
    ...(editUnreadable ? ["its working edit can’t be read"] : []),
  ].join(" · ");
}

function ClipRow({
  title,
  asset,
  review,
  openClip,
}: {
  title: string;
  asset?: ClipAsset;
  review?: () => void;
  openClip?: (target: ClipTarget) => void;
}) {
  return (
    <li>
      <div>
        <strong>{title}</strong>
        <small>{asset ? assetState(asset) : "not approved"}</small>
      </div>
      {review && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => {
            review();
          }}
        >
          Review saved clip {title}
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
  openClip,
}: {
  records: Project["generationRecords"];
  assets: readonly ClipAsset[];
  damaged?: number;
  failed?: boolean;
  review: (resultId: string) => void;
  openClip?: (target: ClipTarget) => void;
}) {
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
            title={asset?.name ?? title}
            asset={asset}
            review={() => {
              review(resultId);
            }}
            openClip={openClip}
          />
        ))}
        {apart.map((asset) => (
          <ClipRow
            key={asset.assetId}
            title={asset.name}
            asset={asset}
            openClip={openClip}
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
  openClip?: (target: ClipTarget) => void;
}) {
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

/** The approved clips drawn from one Asset, for its details in the Library. */
export function AssetClips({
  clips,
  projectId,
  revisionIds,
  openClip,
}: {
  clips: ClipsQueryUtils;
  projectId: string;
  revisionIds: readonly string[];
  openClip: (target: ClipTarget) => void;
}) {
  const list = useQuery(clipListQuery(clips, projectId));
  const drawn = (list.data?.clips ?? []).filter(({ origin }) =>
    revisionIds.includes(origin.referenceRevisionId)
  );
  if (drawn.length === 0 && !list.isError) {
    return null;
  }
  return (
    <section className="asset-clips saved-clips" aria-label="Animations">
      <h3 className="library-inspector-heading">
        Animations
        {drawn.length > 0 && <small>{drawn.length} approved</small>}
      </h3>
      <ul>
        {drawn.map((asset) => (
          <ClipRow
            key={asset.assetId}
            title={asset.name}
            asset={asset}
            openClip={openClip}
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
  openClip?: (target: ClipTarget) => void;
}) {
  return clips ? (
    <ListedClips clips={clips} records={records} {...props} />
  ) : (
    <ClipRows records={records} assets={[]} review={props.review} />
  );
}
