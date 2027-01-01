import type { ClipAsset, OpenedClip, Project } from "@gameartcraft/contracts";
import { skipToken, useQuery } from "@tanstack/react-query";

import {
  clipListQuery,
  clipQuery,
} from "../../../animations/ui/clip-editor/use-clip-document";
import type { ClipsQueryUtils } from "../../../animations/ui/clip-editor/use-clip-document";
import { clipReference } from "../../../animations/ui/clip-reference";
import { clipDisplayName } from "../../../animations/ui/motion-presets";
import { facingWords } from "../../../characters/ui/views/view-words";
import type { ReskinDraft, ReskinFrame } from "./reskin-draft";

function sourceOption(clip: ClipAsset, records: Project["generationRecords"]) {
  const origin = clipReference(records, clip.origin.referenceRevisionId);
  const view = clip.direction?.view;
  const character = view?.characterName ?? origin?.name;
  const title = clipDisplayName(clip.name);
  const alreadyNamed =
    character !== undefined &&
    title
      .toLocaleLowerCase()
      .startsWith(`${character.toLocaleLowerCase()}${view ? "," : " "}`);
  const action =
    clip.direction?.action ??
    (alreadyNamed ? title.slice(character.length + 1) : title);
  const name =
    character !== undefined && !alreadyNamed
      ? `${character} ${title.charAt(0).toLocaleLowerCase()}${title.slice(1)}`
      : title;
  // "Knight, east walk" already tells the way it faces.
  const direction =
    view === undefined || alreadyNamed
      ? ""
      : ` · ${facingWords[view.facing].name}`;
  return {
    character,
    action,
    name: `${name}${direction}`,
    originAssetId: origin?.entry.approvedRevision.assetId,
    clip,
  };
}

function sourceProblem({
  list,
  opened,
  hasFrame,
  available,
  selectionCount,
  picture,
}: {
  list: { isError: boolean; isPending: boolean };
  opened: { isError: boolean; isPending: boolean; isSuccess: boolean };
  hasFrame: boolean;
  available: boolean;
  selectionCount: number;
  picture?: string;
}) {
  if (list.isError) {
    return "Couldn’t read approved clips.";
  }
  if (list.isPending) {
    return "Loading approved clips…";
  }
  if (!hasFrame) {
    return selectionCount === 0
      ? "Approve a clip for another character first."
      : "Choose the clip to take the motion from.";
  }
  if (opened.isError || (opened.isSuccess && picture === undefined)) {
    return "Couldn’t read this approved clip Revision or frame.";
  }
  if (opened.isPending) {
    return "Loading the approved frames…";
  }
  return available ? null : "Choose a clip from another character.";
}

function visibleSource(
  opened: OpenedClip | undefined,
  frame: ReskinFrame | undefined
) {
  const track = opened?.document.base;
  const exact =
    track?.revision?.revisionId === frame?.revisionId ? track : undefined;
  const frames = (exact?.frames ?? []).filter(({ hidden }) => !hidden);
  const pictures = opened?.pictures;
  const picture = frames[(frame?.frame ?? 0) - 1]?.picture;
  const sourceImage = picture === undefined ? undefined : pictures?.[picture];
  return { exact, frames, pictures, sourceImage };
}

export function useReskinSource({
  draft,
  clips,
  projectId,
  records,
  targetRevisionId,
}: {
  draft?: ReskinDraft;
  clips?: ClipsQueryUtils;
  projectId: string;
  records: Project["generationRecords"];
  targetRevisionId?: string;
}) {
  const list = useQuery(
    draft && clips
      ? clipListQuery(clips, projectId)
      : { queryKey: ["reskin-sources"], queryFn: skipToken }
  );
  const targetAsset = records.find(
    ({ approvedRevision }) => approvedRevision?.revisionId === targetRevisionId
  )?.approvedRevision?.assetId;
  const all = (list.data?.clips ?? [])
    // An effect has no character whose motion could be taken.
    .filter(({ origin }) => origin.referenceRevisionId !== undefined)
    .map((clip) => sourceOption(clip, records));
  const options = all.filter(
    ({ originAssetId, clip }) =>
      targetAsset === undefined ||
      (originAssetId !== targetAsset &&
        clip.direction?.view.characterAssetId !== targetAsset)
  );
  const selected = options.find(
    ({ clip }) => clip.assetId === draft?.frame?.assetId
  );
  const frame = draft?.frame;
  const opened = useQuery(
    clips && frame
      ? clipQuery(
          clips,
          projectId,
          { kind: "asset", assetId: frame.assetId },
          frame.revisionId
        )
      : { queryKey: ["reskin-source"], queryFn: skipToken }
  );
  const { exact, frames, pictures, sourceImage } = visibleSource(
    opened.data,
    frame
  );
  const problem = sourceProblem({
    list,
    opened,
    hasFrame: frame !== undefined,
    available: selected !== undefined,
    selectionCount: options.length,
    picture: sourceImage,
  });
  const failedQuery = [list, opened].find(({ isError }) => isError);

  return {
    options,
    /** No other character has a clip whose motion could be taken. */
    empty: list.isSuccess && options.length === 0,
    /** Clips of this character, which another one could take. */
    ownCount: all.length - options.length,
    selected,
    frames,
    pictures,
    track: exact,
    sourceImage,
    problem,
    retry: failedQuery?.refetch,
  };
}

export type ReskinSource = ReturnType<typeof useReskinSource>;
